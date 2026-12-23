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

  // Toutes les lignes, même au-delà de 1000 ; une erreur arrête tout (jamais de copie vide à la place d'une bonne)
  async function lignes(req) {
    const out = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await req().range(i, i + 999);
      if (error || !data) throw new Error("Les dossiers n'ont pas pu être lus. Vérifiez votre connexion.");
      out.push(...data); if (data.length < 1000) return out;
    }
  }
  async function fetchChat(id) {
    const [{ data: c, error }, messages, payments] = await Promise.all([
      sb.from("chats").select("*").eq("id", id).maybeSingle(),
      lignes(() => sb.from("chat_messages").select("*").eq("chat_id", id).order("created_at").order("id")),
      lignes(() => sb.from("payments").select("*").eq("chat_id", id).order("created_at").order("id")),
    ]);
    if (error || !c) throw new Error("Ce dossier n'a pas pu être lu");
    return { c, messages, payments };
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
      const deja = await sink.has(m._file, a.size); // déjà sauvegardé : on ne le retélécharge pas
      const { data: blob } = deja ? {} : await sb.storage.from("chat").download(a.path);
      if (blob) await sink.put(m._file, blob); else if (!deja) { missing.push(name); m._file = null; }
      // La photo entière du client, avant recadrage, à côté du document
      const o = a.original, po = dir + "/" + name.replace(/\.[^.]*$/, "") + " - photo d'origine.jpg";
      if (typeof o === "string" && o.startsWith(c.id + "/") && !(await sink.has(po))) {
        const { data: b2 } = await sb.storage.from("chat").download(o); if (b2) await sink.put(po, b2);
      }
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

  /* Parcourt les dossiers, client par client, et les range avec makeSink(chemin) :
     « DUPONT Nadia/Fiche client.html » et « DUPONT Nadia/2026-12-01 Titre de séjour/… »
     idx (dossier de l'ordinateur) retient le dossier donné à chaque client et à chaque demande :
     un nom corrigé ou un homonyme ne crée jamais de doublon. seulement : ne refaire que ce qui a changé. */
  const listeChats = async () => (await lignes(() => sb.from("chats").select("id, client, topic, status, created_at, updated_at").order("created_at").order("id")))
    .filter(c => !person(c.client)?.test); // jamais les clients de test
  async function eachClient(makeSink, onStep, { idx = null, seulement = false, noter = null } = {}) {
    const all = await listeChats(), byClient = new Map();
    all.forEach(c => { if (!byClient.has(c.client)) byClient.set(c.client, []); byClient.get(c.client).push(c); });
    const neufs = clientNames([...byClient.keys()]), plan = [], pris = new Set(Object.values(idx?.clients || {}).map(n => n.toLowerCase()));
    for (const [uid, list] of byClient) {
      let nom = idx?.clients[uid];
      if (!nom) { nom = neufs[uid]; for (let k = 2; pris.has(nom.toLowerCase()); k++) nom = neufs[uid] + " (" + k + ")"; pris.add(nom.toLowerCase()); if (idx) idx.clients[uid] = nom; }
      const used = new Set(Object.values(idx?.chats || {}).filter(x => x.client === uid).map(x => x.dir.toLowerCase()));
      const entries = list.map(c => {
        let dir = idx?.chats[c.id]?.dir;
        if (!dir) { dir = chatDir(c); for (let k = 2; used.has(dir.toLowerCase()); k++) dir = chatDir(c) + " (" + k + ")"; used.add(dir.toLowerCase()); if (idx) idx.chats[c.id] = { client: uid, dir, at: null }; }
        return { c, dir };
      });
      const faire = seulement ? entries.filter(x => idx.chats[x.c.id].at !== x.c.updated_at) : entries;
      if (faire.length) plan.push({ uid, nom, entries, faire });
    }
    if (idx) idx.absents = Object.keys(idx.chats).filter(id => !all.some(c => c.id === id)).length; // supprimés du site : la copie reste
    if (plan.length) await noter?.();
    const total = plan.reduce((n, p) => n + p.faire.length, 0);
    let miss = 0, i = 0;
    for (const { uid, nom, entries, faire } of plan) {
      for (const { c, dir } of faire) {
        i++; onStep?.(i, total);
        miss += await addChat(makeSink(nom + "/" + dir), await fetchChat(c.id));
        if (idx) idx.chats[c.id].at = c.updated_at;
      }
      await makeSink(nom).put("Fiche client.html", clientPage(person(uid) || {}, entries));
    }
    return { count: all.length, faits: total, clients: byClient.size, miss };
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
      async lire(p) {
        try { const segs = parts(p), file = segs.pop(), d = await walk(segs, false); return await (await (await d.getFileHandle(file)).getFile()).text(); }
        catch (e) { if (e.name === "NotFoundError") return null; throw e; }
      },
    };
  }

  /* ---------------------------------------------------------
     Sauvegarde automatique dans un dossier de l'ordinateur
     (Chrome / Edge sur ordinateur, gérants seulement). Le gérant
     choisit le dossier une fois ; ensuite chaque changement y est
     recopié environ une minute après, et avant la déconnexion.
     Une vérification complète est faite une fois par jour.
     Rien n'est jamais effacé de ce dossier.
     --------------------------------------------------------- */
  const EVERY = 20 * 3600 * 1000; // vérification complète : une par jour (20 h d'écart)
  const COMMON = "Sauvegardes Papiers et Démarches"; // le dossier commun, toujours le même nom
  const INDEX = "index-sauvegarde.json"; // quel dossier pour quel client : évite les doublons
  const LAST = "pd_autosave_last", FULL = "pd_autosave_full", PLUS_TARD = "pd_autosave_plus_tard";
  const supported = () => "showDirectoryPicker" in window && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); // ordinateur seulement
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
  async function ecrire(h, onStep, seulement) {
    const racine = dirSink(h, COMMON), complet = !seulement;
    let idx = null; const lu = await racine.lire(INDEX);
    try { idx = lu && JSON.parse(lu); } catch { /* index abîmé : on le refait */ }
    if (!idx?.clients || !idx?.chats) idx = { v: 1, clients: {}, chats: {}, absents: 0 };
    const noter = () => racine.put(INDEX, JSON.stringify(idx, null, 1));
    const r = await eachClient((p) => dirSink(h, COMMON + "/" + p), onStep, { idx, seulement, noter });
    if (r.faits || complet) {
      await noter();
      await racine.put("LISEZ-MOI.txt", `Sauvegarde Papiers & Démarches, mise à jour le ${dt(new Date().toISOString())}\r\n${r.clients} client(s), ${r.count} dossier(s).\r\nUn dossier par client : ouvrez « Fiche client.html » (double-clic), puis chaque dossier et sa « Conversation.html ».\r\nLes documents sont rangés dans « ${DOCS_CLIENT} » et « ${DOCS_STAFF} ».\r\nCe classement se met à jour tout seul ; rien n'y est jamais effacé.\r\nNe supprimez pas « ${INDEX} » et ne renommez pas les dossiers : c'est ce qui évite les doublons.\r\n`);
    }
    localStorage.setItem(LAST, Date.now()); if (complet) localStorage.setItem(FULL, Date.now());
    return { ...r, absents: idx.absents };
  }
  // Une seule sauvegarde à la fois, même avec deux onglets ouverts
  let busy = false;
  async function writeTo(h, onStep, seulement = false) {
    const go = async () => { busy = true; try { return await ecrire(h, onStep, seulement); } finally { busy = false; } };
    return navigator.locks ? navigator.locks.request("pd-sauvegarde", go) : go();
  }
  async function status() {
    if (!supported()) return { supported: false };
    const h = await getDir();
    return { supported: true, dir: h?.name || null, last: lastAt() || null, auto: estGerant() };
  }
  async function runNow(ask, onStep) {
    const h = await getDir(); if (!h) throw new Error("Choisissez d'abord le dossier de sauvegarde");
    if (!(await allowed(h, ask))) throw new Error("Autorisez l'accès au dossier de sauvegarde");
    return writeTo(h, onStep);
  }

  // Bandeau discret : Chrome redemande l'autorisation, ou aucun dossier n'est encore choisi (il faut un clic)
  function askBar(h) {
    if (document.querySelector(".autosave-bar, .install-bar")) return; // une seule proposition à la fois
    const bar = document.createElement("div");
    bar.className = "autosave-bar"; bar.setAttribute("role", "status");
    bar.innerHTML = `${ico("hard-drive-download")}<span>${h ? `Sauvegarde dans « ${esc(h.name)} » : Chrome demande votre accord` : "Gardez une copie des dossiers sur cet ordinateur"}</span>
      <button type="button" class="btn btn-primary btn-sm">${h ? "Sauvegarder" : "Choisir le dossier"}</button>
      <button type="button" class="install-later" aria-label="Plus tard">${ico("x")}</button>`;
    document.body.appendChild(bar);
    if (window.lucide) lucide.createIcons();
    const [go, later] = bar.querySelectorAll("button");
    later.onclick = () => { localStorage.setItem(PLUS_TARD, Date.now() + (h ? 4 * 3600e3 : 7 * 86400e3)); bar.remove(); };
    go.onclick = async () => {
      go.disabled = true;
      try {
        const d = h || await chooseDir();
        if (!(await allowed(d, true))) { toast("Accès au dossier refusé : sauvegarde non faite"); bar.remove(); return; }
        const r = await writeTo(d, (i, n) => { bar.querySelector("span").textContent = `Sauvegarde : dossier ${i} sur ${n}…`; });
        toast(`Sauvegarde faite : ${r.count} dossier${r.count > 1 ? "s" : ""}`);
      } catch (e) { if (e.name !== "AbortError") toast("Sauvegarde non faite : " + e.message); }
      bar.remove();
    };
  }

  // Les vrais gérants seulement : ni l'administrateur (même « à la place de »), ni un compte de test
  const estGerant = () => { const m = Store.me(); return m?.role === "gerant" && !m.test && !(typeof Place !== "undefined" && Place.actif()) && !(typeof Essai !== "undefined" && Essai.actif()); };
  async function tick() {
    if (busy || !supported() || !estGerant()) return;
    const h = await getDir(), attendre = Date.now() < (+localStorage.getItem(PLUS_TARD) || 0);
    if (!h) { if (!attendre) askBar(null); return; }
    try {
      if (!(await allowed(h, false))) { if (!attendre) askBar(h); return; }
      const complet = Date.now() - (+localStorage.getItem(FULL) || 0) >= EVERY;
      const r = await writeTo(h, null, !complet);
      if (complet) toast(`Sauvegarde du jour faite : ${r.count} dossier${r.count > 1 ? "s" : ""}`);
    } catch (e) { console.error("sauvegarde auto", e); }
  }

  /* Avant « Me déconnecter » : on enregistre ce qui manque. Renvoie false si la personne préfère rester. */
  async function avantDeQuitter() {
    if (!supported() || !estGerant()) return true;
    const h = await getDir(); if (!h) return true;
    try {
      if (!(await allowed(h, true))) throw new Error("l'accès au dossier de l'ordinateur n'est pas autorisé");
      toast("Enregistrement sur votre ordinateur avant de quitter…");
      await writeTo(h, (i, n) => toast(`Enregistrement avant de quitter : dossier ${i} sur ${n}…`), true);
      return true;
    } catch (e) { return confirm("La sauvegarde sur cet ordinateur n'a pas pu se faire : " + e.message + "\n\nVous déconnecter quand même ? Les dossiers restent sur le site."); }
  }

  if (typeof ESPACE !== "undefined" && ESPACE === "conseiller") {
    // Une question légère au site chaque minute (« quoi de neuf ? ») : seuls les dossiers changés sont recopiés
    setTimeout(tick, 30000); setInterval(tick, 60000);
    document.addEventListener("visibilitychange", () => { if (document.hidden) tick(); });
    // Fermeture de la fenêtre pendant une copie : le navigateur demande de patienter
    window.addEventListener("beforeunload", (e) => { if (busy) { e.preventDefault(); e.returnValue = ""; } });
  }

  return { dossier, tout, save, enCours: () => busy, auto: { supported, status, chooseDir, runNow, avantDeQuitter, off: () => setDir(null), tick } };
})();
