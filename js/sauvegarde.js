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

  // Ajoute un dossier dans le zip (à la racine, ou dans un sous-dossier) ; renvoie le nombre de documents manquants
  async function addChat(zip, { c, messages, payments }, folder, progress) {
    const who = person(c.client) || {};
    const used = new Set(), missing = [];
    const docs = messages.filter(m => m.attachment?.path);
    let n = 0;
    for (const m of docs) {
      const a = m.attachment;
      let name = clean(a.name || a.path.split("/").pop(), 80);
      if (used.has(name.toLowerCase())) name = stamp(m.created_at) + " " + name;
      used.add(name.toLowerCase());
      m._file = "documents/" + name;
      if (m.doc_state === "supprimé") { m._file = null; continue; }
      const { data: blob } = await sb.storage.from("chat").download(a.path);
      if (blob) folder.file(m._file, blob); else { missing.push(name); m._file = null; }
      progress?.(++n, docs.length);
    }
    folder.file("conversation.html", page(c, who, messages, payments, missing));
    return missing.length;
  }

  function page(c, who, messages, payments, missing) {
    const author = (m) => m.from_staff ? (person(m.author)?.first ? person(m.author).first + " (conseiller)" : "Conseiller") : (who.name || "Client");
    const rows = messages.map(m => {
      const a = m.attachment;
      const file = a ? (m._file ? `<a href="${esc(m._file)}">📎 ${esc(a.name || "document")}</a>`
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
<p class="muted" style="margin-top:32px;font-size:.85rem">Les documents sont dans le dossier « documents » à côté de ce fichier. Pour imprimer : Ctrl + P.</p>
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
    const miss = await addChat(zip, data, zip, (i, n) => toast(`Préparation du dossier… document ${i} sur ${n}`));
    const blob = await zip.generateAsync({ type: "blob" });
    save(blob, `${clean(who.name || "Client", 40)} - ${clean(data.c.topic, 40)} - ${today()}.zip`);
    toast(miss ? `Dossier téléchargé (${miss} document${miss > 1 ? "s" : ""} introuvable${miss > 1 ? "s" : ""})` : "Dossier téléchargé");
    return blob;
  }

  // Tous les dossiers : un dossier par client, un sous-dossier par demande
  async function tout(onStep) {
    const JSZip = await loadZip();
    const { data: chats, error } = await sb.from("chats").select("id, client, topic, created_at").order("created_at");
    if (error) throw new Error("La liste des dossiers n'a pas pu être lue");
    const zip = new JSZip(), names = new Set();
    let miss = 0, i = 0;
    for (const ch of chats || []) {
      i++; onStep?.(i, chats.length);
      const who = person(ch.client) || {};
      const base = `${clean(who.name || "Client", 40)}/${ch.created_at.slice(0, 10)} ${clean(ch.topic, 40)}`;
      let dir = base; for (let k = 2; names.has(dir); k++) dir = base + " (" + k + ")";
      names.add(dir);
      miss += await addChat(zip, await fetchChat(ch.id), zip.folder(dir));
    }
    zip.file("LISEZ-MOI.txt", `Sauvegarde Papiers & Démarches du ${dt(new Date().toISOString())}\r\n${chats.length} dossier(s), rangés par client.\r\nDans chaque dossier : ouvrez « conversation.html » (double-clic) ; les pièces sont dans « documents ».\r\n`);
    const blob = await zip.generateAsync({ type: "blob" });
    return { blob, name: `Sauvegarde Papiers et Démarches - ${today()}.zip`, count: chats.length, miss };
  }

  return { dossier, tout, save };
})();
