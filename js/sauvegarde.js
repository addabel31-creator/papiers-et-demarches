/* =========================================================
   Sauvegarde des dossiers (espace conseiller).
   - Sauvegarde.dossier(id) : un fichier .zip pour un dossier client
     (conversation lisible et imprimable, documents, paiements).
   - Sauvegarde.tout()      : un seul .zip avec tous les dossiers,
     rangés par client (réservé au gérant).
   Tout se fait dans le navigateur : rien n'est envoyé ailleurs.
   ========================================================= */
const Sauvegarde = (() => {
  const ZIP_JS = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
  let zipReady = null;
  const loadZip = () => zipReady || (zipReady = new Promise((ok, ko) => {
    if (window.JSZip) return ok(window.JSZip);
    const s = document.createElement("script"); s.src = ZIP_JS;
    s.onload = () => window.JSZip ? ok(window.JSZip) : ko(new Error("zip"));
    s.onerror = () => { zipReady = null; ko(new Error("L'outil de sauvegarde n'a pas pu se charger. Vérifiez votre connexion.")); };
    document.head.appendChild(s);
  }));

  // Noms de fichiers sans caractères interdits par Windows
  const clean = (s, max = 60) => String(s || "").normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) || "sans-nom";
  const today = () => new Date().toLocaleDateString("fr-CA"); // 2026-12-09
  const dt = (iso) => iso ? new Date(iso).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  const stamp = (iso) => new Date(iso).toLocaleString("sv-SE").replace(/[-:]/g, "").replace(" ", "-").slice(0, 13); // 20261209-1642
  const euros = (c) => ((c || 0) / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const STATUT = { demande: "en attente", ouvert: "en cours", "fermé": "clôturé" };

  async function fetchChat(id) {
    const [{ data: c, error }, { data: m }, { data: p }] = await Promise.all([
      sb.from("chats").select("*").eq("id", id).maybeSingle(),
      sb.from("chat_messages").select("*").eq("chat_id", id).order("created_at"),
      sb.from("payments").select("*").eq("chat_id", id).order("created_at"),
    ]);
    if (error || !c) throw new Error("Ce dossier n'a pas pu être lu");
    return { c, messages: m || [], payments: p || [] };
  }

  const person = (uid) => (Store.s.users || []).find(u => u.id === uid);

  // Où ranger un document : selon qui l'a envoyé, nommé avec sa date (toujours le même nom d'une fois sur l'autre)
  const DOCS_CLIENT = "Envoyés par le client", DOCS_STAFF = "Envoyés par le conseiller";
  const day10 = (iso) => new Date(iso).toLocaleDateString("fr-CA");

  /* Range un dossier dans « sink » : { put(path, data), has(path, size) }
     (un dossier du .zip, ou un vrai dossier de l'ordinateur). Renvoie le nombre de documents introuvables. */
  async function addChat(sink, { c, messages, payments }, progress) {
    const who = person(c.client) || {};
    const used = new Set(), missing = [];
    const docs = messages.filter(m => m.attachment?.path);
    let n = 0;
    for (const m of docs) {
      const a = m.attachment, dir = m.from_staff ? DOCS_STAFF : DOCS_CLIENT;
      let name = day10(m.created_at) + " - " + clean(a.name || a.path.split("/").pop(), 80);
      if (used.has((dir + name).toLowerCase())) name = stamp(m.created_at) + " - " + clean(a.name || "document", 80);
      used.add((dir + name).toLowerCase());
      m._file = dir + "/" + name;
      progress?.(++n, docs.length);
      if (m.doc_state === "supprimé") { m._file = null; continue; }
      if (await sink.has(m._file, a.size)) continue; // déjà sauvegardé : on ne le retélécharge pas
      const { data: blob } = await sb.storage.from("chat").download(a.path);
      if (blob) await sink.put(m._file, blob); else { missing.push(name); m._file = null; }
    }
    await sink.put("Conversation.html", page(c, who, messages, payments, missing));
    return missing.length;
  }
  const zipSink = (folder) => ({ put: async (p, d) => { folder.file(p, d); }, has: async () => false });

  // Fiche du client : qui c'est, et la liste de ses dossiers (liens vers chacun)
  function clientPage(who, list) {
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(who.name || "Client")}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#131820;max-width:820px;margin:24px auto;padding:0 16px;line-height:1.5}.muted{color:#59626f}li{margin:6px 0}</style></head><body>
<p class="muted">Papiers &amp; Démarches — mis à jour le ${esc(dt(new Date().toISOString()))}</p>
<h1>${esc(who.name || "Client")}</h1>
${who.email ? `<p>${esc(who.email)}</p>` : ""}${who.phone ? `<p>${esc(who.phone)}</p>` : ""}${who.created ? `<p class="muted">Client depuis le ${esc(dt(who.created))}</p>` : ""}
<h2>Ses dossiers (${list.length})</h2><ul>${list.map(x => `<li><a href="${esc(encodeURI(x.dir))}/Conversation.html">${esc(x.c.topic)}</a> <span class="muted">— commencé le ${esc(dt(x.c.created_at))}, ${esc(STATUT[x.c.status] || x.c.status)}</span></li>`).join("")}</ul>
<p class="muted">Dans chaque dossier : « Conversation.html » (les échanges) et les documents, rangés dans « ${DOCS_CLIENT} » et « ${DOCS_STAFF} ».</p></body></html>`;
  }

  // Noms des dossiers clients : « DUPONT Nadia » ; e-mail ajouté seulement pour deux clients du même nom
  function clientNames(ids) {
    const base = (id) => { const u = person(id) || {}; return clean(((u.last || "").toUpperCase() + " " + (u.first || "")).trim() || u.name || "Client", 50); };
    const count = {}; ids.forEach(id => { const b = base(id); count[b] = (count[b] || 0) + 1; });
    return Object.fromEntries(ids.map(id => { const b = base(id); return [id, count[b] > 1 ? clean(b + " - " + (person(id)?.email || id.slice(0, 8)), 90) : b]; }));
  }
  const chatDir = (c) => clean(day10(c.created_at) + " " + c.topic, 70);

  function page(c, who, messages, payments, missing) {
    const author = (m) => m.from_staff ? (person(m.author)?.first ? person(m.author).first + " (conseiller)" : "Conseiller") : (who.name || "Client");
    const rows = messages.map(m => {
      const a = m.attachment;
      const file = a ? (m._file ? `<a href="${esc(encodeURI(m._file))}">📎 ${esc(a.name || "document")}</a>`
        : `<span class="muted">📎 ${esc(a.name || "document")} — ${m.doc_state === "supprimé" ? "supprimé" : "fichier introuvable"}</span>`) : "";
      const state = m.doc_state === "refusé" ? `<div class="muted">Document refusé${m.doc_note ? " : " + esc(m.doc_note) : ""}</div>` : "";
      return `<div class="msg ${m.from_staff ? "staff" : "client"}"><div class="meta"><strong>${esc(author(m))}</strong> · ${esc(dt(m.created_at))}</div>
        ${m.body ? `<div class="body">${esc(m.body).replace(/\n/g, "<br>")}</div>` : ""}${file}${state}</div>`;
    }).join("");
    const pays = payments.length ? `<h2>Paiements</h2><table><tr><th>Demandé le</th><th>Objet</th><th>Montant</th><th>État</th><th>Reçu</th></tr>${payments.map(p => `<tr>
      <td>${esc(dt(p.created_at))}</td><td>${esc(p.label)} (${p.kind === "acompte" ? "acompte" : "paiement complet"})</td><td>${euros(p.amount_cents)}</td>
      <td>${esc(p.status)}${p.paid_at ? " le " + esc(dt(p.paid_at)) : ""}${p.refund_status ? " · remboursement " + esc(p.refund_status) + (p.refunded_cents ? " (" + euros(p.refunded_cents) + ")" : "") : ""}</td>
      <td>${p.receipt_url ? `<a href="${esc(p.receipt_url)}">Ouvrir le reçu</a>` : ""}</td></tr>`).join("")}</table>` : "";
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${esc(who.name || "Client")} — ${esc(c.topic)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#131820;max-width:820px;margin:24px auto;padding:0 16px;line-height:1.5}
h1{font-size:1.5rem;margin:0 0 4px}h2{font-size:1.15rem;margin:28px 0 10px}.muted{color:#59626f}
.fiche{border:1px solid #d9dee4;border-radius:10px;padding:12px 16px;margin:12px 0 20px}.fiche p{margin:2px 0}
.msg{border-radius:10px;padding:10px 14px;margin:10px 0;border:1px solid #d9dee4;page-break-inside:avoid}.msg.staff{background:#eef6f4;margin-left:40px}.msg.client{margin-right:40px}
.meta{font-size:.85rem;color:#59626f;margin-bottom:4px}table{border-collapse:collapse;width:100%;font-size:.92rem}td,th{border:1px solid #d9dee4;padding:6px 8px;text-align:left;vertical-align:top}
@media print{a{color:#131820}.msg.staff,.msg.client{margin-left:0;margin-right:0}}</style></head><body>
<p class="muted">Papiers &amp; Démarches — sauvegarde du ${esc(dt(new Date().toISOString()))}</p>
<h1>${esc(c.topic)}</h1>
<div class="fiche"><p><strong>${esc(who.name || "Client")}</strong></p>
${who.email ? `<p>${esc(who.email)}</p>` : ""}${who.phone ? `<p>${esc(who.phone)}</p>` : ""}
<p class="muted">Dossier ${esc(STATUT[c.status] || c.status)} · commencé le ${esc(dt(c.created_at))}</p></div>
${c.question ? `<h2>Demande de départ</h2><div class="msg client">${esc(c.question).replace(/\n/g, "<br>")}</div>` : ""}
<h2>Conversation</h2>${rows || `<p class="muted">Aucun message.</p>`}
${pays}
${missing.length ? `<p class="muted">Fichiers introuvables au moment de la sauvegarde : ${missing.map(esc).join(", ")}</p>` : ""}
<p class="muted" style="margin-top:32px;font-size:.85rem">Les documents sont rangés à côté de ce fichier, dans « ${DOCS_CLIENT} » et « ${DOCS_STAFF} ». Pour imprimer : Ctrl + P.</p>
</body></html>`;
  }

  function save(blob, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  async function dossier(id) {
    const JSZip = await loadZip();
    const data = await fetchChat(id);
    const who = person(data.c.client) || {};
    const zip = new JSZip();
    toast("Préparation du dossier…");
    const miss = await addChat(zipSink(zip), data, (i, n) => toast(`Préparation du dossier… document ${i} sur ${n}`));
    const blob = await zip.generateAsync({ type: "blob" });
    save(blob, `${clean(who.name || "Client", 40)} - ${clean(data.c.topic, 40)} - ${today()}.zip`);
    toast(miss ? `Dossier téléchargé (${miss} document${miss > 1 ? "s" : ""} introuvable${miss > 1 ? "s" : ""})` : "Dossier téléchargé");
    return blob;
  }

  /* Parcourt tous les dossiers, client par client, et les range avec makeSink(chemin) :
     « DUPONT Nadia/Fiche client.html » et « DUPONT Nadia/2026-12-01 Titre de séjour/… » */
  async function eachClient(makeSink, onStep) {
    const { data: chats, error } = await sb.from("chats").select("id, client, topic, status, created_at").order("created_at");
    if (error) throw new Error("La liste des dossiers n'a pas pu être lue");
    const all = chats || [], byClient = new Map();
    all.forEach(c => { if (!byClient.has(c.client)) byClient.set(c.client, []); byClient.get(c.client).push(c); });
    const names = clientNames([...byClient.keys()]);
    let miss = 0, i = 0;
    for (const [uid, list] of byClient) {
      const used = new Set(), entries = [];
      for (const c of list) {
        i++; onStep?.(i, all.length);
        let dir = chatDir(c); for (let k = 2; used.has(dir.toLowerCase()); k++) dir = chatDir(c) + " (" + k + ")";
        used.add(dir.toLowerCase());
        miss += await addChat(makeSink(names[uid] + "/" + dir), await fetchChat(c.id));
        entries.push({ c, dir });
      }
      await makeSink(names[uid]).put("Fiche client.html", clientPage(person(uid) || {}, entries));
    }
    return { count: all.length, clients: byClient.size, miss };
  }

  // Tout dans un .zip (bouton « Tout sauvegarder »)
  async function tout(onStep) {
    const JSZip = await loadZip();
    const zip = new JSZip();
    const r = await eachClient((p) => zipSink(zip.folder(p)), onStep);
    zip.file("LISEZ-MOI.txt", `Sauvegarde Papiers & Démarches du ${dt(new Date().toISOString())}\r\n${r.clients} client(s), ${r.count} dossier(s).\r\nUn dossier par client : ouvrez « Fiche client.html » (double-clic), puis chaque dossier et sa « Conversation.html ».\r\nLes documents sont rangés dans « ${DOCS_CLIENT} » et « ${DOCS_STAFF} ».\r\n`);
    const blob = await zip.generateAsync({ type: "blob" });
    return { ...r, blob, name: `Sauvegarde Papiers et Démarches - ${today()}.zip` };
  }

  // Un vrai dossier de l'ordinateur : crée les sous-dossiers au besoin, ne supprime jamais rien
  function dirSink(root, base) {
    const parts = (p) => (base + "/" + p).split("/").filter(Boolean);
    const walk = async (segs, create) => { let d = root; for (const s of segs) d = await d.getDirectoryHandle(s, { create }); return d; };
    return {
      async put(p, data) {
        const segs = parts(p), file = segs.pop(), d = await walk(segs, true);
        const w = await (await d.getFileHandle(file, { create: true })).createWritable(); await w.write(data); await w.close();
      },
      async has(p, size) {
        try { const segs = parts(p), file = segs.pop(), d = await walk(segs, false); const f = await (await d.getFileHandle(file)).getFile(); return size == null || f.size === size; }
        catch { return false; }
      },
    };
  }

  /* ---------------------------------------------------------
     Sauvegarde automatique dans un dossier de l'ordinateur
     (Chrome / Edge sur ordinateur). Le gérant choisit le dossier
     une fois ; ensuite, chaque jour où l'espace conseiller est
     ouvert, le classement par client y est mis à jour
     (« Sauvegardes Papiers et Démarches/DUPONT Nadia/… »).
     Rien n'est jamais effacé de ce dossier.
     --------------------------------------------------------- */
  const EVERY = 20 * 3600 * 1000; // au plus une par jour (20 h d'écart)
  const COMMON = "Sauvegardes Papiers et Démarches"; // le dossier commun, toujours le même nom
  const LAST = "pd_autosave_last";
  const supported = () => "showDirectoryPicker" in window;
  // Petit coffre IndexedDB : le « dossier choisi » ne peut pas aller dans localStorage
  const idb = (mode, fn) => new Promise((ok, ko) => {
    const r = indexedDB.open("pd-sauvegarde", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onerror = () => ko(r.error);
    r.onsuccess = () => { const tx = r.result.transaction("kv", mode), st = tx.objectStore("kv"), q = fn(st); tx.oncomplete = () => ok(q?.result); tx.onerror = () => ko(tx.error); };
  });
  const getDir = () => idb("readonly", st => st.get("dir")).catch(() => null);
  const setDir = (h) => idb("readwrite", st => h ? st.put(h, "dir") : st.delete("dir"));
  const lastAt = () => +localStorage.getItem(LAST) || 0;

  async function chooseDir() {
    const h = await window.showDirectoryPicker({ id: "pd-sauvegarde", mode: "readwrite", startIn: "documents" });
    await setDir(h);
    return h;
  }
  async function allowed(h, ask) {
    const o = { mode: "readwrite" };
    if (await h.queryPermission(o) === "granted") return true;
    return ask ? (await h.requestPermission(o)) === "granted" : false;
  }
  async function writeTo(h, onStep) {
    const r = await eachClient((p) => dirSink(h, COMMON + "/" + p), onStep);
    await dirSink(h, COMMON).put("LISEZ-MOI.txt", `Sauvegarde Papiers & Démarches, mise à jour le ${dt(new Date().toISOString())}\r\n${r.clients} client(s), ${r.count} dossier(s).\r\nUn dossier par client : ouvrez « Fiche client.html » (double-clic), puis chaque dossier et sa « Conversation.html ».\r\nLes documents sont rangés dans « ${DOCS_CLIENT} » et « ${DOCS_STAFF} ».\r\nCe classement est mis à jour chaque jour ; rien n'y est jamais effacé.\r\n`);
    localStorage.setItem(LAST, Date.now());
    return r;
  }
  async function status() {
    if (!supported()) return { supported: false };
    const h = await getDir();
    return { supported: true, dir: h?.name || null, last: lastAt() || null };
  }
  async function runNow(ask, onStep) {
    const h = await getDir(); if (!h) throw new Error("Choisissez d'abord le dossier de sauvegarde");
    if (!(await allowed(h, ask))) throw new Error("Autorisez l'accès au dossier de sauvegarde");
    return writeTo(h, onStep);
  }

  // Bandeau discret quand Chrome redemande l'autorisation (il faut un clic)
  function askBar(h) {
    if (document.querySelector(".autosave-bar")) return;
    const bar = document.createElement("div");
    bar.className = "autosave-bar"; bar.setAttribute("role", "status");
    bar.innerHTML = `${ico("hard-drive-download")}<span>Sauvegarde du jour dans « ${esc(h.name)} »</span>
      <button type="button" class="btn btn-primary btn-sm">Sauvegarder</button>
      <button type="button" class="install-later" aria-label="Plus tard">${ico("x")}</button>`;
    document.body.appendChild(bar);
    const [go, later] = bar.querySelectorAll("button");
    later.onclick = () => bar.remove();
    go.onclick = async () => {
      go.disabled = true;
      try {
        if (!(await allowed(h, true))) { toast("Accès au dossier refusé : sauvegarde non faite"); bar.remove(); return; }
        const r = await writeTo(h, (i, n) => { bar.querySelector("span").textContent = `Sauvegarde : dossier ${i} sur ${n}…`; });
        toast(`Sauvegarde faite : ${r.count} dossier${r.count > 1 ? "s" : ""}`);
      } catch (e) { toast("Sauvegarde non faite : " + e.message); }
      bar.remove();
    };
  }

  let busy = false;
  async function tick() {
    if (busy || !supported() || Store.me()?.role !== "gerant" || Date.now() - lastAt() < EVERY) return;
    const h = await getDir(); if (!h) return;
    busy = true;
    try {
      if (await allowed(h, false)) { const r = await writeTo(h); toast(`Sauvegarde du jour faite : ${r.count} dossier${r.count > 1 ? "s" : ""}`); }
      else askBar(h);
    } catch (e) { console.error("sauvegarde auto", e); }
    busy = false;
  }
  // Première vérification 30 s après l'ouverture, puis toutes les 30 minutes
  if (typeof ESPACE !== "undefined" && ESPACE === "conseiller") { setTimeout(tick, 30000); setInterval(tick, 30 * 60000); }

  return { dossier, tout, save, auto: { supported, status, chooseDir, runNow, off: () => setDir(null) } };
})();
