/* =========================================================
   Chat entre un client (avec un compte) et l'équipe.
   Pas de service extérieur : tout passe par la base Supabase.
   - Le client demande une conversation : un domaine + sa question.
   - L'équipe est notifiée, ouvre la conversation (ou non) et peut
     la fermer à tout moment. Fermée, elle reste lisible mais le
     client ne peut plus écrire ; il peut en demander une nouvelle.
   La base vérifie elle-même qui a le droit d'écrire (supabase/chat.sql).
   ========================================================= */
const Chat = (() => {
  const STATUS = {
    demande: { label: "En attente", cls: "" },
    ouvert: { label: "Ouverte", cls: "ok" },
    "fermé": { label: "Dossier clôturé", cls: "muted" },
  };
  const hour = (iso) => new Date(iso).toLocaleTimeString(LOC(), { hour: "2-digit", minute: "2-digit" });
  const day = (iso) => {
    const d = new Date(iso), t = new Date();
    if (d.toDateString() === t.toDateString()) return "Aujourd'hui";
    t.setDate(t.getDate() - 1);
    if (d.toDateString() === t.toDateString()) return "Hier";
    return d.toLocaleDateString(LOC(), { weekday: "long", day: "numeric", month: "long" });
  };
  const when = (iso) => `${day(iso)} à ${hour(iso)}`;
  const badge = (st) => `<span class="badge chat-badge ${STATUS[st]?.cls || ""}">${esc(STATUS[st]?.label || st)}</span>`;

  /* ---- Accès à la base ---- */
  const fail = (error, msg) => { if (error) { console.error(error); throw new Error(horsLigne(error) ? "Pas de connexion internet : rien n'est parti. Réessayez dans un instant." : msg); } };
  async function list() {
    const { data, error } = await sb.from("chats").select("*").order("updated_at", { ascending: false });
    fail(error, "Impossible de charger les conversations");
    // À la place d'un membre : le client de test, visible du seul administrateur, n'est pas montré
    return aLaPlace() ? (data || []).filter(c => Store.s.users.some(u => u.id === c.client)) : data || [];
  }
  async function get(id) {
    // Tout est demandé en même temps : sur un téléphone, chaque aller-retour compte
    let clientLang = null; // langue choisie par le client pour lire les réponses (vide = français)
    const [{ data: c, error: e1 }, { data: m, error: e2 }, { data: pay }, { data: cvs }, { data: calls }, { data: dvs }, { data: dts }, { data: trs }, { data: sos }] = await Promise.all([
      sb.from("chats").select("*").eq("id", id).maybeSingle().then(async (r) => {
        if (r.data?.client) { const { data: pr } = await sb.from("profiles").select("lang").eq("id", r.data.client).maybeSingle(); clientLang = pr?.lang && pr.lang !== "FR" ? pr.lang : null; }
        return r;
      }),
      sb.from("chat_messages").select("*").eq("chat_id", id).order("created_at"),
      sb.from("payments").select("*").eq("chat_id", id),
      sb.from("cv_forms").select("*").eq("chat_id", id),
      sb.from("call_offers").select("*").eq("chat_id", id),
      // Devis et demandes de tarif (la base ne renvoie que ce que chacun a le droit de voir)
      sb.from("devis_client").select("*").eq("chat_id", id),
      Store.isStaff() ? sb.from("demandes_tarif").select("*").eq("chat_id", id).order("created_at") : Promise.resolve({ data: [] }),
      typeof Traduction !== "undefined" ? Traduction.charger(id) : Promise.resolve({ data: [] }),
      sb.from("traduction_souhaits").select("*").eq("chat_id", id).order("created_at"),
    ]);
    fail(e1 || e2, "Impossible de charger la conversation");
    return c ? { clientLang, ...c, messages: m || [], payments: Object.fromEntries((pay || []).map(x => [x.id, x])), cvForms: Object.fromEntries((cvs || []).map(x => [x.id, x])), callOffers: Object.fromEntries((calls || []).map(x => [x.id, x])), devis: Object.fromEntries((dvs || []).map(x => [x.id, x])), demandesTarif: dts || [], traductions: trs || [], souhaits: sos || [] } : null;
  }
  async function request(topic, question) {
    const { data, error } = await sb.from("chats").insert({ client: Store.s.user, topic, question, ...(Choix.lire() ? { choix: Choix.lire().code } : {}) }).select().single();
    fail(error, "La demande n'a pas pu être envoyée, réessayez"); return data;
  }
  async function send(chatId, body) {
    const { error } = await sb.from("chat_messages").insert({ chat_id: chatId, body });
    fail(error, "Message non envoyé : la conversation est peut-être fermée");
  }
  /* Document : rangé dans le dossier de la conversation, espace privé */
  const FICHIERS = {
    "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png",
    "application/msword": "doc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.oasis.opendocument.text": "odt",
  };
  const PAR_EXTENSION = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", odt: "application/vnd.oasis.opendocument.text" };
  const ACCEPT_FICHIER = "application/pdf,image/*,.doc,.docx,.odt";
  // Un fichier du téléphone : on garde l'original (images exotiques converties en JPEG)
  async function prepFile(file) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    let mime = FICHIERS[file.type] ? file.type : PAR_EXTENSION[ext] || file.type;
    if (FICHIERS[mime]) return mime === file.type ? file : new Blob([file], { type: mime });
    if (file.type.startsWith("image/")) {
      try {
        const bmp = await createImageBitmap(file), cv = document.createElement("canvas");
        const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
        cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
        cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
        return await new Promise(r => cv.toBlob(r, "image/jpeg", 0.88));
      } catch { /* format illisible */ }
    }
    return null;
  }
  // Montre le fichier choisi et demande confirmation : "send" | "change" | null (annulé)
  function confirmFile(blob, name, who = "votre conseiller", photoJointe = false) {
    return new Promise((resolve) => {
      const img = /^image\//.test(blob.type), pdf = blob.type === "application/pdf", url = img || pdf ? URL.createObjectURL(blob) : "";
      const size = blob.size < 1024 * 1024 ? Math.max(1, Math.round(blob.size / 1024)) + " Ko" : (blob.size / 1024 / 1024).toFixed(1).replace(".", ",") + " Mo";
      const kind = blob.type === "application/pdf" ? "PDF" : img ? "Image" : "Document Word";
      const d = document.createElement("dialog");
      d.className = "pay-dialog file-dialog";
      d.innerHTML = `<h3>Envoyer ce fichier ?</h3>
        <div class="file-preview">${img ? `<img src="${url}" alt="Aperçu du fichier choisi">`
          : pdf ? `<span class="file-preview-ico" role="status">${ico("file-text")}<strong>PDF</strong><span class="small">Préparation de l'aperçu…</span></span>`
          : `<span class="file-preview-ico">${ico("file-text")}<strong>${kind}</strong><span class="small">Pas d'aperçu pour un document Word : vérifiez bien le nom.</span></span>`}</div>
        <p class="small muted" data-pages hidden style="margin:0 0 6px"></p>
        ${pdf ? `<p class="small" style="margin:0 0 6px"><a data-grand href="${url}" target="_blank" rel="noopener">${ico("maximize-2")} Ouvrir en grand</a></p>` : ""}
        <p class="file-preview-name"><strong>${esc(name)}</strong><span class="small muted">${kind} · ${size}</span></p>
        <p class="small muted">Vérifiez que c'est le bon fichier : ${esc(who)} le recevra dès que vous appuyez sur « Envoyer ».</p>
        ${photoJointe ? `<p class="small muted">Votre photo entière est jointe aussi, au cas où il faudrait refaire le cadrage.</p>` : ""}
        <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button type="button" class="btn btn-ghost" data-change>${ico("refresh-cw")} Changer</button><button type="button" class="btn btn-primary" data-ok>${ico("send")} Envoyer</button></div>`;
      document.body.appendChild(d); if (window.lucide) lucide.createIcons();
      let vue = "";
      const done = (v) => { d.close(); d.remove(); if (url) URL.revokeObjectURL(url); if (vue) URL.revokeObjectURL(vue); resolve(v); };
      // PDF : la première page en image, visible sur tous les appareils (un PDF dans la page ne s'affiche pas sur beaucoup de téléphones)
      if (pdf) (typeof Scan !== "undefined" ? Scan.apercuPdf(blob) : Promise.resolve(null)).then(ap => {
        if (!d.isConnected) return;
        const box = d.querySelector(".file-preview");
        if (!ap) { box.querySelector(".small").textContent = "Aperçu non disponible ici : touchez « Ouvrir en grand »."; return; }
        vue = URL.createObjectURL(ap.image);
        box.innerHTML = `<img src="${vue}" alt="Aperçu du fichier choisi">`;
        if (ap.pages > 1) { const p = d.querySelector("[data-pages]"); p.textContent = `Page 1 sur ${ap.pages}`; p.hidden = false; }
        if (ap.pages === 1 && navigator.pdfViewerEnabled === false) d.querySelector("[data-grand]").href = vue; // appareil sans lecteur de PDF
      });
      d.querySelector("[data-x]").onclick = () => done(null);
      d.querySelector("[data-change]").onclick = () => done("change");
      d.querySelector("[data-ok]").onclick = () => done("send");
      d.addEventListener("cancel", (e) => { e.preventDefault(); done(null); });
      d.showModal(); d.querySelector("[data-ok]").focus();
    });
  }
  // Aperçu de ce que le client va recevoir, avant de confirmer l'envoi : true | false
  function confirmApercu({ titre, intro, html, ok = "Envoyer au client" }) {
    return new Promise((resolve) => {
      const d = document.createElement("dialog");
      d.className = "pay-dialog apercu-dialog";
      d.innerHTML = `<h3>${esc(titre)}</h3><p class="small muted">${esc(intro)}</p>
        <div class="apercu-box" inert>${html}</div>
        <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button type="button" class="btn btn-primary" data-ok>${ico("send")} ${esc(ok)}</button></div>`;
      document.body.appendChild(d); if (window.lucide) lucide.createIcons();
      const done = (v) => { d.close(); d.remove(); resolve(v); };
      d.querySelector("[data-x]").onclick = () => done(false);
      d.querySelector("[data-ok]").onclick = () => done(true);
      d.addEventListener("cancel", (e) => { e.preventDefault(); done(false); });
      d.showModal(); d.querySelector("[data-ok]").focus();
    });
  }
  // original : la photo entière du client, avant recadrage (visible par l'équipe, voir docCard)
  // Dépose le fichier et rend sa fiche (sans l'envoyer dans la conversation)
  async function deposer(chatId, blob, name, thumbBlob, original) {
    const ap = !thumbBlob && blob.type === "application/pdf" && typeof Scan !== "undefined" ? await Scan.apercuPdf(blob) : null;
    if (ap) thumbBlob = ap.thumb;
    const mime = blob.type || "image/jpeg", ext = FICHIERS[mime] || "jpg";
    const base = `${chatId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, path = `${base}.${ext}`;
    let thumb;
    if (thumbBlob) {
      const { error } = await sb.storage.from("chat").upload(base + "-apercu.jpg", thumbBlob, { contentType: "image/jpeg", upsert: false });
      if (!error) thumb = base + "-apercu.jpg";
    }
    let entiere; // si elle ne part pas, le document recadré part quand même
    if (original) {
      const { error } = await sb.storage.from("chat").upload(base + "-original.jpg", original, { contentType: "image/jpeg", upsert: false });
      if (!error) entiere = base + "-original.jpg";
    }
    const { error: e1 } = await sb.storage.from("chat").upload(path, blob, { contentType: mime, upsert: false });
    fail(e1, "Le document n'a pas pu être envoyé (10 Mo maximum)");
    return { path, name, mime, size: blob.size, ...(thumb ? { thumb } : {}), ...(ap && !ap.scan ? { pages: ap.pages } : {}), ...(entiere ? { original: entiere } : {}) };
  }
  async function sendDoc(chatId, blob, name, thumbBlob, original) {
    const attachment = await deposer(chatId, blob, name, thumbBlob, original);
    const { error: e2 } = await sb.from("chat_messages").insert({ chat_id: chatId, body: "", attachment });
    fail(e2, "Le document n'a pas pu être envoyé");
  }
  // Photo entière d'un document, seulement si elle est bien rangée dans cette conversation
  const originalDe = (m) => { const o = m?.attachment?.original; return typeof o === "string" && o.startsWith(m.chat_id + "/") ? o : null; };
  async function removeDoc(msg, state, note) {
    const { error } = await sb.from("chat_messages").update({ doc_state: state, doc_note: note || null }).eq("id", msg.id);
    fail(error, "Action impossible pour le moment");
    const a = msg.attachment || {}, paths = [a.path, a.thumb, originalDe(msg)].filter(Boolean);
    if (paths.length) await sb.storage.from("chat").remove(paths); // le fichier est effacé
  }
  async function urlFor(path) {
    const c = urlCache.get(path); if (c?.until > Date.now()) return c.url;
    const { data } = await sb.storage.from("chat").createSignedUrl(path, 3600);
    if (data?.signedUrl) urlCache.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60000 });
    return data?.signedUrl;
  }
  /* Liens temporaires (1 h) pour afficher les documents d'un fil */
  const urlCache = new Map(); // chemin → { url, until } : on ne redemande pas un lien encore valable
  async function fillDocs(root) {
    const links = [...root.querySelectorAll("a[data-doc]")], imgs = [...root.querySelectorAll("img[data-thumb]")];
    if (!links.length && !imgs.length) return;
    const now = Date.now();
    const missing = [...new Set([...links.map(a => a.dataset.doc), ...imgs.map(i => i.dataset.thumb)].filter(p => !(urlCache.get(p)?.until > now)))];
    if (missing.length) {
      const { data } = await sb.storage.from("chat").createSignedUrls(missing, 3600);
      (data || []).forEach((r, i) => { if (r.signedUrl) urlCache.set(missing[i], { url: r.signedUrl, until: now + 50 * 60000 }); });
    }
    links.forEach(a => { const u = urlCache.get(a.dataset.doc); if (u) a.href = u.url; });
    imgs.forEach(i => { const u = urlCache.get(i.dataset.thumb); if (u && i.src !== u.url) i.src = u.url; });
  }

  /* ---- Paiements (Stripe) : le conseiller demande, le client paie ---- */
  const euros = (cents) => (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  async function askPayment(chatId, kind, cents, label) {
    const { error } = await sb.rpc("payment_request", { p_chat: chatId, p_kind: kind, p_amount_cents: cents, p_label: label || "" });
    fail(error, error?.message?.includes("Montant") ? "Montant entre 1 € et 10 000 €" : "La demande de paiement n'a pas pu être envoyée");
  }
  async function payNow(paymentId) {
    if (Store.me()?.test) { // client de test : la base note le paiement, aucun argent ne bouge
      const { error } = await sb.rpc("test_payer", { p_id: paymentId });
      if (error) throw new Error("La simulation du paiement n'a pas abouti");
      toast("Paiement simulé : aucun argent n'a bougé"); return true;
    }
    const { data, error } = await sb.functions.invoke("paiement", { body: { payment_id: paymentId, accepte: true } });
    if (error || (!data?.url && !data?.paye)) {
      let msg = "Le paiement n'a pas pu démarrer, réessayez";
      try { const j = await error?.context?.json(); if (j?.erreur) msg = j.erreur; } catch {}
      throw new Error(data?.erreur || msg);
    }
    if (data?.paye) { toast("Cette demande est déjà payée"); return; }
    location.href = data.url; // page de paiement sécurisée Stripe
  }
  /* Conditions de remboursement : montrées avant de payer et avant de demander un remboursement */
  const CONDITIONS = `<ul class="pay-cond-list">
      <li>Ce paiement couvre uniquement la démarche indiquée ci-dessus. Toute demande supplémentaire fera l'objet d'un devis séparé, annoncé avant de commencer, que vous pourrez accepter ou refuser.</li>
      <li>Tant que votre conseiller n'a pas commencé le travail, vous pouvez demander un remboursement total.</li>
      <li>Dès que le travail a commencé, aucun remboursement n'est possible.</li>
      <li>Le remboursement est fait sur la carte utilisée pour payer, sous 5 à 10 jours ouvrés après l'acceptation de votre demande.</li></ul>`;
  const date = (iso) => new Date(iso).toLocaleDateString(LOC(), { day: "numeric", month: "long" });
  function payCard(m, staffView, c) {
    const staff = staffView && !c.readOnly; // lecture seule : on voit tout, sans les boutons
    const p = c.payments?.[m.payment_id];
    if (!p) return `<div class="msg-bubble" translate="no">${esc(m.body)}</div>`;
    const kind = p.kind === "acompte" ? "Acompte" : "Paiement";
    const paid = p.status === "payé", rs = p.refund_status;
    const lines = [];
    if (p.status === "annulé") lines.push(`<span class="pay-state muted">${ico("circle-x")} Demande annulée</span>`);
    else if (!paid) lines.push(`<span class="pay-state warn">${ico("clock")} En attente de paiement</span>`);
    else if (rs === "remboursé") lines.push(`<span class="pay-state muted">${ico("undo-2")} Remboursé le ${esc(date(p.refunded_at))}${p.refunded_cents && p.refunded_cents !== p.amount_cents ? " (" + euros(p.refunded_cents) + ")" : ""}</span>`);
    else lines.push(`<span class="pay-state ok">${ico("circle-check")} Payé le ${esc(date(p.paid_at))}</span>`);
    if (paid && p.work_started_at && rs !== "remboursé") lines.push(`<span class="small pay-note">${ico("play")} Travail commencé le ${esc(date(p.work_started_at))}</span>`);
    if (paid && rs === "demandé") lines.push(`<span class="small pay-note warn">${ico("hourglass")} Remboursement demandé le ${esc(date(p.refund_requested_at))}${staffView ? "" : " : votre conseiller l'examine"}</span>`);
    if (paid && rs === "refusé") lines.push(`<span class="small pay-note">${ico("circle-x")} Demande de remboursement refusée</span>`);
    if (staffView && p.conditions_accepted_at) lines.push(`<span class="small muted">Conditions acceptées le ${esc(date(p.conditions_accepted_at))} à ${esc(hour(p.conditions_accepted_at))}</span>`);

    const acts = [];
    if (p.status === "en attente") {
      if (staff) acts.push(`<button type="button" class="btn btn-ghost btn-sm danger" data-paycancel="${esc(p.id)}">${ico("x")} Annuler la demande</button>`);
      else acts.push(`<details class="pay-cond"><summary>Conditions de remboursement</summary>${CONDITIONS}</details>
        <label class="pay-accept"><input type="checkbox" data-payok="${esc(p.id)}"> <span>J'ai lu les conditions de remboursement. Je demande que mon conseiller commence le travail, et j'accepte qu'<strong>une fois le travail commencé, aucun remboursement ne soit possible</strong>.</span></label>
        <button type="button" class="btn btn-primary" data-paynow="${esc(p.id)}" disabled>${ico("credit-card")} ${Store.me()?.test ? "Payer (simulation)" : "Payer"} ${euros(p.amount_cents)}</button>
        <span class="small muted pay-safe">${ico("lock")} Paiement par carte bancaire, sécurisé par Stripe.</span>`);
    }
    if (paid && p.receipt_url) acts.push(`<a class="btn btn-ghost btn-sm" href="${esc(p.receipt_url)}" target="_blank" rel="noopener">${ico("receipt")} ${staffView ? "Voir le reçu" : "Voir mon reçu"}</a>`);
    if (paid && p.receipt_url && staff) acts.push(`<button type="button" class="btn btn-ghost btn-sm" data-receiptsend="${esc(p.id)}">${ico("send")} Envoyer le reçu au client</button>`);
    if (paid && rs !== "remboursé") {
      const stripeUrl = p.payment_intent ? `https://dashboard.stripe.com/${p.stripe_live ? "" : "test/"}payments/${encodeURIComponent(p.payment_intent)}` : "";
      if (staff) {
        if (rs === "demandé") {
          if (stripeUrl) acts.push(`<a class="btn btn-primary btn-sm" href="${stripeUrl}" target="_blank" rel="noopener" data-refundgo="${esc(p.id)}">${ico("undo-2")} Rembourser dans Stripe</a>`);
          acts.push(`<button type="button" class="btn btn-ghost btn-sm danger" data-refundno="${esc(p.id)}">${ico("x")} Refuser la demande</button>`);
        } else {
          if (!p.work_started_at) acts.push(`<button type="button" class="btn btn-primary btn-sm" data-workstart="${esc(p.id)}">${ico("play")} Commencer le travail</button>`);
          if (stripeUrl) acts.push(`<a class="btn btn-ghost btn-sm" href="${stripeUrl}" target="_blank" rel="noopener" data-refundgo="${esc(p.id)}" title="Pour un remboursement exceptionnel">${ico("external-link")} Ouvrir dans Stripe</a>`);
        }
      } else if (!staffView && !p.work_started_at && !rs) {
        acts.push(`<button type="button" class="btn btn-ghost btn-sm" data-refundask="${esc(p.id)}">${ico("undo-2")} Demander un remboursement</button>`);
      }
    }
    return `<div class="pay-card ${paid && rs !== "remboursé" ? "paid" : ""}">
      <span class="pay-kind small">${ico("wallet")} ${kind}</span>
      <strong class="pay-amount">${euros(p.amount_cents)}</strong>
      <span class="small pay-label">${esc(p.label)}</span>
      ${lines.join("")}${acts.length ? `<div class="pay-acts">${acts.join("")}</div>` : ""}</div>`;
  }
  // Retour de la page Stripe : on fait vérifier les demandes en attente (une fois par page)
  const checked = new Set();
  async function checkPaid(c, reload) {
    const todo = Object.values(c.payments || {}).filter(p => p.status === "en attente" && p.stripe_session && !checked.has(p.id));
    for (const p of todo) {
      checked.add(p.id);
      try { const { data } = await sb.functions.invoke("paiement", { body: { payment_id: p.id, verifier: true } }); if (data?.paye) { toast("Paiement reçu, merci !"); reload(false); } } catch {}
    }
  }
  // Demander un remboursement : on montre d'abord les conditions
  function askRefund(p, done) {
    const d = document.createElement("dialog");
    d.className = "pay-dialog";
    d.innerHTML = `<h3>Demander un remboursement</h3>
      <p>Paiement de <strong>${euros(p.amount_cents)}</strong> — ${esc(p.label)}</p>
      <h4>Conditions de remboursement</h4>${CONDITIONS}
      <p class="small muted">Si votre demande est acceptée, vous serez remboursé <strong>sous 5 à 10 jours ouvrés</strong> sur votre carte.</p>
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button type="button" class="btn btn-primary" data-ok>${ico("undo-2")} Envoyer ma demande</button></div>`;
    document.body.appendChild(d); if (window.lucide) lucide.createIcons();
    const close = () => { d.close(); d.remove(); };
    d.querySelector("[data-x]").onclick = close;
    d.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    d.querySelector("[data-ok]").onclick = async (e) => {
      e.currentTarget.disabled = true;
      const { error } = await sb.rpc("payment_refund_request", { p_id: p.id });
      close();
      if (error) toast(/commencé/.test(error.message) ? "Le travail a commencé : le remboursement n'est plus possible" : "Demande impossible pour le moment");
      else { toast("Demande de remboursement envoyée"); done(); }
    };
    d.showModal();
  }
  function wirePay(root, c, reload) {
    if (!Store.isStaff()) checkPaid(c, reload); // seulement chez le client
    root.querySelectorAll("[data-payok]").forEach(cb => cb.onchange = () => {
      const b = root.querySelector(`[data-paynow="${cb.dataset.payok}"]`); if (b) b.disabled = !cb.checked;
    });
    root.querySelectorAll("[data-refundask]").forEach(b => b.onclick = () => { const p = c.payments[b.dataset.refundask]; if (p) askRefund(p, () => reload(true)); });
    const rpc = (sel, fn, ask, ok) => root.querySelectorAll(sel).forEach(b => b.onclick = async () => {
      if (ask && !confirm(ask)) return;
      b.disabled = true;
      const { error } = await sb.rpc(fn, { p_id: b.getAttribute(sel.slice(1, -1)) });
      if (error) { toast(error.message.length < 90 ? error.message : "Action impossible pour le moment"); b.disabled = false; } else { toast(ok); reload(true); }
    });
    rpc("[data-workstart]", "payment_start_work", "Commencer le travail ? Le client ne pourra plus demander de remboursement.", "Travail commencé : le client est prévenu");
    rpc("[data-receiptsend]", "payment_send_receipt", "", "Reçu envoyé au client");
    rpc("[data-refundno]", "payment_refund_refuse", "Refuser la demande de remboursement ? Le client sera prévenu.", "Demande refusée");
    // En ouvrant Stripe, on demande au serveur de surveiller le remboursement
    root.querySelectorAll("[data-refundgo]").forEach(a => a.addEventListener("click", () => { sb.rpc("payment_refund_watch", { p_id: a.dataset.refundgo }).then(() => {}, () => {}); }));
    root.querySelectorAll("[data-paynow]").forEach(b => b.onclick = async () => {
      b.disabled = true; const t = b.innerHTML; b.innerHTML = `${ico("loader")} Ouverture du paiement…`;
      try { if (await payNow(b.dataset.paynow)) reload(false); } catch (e) { toast(e.message); b.disabled = false; b.innerHTML = t; }
    });
    root.querySelectorAll("[data-paycancel]").forEach(b => b.onclick = async () => {
      if (!confirm("Annuler cette demande de paiement ? Le client ne pourra plus la payer.")) return;
      b.disabled = true;
      const { error } = await sb.rpc("payment_cancel", { p_id: b.dataset.paycancel });
      if (error) { toast("Annulation impossible pour le moment"); b.disabled = false; } else { toast("Demande annulée"); reload(false); }
    });
  }

  // Les changements de dossier passent par la base, qui vérifie les droits (responsable ou gérant)
  const rpcErr = (error) => { if (error) { console.error(error); throw new Error(error.message || "Changement non enregistré"); } };
  async function setStatus(id, status) { const { error } = await sb.rpc("chat_set_status", { p_chat: id, p_status: status }); rpcErr(error); }
  async function owner(fn, args) { const { error } = await sb.rpc(fn, args); rpcErr(error); }

  // Annuaire de l'équipe (prénoms), gardé pour la page
  let teamP = null;
  function team() {
    if (!teamP) teamP = sb.rpc("staff_directory").then(({ data, error }) => { if (error) { teamP = null; return []; } return data || []; });
    return teamP;
  }

  /* Collègues à qui écrire ou confier un dossier. L'administrateur voit aussi les comptes de test :
     ils ne sont proposés que pour le client de test, jamais au milieu de la vraie équipe. */
  async function collegues(essai = false) {
    const tous = (await team()).filter(t => t.active);
    if (!Store.isAdmin() && !aLaPlace()) return tous;
    return tous.filter(t => { const u = Store.s.users.find(x => x.id === t.id); return u && !!u.test === !!essai; });
  }
  const nomComplet = (t) => [t.first_name, t.last_name].filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1)).join(" ") || "Collègue";
  const statut = (t) => t.role === "gerant" ? (t.gender === "f" ? "Gérante" : "Gérant") : t.gender === "f" ? "Conseillère" : "Conseiller";

  /* ---- Direct : un seul abonnement, la page affichée décide quoi en faire ---- */
  let channel = null, onLive = null;
  function live(fn) {
    onLive = fn;
    if (!channel) {
      const ping = (p) => onLive && onLive(p);
      channel = sb.channel("chat-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "chats" }, ping)
        .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, ping)
        .on("postgres_changes", { event: "*", schema: "public", table: "payments" }, ping);
      // Suivi des traductions : le client, lui, est prévenu par les messages de la conversation
      if (Store.isStaff()) channel.on("postgres_changes", { event: "*", schema: "public", table: "traductions" }, ping);
      channel.subscribe();
    }
  }
  // En revenant sur l'onglet (téléphone en veille), on recharge
  document.addEventListener("visibilitychange", () => { if (!document.hidden && onLive) onLive({ resume: true }); });

  /* ---- Fil de messages (client et équipe) ---- */
  /* Étape terminée : une seule ligne dans le fil, la carte entière s'ouvre en la touchant */
  const deplies = new Set(); // lignes ouvertes : gardées quand l'écran se redessine
  const plie = (m, r, carte) => !r ? carte : `<details class="etape-faite${r.non ? " non" : ""}" data-etape="${esc(m.id)}" ${deplies.has(m.id) ? "open" : ""}><summary>${ico(r.non ? "circle-x" : "circle-check")} <span><strong>${esc(r.t)}</strong>${r.d ? ` <span class="etape-plus">${esc(r.d)}</span>` : ""}</span><span class="etape-voir">Voir</span></summary>${carte}</details>`;
  // Paiement : rangé seulement quand plus personne n'a rien à y faire
  function payResume(p, staff) {
    if (!p) return null;
    const d = euros(p.amount_cents);
    if (p.status === "annulé") return { t: "Demande de paiement annulée", d, non: true };
    if (p.status !== "payé" || p.refund_status === "demandé" || (staff && !p.work_started_at && !p.refund_status)) return null;
    return p.refund_status === "remboursé" ? { t: "Paiement remboursé", d } : { t: "Paiement reçu", d };
  }
  /* Un document : aperçu + boutons (ouvrir/imprimer, enregistrer, supprimer ou refuser) */
  function docCard(m, staff, c) {
    const att = m.attachment;
    if (m.doc_state) {
      const refused = m.doc_state === "refusé";
      return `<div class="msg-doc-gone ${refused ? "refused" : ""}">${ico(refused ? "file-x" : "trash-2")}<span><strong>${refused ? "Document refusé par le conseiller" : "Document supprimé"}</strong>
        ${refused && m.doc_note ? `<br>Motif : ${esc(m.doc_note)}` : ""}${refused && !staff ? "<br>Merci d\x27en envoyer un nouveau." : ""}</span></div>`;
    }
    const pdf = att.mime === "application/pdf", img = /^image\//.test(att.mime || "image/"), thumb = att.thumb || (img ? att.path : "");
    const mineDoc = m.author === Store.s.user;
    // Ce qui s'est passé avec ce document, écrit en toutes lettres
    const chezTrad = staff && (c.traductions || []).some(t => !["consentement", "annulée", "refusée"].includes(t.statut) && (t.documents || []).some(d => d.path && d.path === att.path));
    const etat = `<span class="doc-etat">${ico("circle-check")} <span>${staff ? (m.from_staff ? "Envoyé au client" : "Reçu du client") : (m.from_staff ? "Reçu de votre conseiller" : "Envoyé à votre conseiller")}</span></span>${chezTrad ? `<span class="doc-etat">${ico("circle-check")} <span>Envoyé au traducteur</span></span>` : ""}`;
    const acts = [
      `<a class="btn btn-ghost btn-sm" data-doc="${esc(att.path)}" target="_blank" rel="noopener">${ico(staff ? "printer" : "eye")} ${staff ? "Ouvrir · imprimer" : "Ouvrir"}</a>`,
      `<button type="button" class="btn btn-ghost btn-sm" data-save="${esc(m.id)}">${ico("download")} Enregistrer</button>`,
      staff && originalDe(m) ? `<a class="btn btn-ghost btn-sm" data-doc="${esc(originalDe(m))}" target="_blank" rel="noopener">${ico("image")} Photo d'origine</a>` : "",
      staff && !c.readOnly && typeof Scan !== "undefined" && (img || (pdf && att.thumb && !att.pages)) ? `<button type="button" class="btn btn-ghost btn-sm" data-recadrer="${esc(m.id)}">${ico("crop")} Recadrer</button>` : "",
      staff && !c.readOnly && c.status === "ouvert" && !chezTrad && typeof Traduction !== "undefined" ? `<button type="button" class="btn btn-ghost btn-sm" data-traduire="${esc(m.id)}">${ico("languages")} Faire traduire</button>` : "",
      staff && !c.readOnly && !m.from_staff ? `<button type="button" class="btn btn-ghost btn-sm danger" data-refuse="${esc(m.id)}">${ico("file-x")} Refuser</button>` : "",
      mineDoc && c.status === "ouvert" ? `<button type="button" class="btn btn-ghost btn-sm danger" data-del="${esc(m.id)}">${ico("trash-2")} Supprimer</button>` : "",
      staff && Store.isGerant() && !mineDoc ? `<button type="button" class="btn btn-ghost btn-sm danger" data-del-gerant="${esc(m.id)}">${ico("trash-2")} Effacer (gérant)</button>` : "",
      staff && Store.isGerant() ? `<label class="sel-check"><input type="checkbox" data-sel-doc="${esc(m.id)}"> Cocher</label>` : "",
    ];
    // Document déjà envoyé au client : seulement l'aperçu, le reste est rangé
    const [vues, reste] = staff && m.from_staff ? [acts.slice(0, 2), acts.slice(2).join("")] : [acts, ""];
    return `<div class="msg-file">
      <a class="msg-doc" data-doc="${esc(att.path)}" target="_blank" rel="noopener" aria-label="Ouvrir le document">${thumb ? `<img data-thumb="${esc(thumb)}" alt="Aperçu du document" loading="lazy">` : `<span class="msg-pdf">${ico("file-text")} ${pdf ? "PDF" : "Word"}</span>`}</a>
      <span class="msg-file-name">${ico(img ? "image" : "file-text")} ${esc(att.name || "Document")}</span>
      ${etat}<div class="msg-file-acts">${vues.join("")}</div>${reste ? `<details class="doc-autres" data-etape="doc-${esc(m.id)}" ${deplies.has("doc-" + m.id) ? "open" : ""}><summary>Autres actions</summary><div class="msg-file-acts">${reste}</div></details>` : ""}</div>`;
  }
  const enregistrer = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  // Que faire de la version recadrée ? "garder" (cet appareil) | "envoyer" (dossier, le client la voit) | null
  function choixRecadre(r, ouvert) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(r.thumb), d = document.createElement("dialog");
      d.className = "pay-dialog file-dialog";
      d.innerHTML = `<h3>Photo recadrée</h3>
        <div class="file-preview"><img src="${url}" alt="Aperçu de la photo recadrée"></div>
        <p class="small muted">La photo d'origine reste dans la conversation, elle n'est jamais modifiée.</p>
        <div class="stack recadre-choix">
          <button type="button" class="btn btn-primary" data-v="garder">${ico("download")} Enregistrer sur cet appareil</button>
          ${ouvert ? `<button type="button" class="btn btn-ghost" data-v="envoyer">${ico("send")} Ajouter à la conversation (le client la verra)</button>` : ""}
          <button type="button" class="btn btn-ghost" data-v="">Annuler</button></div>`;
      document.body.appendChild(d); if (window.lucide) lucide.createIcons();
      const done = (v) => { d.close(); d.remove(); URL.revokeObjectURL(url); resolve(v || null); };
      d.querySelectorAll("[data-v]").forEach(b => b.onclick = () => done(b.dataset.v));
      d.addEventListener("cancel", (e) => { e.preventDefault(); done(null); });
      d.showModal();
    });
  }
  // L'équipe recadre une photo reçue : une nouvelle version PDF, l'original n'est jamais touché
  async function recadrer(m, c) {
    const a = m.attachment, orig = originalDe(m);
    // On repart toujours de la photo entière du client quand on l'a ; sinon du document reçu
    let blob = null, entiere = false;
    if (orig) { ({ data: blob } = await sb.storage.from("chat").download(orig)); entiere = !!blob; }
    if (!blob) { const { data, error } = await sb.storage.from("chat").download(a.path); if (error || !data) throw new Error("Photo introuvable, réessayez"); blob = data; }
    const photo = entiere ? blob : a.mime === "application/pdf" ? await Scan.photoDuScan(blob) : blob;
    if (!photo) throw new Error("Ce PDF n'est pas une photo : il ne peut pas être recadré");
    let r;
    try { r = await Scan.open(new File([photo], "photo.jpg", { type: photo.type || "image/jpeg" }), { label: "Continuer", icon: "check", mode: photo === blob ? "couleur" : "original" }); }
    catch { throw new Error("Cette photo ne s'ouvre pas ici. L'original reste accessible en touchant l'aperçu."); }
    if (!r) return false;
    const nom = (a.name || "Document").replace(/\.[^.]*$/, "").replace(/ - recadré$/, "") + " - recadré.pdf";
    const v = await choixRecadre(r, c.status === "ouvert");
    if (v === "garder") { enregistrer(r.pdf, nom); toast("Photo recadrée enregistrée dans vos téléchargements"); }
    if (v !== "envoyer") return false;
    if (r.pdf.size > 10 * 1024 * 1024) throw new Error("Document trop lourd (10 Mo maximum)");
    await sendDoc(c.id, r.pdf, nom, r.thumb); toast("Photo recadrée envoyée au client");
    return true;
  }
  /* Boutons des documents : un seul branchement pour le client et l'équipe */
  function wireDocs(root, c, reload) {
    root.querySelectorAll("[data-etape]").forEach(d => d.addEventListener("toggle", (e) => { if (e.target === d) d.open ? deplies.add(d.dataset.etape) : deplies.delete(d.dataset.etape); }));
    if (typeof Appel !== "undefined") Appel.wire(root, c, reload);
    wirePay(root, c, reload);
    if (typeof Devis !== "undefined") {
      Devis.brancher(root, c, reload);
      const db = root.querySelector("[data-devis]"); if (db) db.onclick = () => Devis.ouvrir(c, reload, demDuChat(c));
    }
    if (typeof Traduction !== "undefined") { Traduction.brancher(root, c, reload); Souhait.brancher(root, c, reload); }
    const find = (id) => c.messages.find(x => x.id === id);
    root.querySelectorAll("[data-save]").forEach(b => b.onclick = async () => {
      const m = find(b.dataset.save); if (!m) return;
      b.disabled = true;
      try {
        const url = await urlFor(m.attachment.path); if (!url) throw new Error();
        const blob = await (await fetch(url)).blob(), a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = m.attachment.name || "document.pdf";
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast("Téléchargement réussi : le document est dans vos téléchargements");
      } catch { toast("Enregistrement impossible, réessayez"); }
      b.disabled = false;
    });
    root.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
      const m = find(b.dataset.del); if (!m || !confirm("Supprimer ce document ? Le conseiller ne le verra plus.")) return;
      b.disabled = true;
      try { await removeDoc(m, "supprimé"); toast("Document supprimé"); } catch (e) { toast(e.message); }
      reload(false);
    });
    // Gérant seulement : effacer définitivement n'importe quel document d'une conversation
    root.querySelectorAll("[data-del-gerant]").forEach(b => b.onclick = async () => {
      const m = find(b.dataset.delGerant); if (!m) return;
      if (!confirm(`ATTENTION : effacement DÉFINITIF de « ${m.attachment?.name || "ce document"} ».\n\nLe client et les conseillers ne le verront plus, sans retour possible. Continuer ?`)) return;
      b.disabled = true;
      try { await removeDoc(m, "supprimé"); toast("Document effacé définitivement"); }
      catch (e) { toast("Effacement refusé : droits de suppression à vérifier dans Supabase"); }
      reload(false);
    });
    // Gérant seulement : cocher des documents de la conversation, tout cocher, effacer la sélection en une fois
    const gerantDocs = c.messages.filter(m => m.attachment && !m.doc_state);
    if (Store.isGerant() && root.querySelector("[data-sel-doc]") && !root.querySelector("[data-sel-doc-bar]")) {
      const bar = document.createElement("div");
      bar.className = "sel-bar"; bar.dataset.selDocBar = "1";
      bar.innerHTML = `<label class="sel-check"><input type="checkbox" data-sel-doc-all> Tout cocher (documents)</label>
        <span class="small" data-sel-doc-count>Rien de coché</span>
        <button type="button" class="btn btn-ghost btn-sm danger" data-sel-doc-del disabled>${ico("trash-2")} Effacer la sélection</button>
        <span class="small muted" data-sel-doc-progress role="status"></span>`;
      root.prepend(bar);
      const boxes = () => [...root.querySelectorAll("[data-sel-doc]")];
      const paint = () => {
        const n = boxes().filter(cb => cb.checked).length;
        bar.querySelector("[data-sel-doc-count]").textContent = n ? `${n} document${n > 1 ? "s" : ""} coché${n > 1 ? "s" : ""}` : "Rien de coché";
        bar.querySelector("[data-sel-doc-del]").disabled = !n;
        const all = bar.querySelector("[data-sel-doc-all]");
        all.checked = boxes().length > 0 && boxes().every(cb => cb.checked);
        all.indeterminate = !all.checked && n > 0;
      };
      boxes().forEach(cb => cb.onchange = paint);
      bar.querySelector("[data-sel-doc-all]").onchange = (e) => { boxes().forEach(cb => cb.checked = e.target.checked); paint(); };
      bar.querySelector("[data-sel-doc-del]").onclick = async (e) => {
        const ids = boxes().filter(cb => cb.checked).map(cb => cb.dataset.selDoc);
        if (!ids.length) return;
        if (!confirm(`ATTENTION : effacement DÉFINITIF des ${ids.length} document(s) coché(s) ?\n\nLe client et les conseillers ne les verront plus, sans retour possible.`)) return;
        if (prompt("Pour confirmer cet effacement définitif, écrivez EFFACER :") !== "EFFACER") { toast("Effacement annulé"); return; }
        const btn = e.currentTarget; btn.disabled = true;
        const prog = bar.querySelector("[data-sel-doc-progress]");
        try {
          let done = 0;
          for (let i = 0; i < ids.length; i += 100) {
            const lot = ids.slice(i, i + 100);
            const { data: upd, error } = await sb.from("chat_messages").update({ doc_state: "supprimé", doc_note: null }).in("id", lot).select("id");
            if (error) throw new Error("Base : " + error.message);
            if ((upd || []).length < lot.length) throw new Error(`Base : effacement refusé pour ${lot.length - (upd || []).length} document(s) (droits RLS, rôle gérant à vérifier dans Supabase). ${done} déjà effacé(s).`);
            const paths = lot.flatMap(id => { const a = find(id)?.attachment || {}; return [a.path, a.thumb, originalDe(find(id))].filter(Boolean); });
            if (paths.length) {
              const { data: removed, error: e2 } = await sb.storage.from("chat").remove(paths);
              if (e2) throw new Error("Stockage : " + e2.message);
              if ((removed || []).length < paths.length) throw new Error(`Stockage : ${paths.length - (removed || []).length} fichier(s) refusé(s) par les droits de suppression Supabase. Les documents sont déjà masqués dans la conversation.`);
            }
            done += lot.length;
            if (prog) prog.textContent = `Effacement ${done} sur ${ids.length}…`;
          }
          toast(`${done} document${done > 1 ? "s" : ""} effacé${done > 1 ? "s" : ""} définitivement`);
        } catch (err) { console.error(err); toast(err.message || "Effacement refusé ou incomplet"); }
        reload(false);
      };
      paint();
    }
    root.querySelectorAll("[data-recadrer]").forEach(b => b.onclick = async () => {
      const m = find(b.dataset.recadrer); if (!m) return;
      b.disabled = true;
      try { if (await recadrer(m, c)) return reload(true); } catch (e) { toast(e.message); }
      b.disabled = false;
    });
    root.querySelectorAll("[data-refuse]").forEach(b => b.onclick = async () => {
      const m = find(b.dataset.refuse); if (!m) return;
      const note = prompt("Pourquoi refusez-vous ce document ? Le client verra ce motif.", "Photo floue ou illisible");
      if (note === null) return;
      b.disabled = true;
      try { await removeDoc(m, "refusé", note.trim().slice(0, 300)); toast("Document refusé : le client est prévenu"); } catch (e) { toast(e.message); }
      reload(false);
    });
  }

  /* ---- Traduction DeepL (fonction serveur « traduire », réservée à l'équipe) ---- */
  const LANGUE = (code) => { try { return new Intl.DisplayNames(["fr"], { type: "language" }).of(String(code).split("-")[0].toLowerCase()) || code; } catch { return code; } };
  const lettres = (t) => /\p{L}/u.test(t || "");
  const tradDemandee = new Set(); let tradOff = false;
  // Traduit en français (une fois pour toutes) les messages du client pas encore vérifiés
  async function traduireFil(c, redraw) {
    if (tradOff || !c?.messages) return;
    const ids = c.messages.filter(m => !m.from_staff && !m.lang && lettres(m.body) && !tradDemandee.has(m.id)).map(m => m.id).slice(0, 50);
    const q = !c.question_lang && lettres(c.question) && !tradDemandee.has("q" + c.id);
    if (!ids.length && !q) return;
    ids.forEach(i => tradDemandee.add(i)); if (q) tradDemandee.add("q" + c.id);
    const { data, error } = await sb.functions.invoke("traduire", { body: { ids, chat: q ? c.id : null } });
    if (error) { if (error.context?.status === 503) tradOff = true; return; } // pas encore configurée : on n'insiste pas
    let change = false;
    (data?.faits || []).forEach(t => {
      if (t.q) { c.question_lang = t.lang; c.question_fr = t.body_fr; }
      else { const m = c.messages.find(x => x.id === t.id); if (m) { m.lang = t.lang; m.body_fr = t.body_fr; } }
      if (t.lang !== "FR") change = true;
    });
    if (change) redraw();
  }

  /* Envoi en cours ou raté, par conversation : gardé ici pour rester affiché même si la page se redessine */
  const suivi = new Map();
  const ligneSuivi = (id) => {
    const v = suivi.get(id); if (!v) return "";
    return v.rate ? `<li class="msg mine msg-rate" data-suivi role="alert">${ico("triangle-alert")} <span>${esc(v.rate)}</span></li>`
      : `<li class="msg mine msg-envoi" data-suivi role="status"><div class="msg-bubble" dir="auto">${v.doc ? `${ico("file-text")} <span>${esc(v.doc)}</span>` : `<span translate="no">${esc(v.texte).replace(/\n/g, "<br>")}</span>`}</div><span class="msg-meta">Envoi en cours…</span></li>`;
  };
  function suivre(root, id, v) {
    if (v) suivi.set(id, v); else suivi.delete(id);
    root.querySelectorAll("[data-suivi]").forEach(n => n.remove());
    const fil = root.querySelector(".chat-thread"); if (!fil || !v) return;
    fil.querySelector(".chat-attente")?.remove();
    fil.insertAdjacentHTML("beforeend", ligneSuivi(id));
    if (window.lucide) lucide.createIcons();
    fil.lastElementChild.scrollIntoView({ block: "nearest" });
  }
  const enCours = (id) => { const v = suivi.get(id); return !!v && !v.rate; };
  const horsLigne = (e) => !navigator.onLine || /fetch|network|load failed/i.test(e?.message || "");

  function thread(c, staff, clientName) {
    const me = Store.s.user;
    const first = { id: "q", from_staff: false, author: c.client, body: c.question, lang: c.question_lang, body_fr: c.question_fr, created_at: c.created_at };
    let lastDay = "";
    const callVu = new Set();
    const bubbles = [first, ...c.messages].map(m => {
      const mine = staff ? m.from_staff : !m.from_staff;
      const d = day(m.created_at), sep = d !== lastDay ? `<li class="chat-day">${esc(d)}</li>` : "";
      lastDay = d;
      const who = m.from_staff ? (staff && m.author === me ? "Vous" : (staff && c.names?.[m.author]) ? esc(c.names[m.author]) : "Conseiller") : (staff ? esc(clientName || "Client") : "Vous");
      const meta = `<span class="msg-meta">${who} · ${hour(m.created_at)}${mine && !m.attachment ? Retour.etat(staff) : ""}</span>`;
      const doc = m.attachment ? docCard(m, staff, c) : "";
      if (m.cv_form_id && c.cvForms?.[m.cv_form_id] && typeof CvForm !== "undefined") return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${CvForm.card(c.cvForms[m.cv_form_id], staff)}${meta}</li>`;
      if (m.call_offer_id && c.callOffers?.[m.call_offer_id] && typeof Appel !== "undefined") {
        if (!callVu.has(m.call_offer_id)) { callVu.add(m.call_offer_id); return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${Appel.card(c.callOffers[m.call_offer_id], staff)}${meta}</li>`; }
        const n = Appel.note(m, staff);
        if (n) return `${sep}<li class="msg ${mine ? "mine" : "theirs"}"><div class="msg-bubble">${ico("phone")} ${esc(n)}</div>${meta}</li>`;
      }
      const so = m.souhait_id && c.souhaits?.find(x => x.id === m.souhait_id);
      if (so) return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${plie(m, Souhait.resume(so, staff), Souhait.carte(so, staff, c))}${meta}</li>`;
      if (m.devis_id && typeof Devis !== "undefined") return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${plie(m, Devis.resume(m, c), Devis.carte(m, staff, c))}${meta}</li>`;
      if (m.traduction_id && typeof Traduction !== "undefined") return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${plie(m, Traduction.resumeFil(m, c), Traduction.carte(m, staff, c))}${meta}</li>`;
      if (m.payment_id) return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${plie(m, payResume(c.payments?.[m.payment_id], staff), payCard(m, staff, c))}${meta}</li>`;
      const rp = m.receipt_payment && c.payments?.[m.receipt_payment];
      const rec = rp?.receipt_url ? `<a class="btn btn-ghost btn-sm msg-receipt" href="${esc(rp.receipt_url)}" target="_blank" rel="noopener">${ico("receipt")} Ouvrir le reçu</a>` : "";
      const tr = staff && m.body_fr && m.lang && m.lang !== "FR";
      const txt = tr ? m.body_fr : m.body, nom = tr ? esc(LANGUE(m.lang)) : "";
      const trNote = tr ? `<details class="msg-tr"><summary>${ico("languages")} ${m.from_staff ? `Envoyé en ${nom} · voir ce que lit le client` : `Écrit en ${nom} · voir l'original`}</summary><p dir="auto" translate="no">${esc(m.body).replace(/\n/g, "<br>")}</p></details>` : "";
      return `${sep}<li class="msg ${mine ? "mine" : "theirs"}">${doc}${m.body ? `<div class="msg-bubble" dir="auto"><span translate="no">${esc(txt).replace(/\n/g, "<br>")}</span>${rec}</div>${trNote}` : ""}
        ${meta}</li>`;
    }).join("");
    const closed = c.status === "fermé" ? `<li class="chat-closed">${ico("lock")} Dossier clôturé${c.closed_at ? " le " + esc(new Date(c.closed_at).toLocaleDateString(LOC(), { day: "numeric", month: "long", year: "numeric" })) : ""}</li>` : "";
    const der = c.messages[c.messages.length - 1];
    // Le client a écrit en dernier : on lui dit que c'est bien parti et qu'il n'a rien à refaire
    const attente = !staff && c.status === "ouvert" && !suivi.has(c.id) && !(der && der.from_staff)
      ? `<li class="chat-attente">${ico("hourglass")} <span>Bien envoyé. Votre conseiller vous répondra ici. Cela peut prendre un peu de temps : inutile de renvoyer.</span></li>` : "";
    return `<ol class="chat-thread" aria-label="Messages">${bubbles}${ligneSuivi(c.id)}${attente}${closed}</ol>`;
  }

  /* Démarche liée à la conversation (le sujet = titre de la démarche) */
  const demDuChat = (c) => (typeof DEMARCHES !== "undefined" && typeof piecesOf === "function")
    ? DEMARCHES.find(d => d.title === c.topic || sujetDe(d) === c.topic) || null : null;
  const texteDem = (d) => {
    const p = piecesOf(d);
    const docs = p.docs.length ? p.docs.map(x => "- " + x).join("\n") : "- [document]";
    return `Bonjour {prenom},\n\nPour votre démarche « ${d.title} », j'ai besoin des documents suivants :\n${docs}\n\n`
      + (p.source ? `La liste officielle est ici : ${p.source.url}\n\n` : "")
      + `Vous pouvez simplement les prendre en photo avec le bouton appareil photo, ici dans la conversation.`;
  };

  function composer(c, staff) {
    const lc = staff ? c.clientLang : null;
    const trBar = lc && c.status === "ouvert" ? `<p class="chat-tr-bar">${ico("languages")}<span>Ce client lit en <strong>${esc(LANGUE(lc))}</strong> : écrivez en français, vos messages sont traduits automatiquement.</span></p>` : "";
    const dvBloc = staff && typeof Devis !== "undefined" ? Devis.bloc(c) + (typeof Traduction !== "undefined" ? Traduction.bloc(c) + Souhait.bloc(c) : "") : "";
    if (c.status === "ouvert") return `${trBar}${dvBloc}<form class="chat-compose" data-compose>
        <label class="sr-only" for="chatInput">Votre message</label>
        ${staff ? `<button type="button" class="btn btn-ghost chat-photo" data-photo aria-label="Envoyer un fichier au client (PDF ou photo)" title="Envoyer un fichier au client">${ico("paperclip")}</button>
        <input type="file" accept="image/*,application/pdf" data-file hidden>
        ${typeof MODELES !== "undefined" ? `<button type="button" class="btn btn-ghost chat-photo" data-tpl aria-label="Messages tout prêts" aria-expanded="false" aria-controls="tplPanel" title="Messages tout prêts">${ico("message-square-text")}</button>
        <div class="tpl-panel" id="tplPanel" role="dialog" aria-label="Messages tout prêts" hidden>
          <div class="tpl-head"><strong>Messages tout prêts</strong><button type="button" class="btn btn-ghost btn-sm" data-tpl-x aria-label="Fermer">${ico("x")}</button></div>
          <p class="small muted">Touchez un message : il s'écrit dans la zone de texte. Complétez les passages entre [crochets], puis envoyez.</p>
          ${typeof CvForm !== "undefined" ? `<h4>${ico("file-user")} Formulaire à faire remplir</h4><ul><li><button type="button" class="tpl-item" data-cv-send>Envoyer le formulaire CV au client</button></li></ul>` : ""}
          ${demDuChat(c) ? `<h4>${ico("files")} Cette démarche</h4><ul><li><button type="button" class="tpl-item" data-tpl-dem>Pièces pour « ${esc(demDuChat(c).title)} »</button></li></ul>` : ""}
          ${MODELES.map((g, gi) => `<h4>${ico(g.icone)} ${esc(g.groupe)}</h4><ul>${g.messages.map((m, mi) => `<li><button type="button" class="tpl-item" data-tpl-i="${gi}.${mi}">${esc(m.titre)}</button></li>`).join("")}</ul>`).join("")}
        </div>` : ""}
        ${typeof Appel !== "undefined" ? Appel.panel() : ""}
        ${DEVIS_ACTIF && typeof Devis !== "undefined" ? `<button type="button" class="btn btn-ghost chat-photo" data-devis aria-label="Faire un devis" title="Faire un devis">${ico("file-text")}</button>` : ""}
        <button type="button" class="btn btn-ghost chat-photo" data-pay aria-label="Demander un paiement" aria-expanded="false" aria-controls="payPanel" title="Demander un paiement">${ico("credit-card")}</button>
        <div class="tpl-panel pay-panel" id="payPanel" role="dialog" aria-label="Demander un paiement" hidden>
          <div class="tpl-head"><strong>Demander un paiement</strong><button type="button" class="btn btn-ghost btn-sm" data-pay-x aria-label="Fermer">${ico("x")}</button></div>
          <div data-stripe-test></div>
          ${Object.values(c.payments || {}).some(p => p.status === "en attente") ? `<div class="notice">${ico("hourglass")}<p><strong>Une demande de paiement est déjà envoyée</strong> et attend le client. En envoyer une autre lui demandera de payer en plus.</p></div>` : ""}
          <p class="small muted">Le client verra un bouton « Payer » dans la conversation (carte bancaire, via Stripe). Vous serez prévenu dès qu'il a payé.</p>
          <fieldset class="pay-kinds"><legend class="sr-only">Type de paiement</legend>
            <label><input type="radio" name="payKind" value="acompte" checked> Acompte</label>
            <label><input type="radio" name="payKind" value="total"> Paiement complet</label></fieldset>
          <label class="field"><span>Montant en euros</span><input type="text" inputmode="decimal" data-pay-amount placeholder="Ex. 30 ou 49,90" autocomplete="off"></label>
          <label class="field"><span>Démarche couverte par ce paiement</span><input type="text" data-pay-label maxlength="120" placeholder="Ex. Demande de RSA (uniquement cette démarche)"></label>
          <p class="small muted">Précisez la démarche couverte : toute demande supplémentaire du client fera l'objet d'une nouvelle demande de paiement.</p>
          <button type="button" class="btn btn-primary" data-pay-send>${ico("send")} Envoyer la demande</button>
        </div>` : `<button type="button" class="btn btn-ghost chat-photo" data-photo aria-label="Prendre un papier en photo" title="Prendre en photo">${ico("camera")}</button>
        <input type="file" accept="image/*" capture="environment" data-file hidden>
        <button type="button" class="btn btn-ghost chat-photo" data-attach aria-label="Joindre un fichier du téléphone (PDF, photo, Word)" title="Joindre un fichier">${ico("paperclip")}</button>
        <input type="file" accept="${ACCEPT_FICHIER}" data-file-raw hidden>`}
        <textarea id="chatInput" rows="1" maxlength="4000" placeholder="Écrire un message…" required></textarea>
        <button class="btn btn-primary" aria-label="Envoyer">${ico("send")}</button></form>
        ${staff ? `<p class="chat-tip small muted">${ico("paperclip")} Envoyez au client un PDF ou la photo d'un courrier (une photo est redressée comme un scan).</p>` : `<p class="chat-tip small muted">${ico("camera")} Un papier ? Prenez-le en photo, même de travers : il sera redressé comme un scan. ${ico("paperclip")} Un fichier déjà sur votre téléphone (PDF, photo, Word) ? Joignez-le.</p>`}`;
    if (c.status === "demande") return staff ? "" : `<div class="notice">${ico("clock")}<p><strong>Votre demande est envoyée.</strong> Un conseiller va ouvrir la conversation ; vous pourrez alors échanger ici. Vous pouvez fermer cette page, votre demande est gardée.</p></div>`;
    return staff ? "" : `<div class="notice" data-clos>${ico("lock")}<p><strong>Votre dossier a été clôturé par votre conseiller.</strong> Vous n'avez plus accès à cette conversation pour écrire ; vous pouvez seulement la relire.<br>Pour une nouvelle démarche, envoyez une nouvelle demande : un conseiller l'étudiera et vous dira s'il peut la prendre en charge.</p></div>
      <a class="btn btn-ghost" href="#/chat/nouveau">${ico("plus")} Faire une nouvelle demande</a>`;
  }

  function wireCompose(root, c, reload) {
    if (typeof Appel !== "undefined") { const fc = root.querySelector("[data-compose]"); if (fc) Appel.wirePanel(fc, c, reload, confirmApercu); }
    const f = root.querySelector("[data-compose]");
    if (!f) return;
    const ta = f.querySelector("textarea");
    const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, f.querySelector("[data-tpl]") ? Math.max(160, innerHeight * .4) : 160) + "px"; };
    ta.oninput = grow;
    // Entrée envoie sur ordinateur ; Maj+Entrée fait un retour à la ligne
    ta.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer: fine)").matches) { e.preventDefault(); f.requestSubmit(); } };
    // Demander un paiement (conseiller)
    const pb = f.querySelector("[data-pay]"), pp = f.querySelector(".pay-panel");
    if (pb && pp) {
      if (typeof Devis !== "undefined") Devis.avertirTest(pp.querySelector("[data-stripe-test]"));
      const openP = (on) => { pp.hidden = !on; pb.setAttribute("aria-expanded", on); if (on) { const tp = f.querySelector("#tplPanel"); if (tp) tp.hidden = true; pp.querySelector("[data-pay-amount]").focus(); } };
      const go = pp.querySelector("[data-pay-send]");
      pb.onclick = () => openP(pp.hidden);
      pp.querySelector("[data-pay-x]").onclick = () => { openP(false); pb.focus(); };
      pp.onkeydown = (e) => {
        if (e.key === "Escape") { openP(false); pb.focus(); }
        if (e.key === "Enter" && e.target.matches("input[type=text]")) { e.preventDefault(); go.click(); } // ne pas envoyer le message du chat
      };
      go.onclick = async () => {
        const raw = pp.querySelector("[data-pay-amount]").value.replace(/\s|€/g, "").replace(",", ".");
        const cents = Math.round(parseFloat(raw) * 100);
        if (!/^\d+(\.\d{1,2})?$/.test(raw) || !(cents >= 100 && cents <= 1000000)) return toast("Indiquez un montant entre 1 € et 10 000 €");
        const kind = pp.querySelector("input[name=payKind]:checked").value;
        const lab = pp.querySelector("[data-pay-label]").value.trim();
        if (!lab) return toast("Indiquez la démarche couverte par ce paiement");
        const p = { kind, amount_cents: cents, label: lab, status: "en attente" };
        const okPay = await confirmApercu({ titre: "Aperçu de la demande de paiement", intro: `Voici ce que le client va voir : ${kind === "acompte" ? "un acompte" : "un paiement complet"} de ${euros(cents)}.`,
          html: payCard({ payment_id: "apercu" }, false, { payments: { apercu: p } }), ok: "Envoyer la demande" });
        if (!okPay) return;
        go.disabled = true;
        try { await askPayment(c.id, kind, cents, pp.querySelector("[data-pay-label]").value.trim()); toast("Demande de paiement envoyée"); await reload(true); }
        catch (err) { toast(err.message); go.disabled = false; }
      };
    }
    // Messages tout prêts (conseiller)
    const tb = f.querySelector("[data-tpl]"), panel = f.querySelector(".tpl-panel:not(.pay-panel)");
    if (tb && panel) {
      const open = (on) => { panel.hidden = !on; tb.setAttribute("aria-expanded", on); if (on) panel.querySelector(".tpl-item")?.focus(); };
      tb.onclick = () => open(panel.hidden);
      panel.querySelector("[data-tpl-x]").onclick = () => { open(false); tb.focus(); };
      panel.onkeydown = (e) => { if (e.key === "Escape") { open(false); tb.focus(); } };
      panel.querySelector("[data-cv-send]")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget; open(false);
        const okCv = await confirmApercu({ titre: "Aperçu du formulaire CV", intro: "Voici ce que le client va recevoir dans la conversation, puis les questions de son formulaire.",
          html: CvForm.card({ id: "apercu", status: "à remplir" }, false) + CvForm.apercu(), ok: "Envoyer le formulaire" });
        if (!okCv) return;
        btn.disabled = true;
        try { await CvForm.request(c.id); toast("Formulaire CV envoyé au client"); await reload(true); }
        catch (err) { toast(err.message); }
      });
      panel.querySelectorAll("[data-tpl-i], [data-tpl-dem]").forEach(b => b.onclick = () => {
        const m = b.hasAttribute("data-tpl-dem") ? { texte: texteDem(demDuChat(c)) }
          : (([gi, mi]) => MODELES[gi].messages[mi])(b.dataset.tplI.split(".").map(Number));
        const S = Store.s, cl = S.users.find(u => u.id === c.client);
        // prénom inconnu : « Bonjour {prenom}, » devient « Bonjour, »
        const txt = m.texte.replace(/ ?\{prenom\}/g, cl?.first ? " " + cl.first : "")
          .replace(/\{conseiller\}/g, S.me?.first || "votre conseiller");
        const before = ta.value.trim();
        ta.value = before ? before + "\n\n" + txt : txt;
        open(false); grow(); ta.focus();
        // sélectionne le premier passage à compléter
        const a = ta.value.indexOf("[", before.length);
        if (a >= 0) { const z = ta.value.indexOf("]", a); if (z > a) ta.setSelectionRange(a, z + 1); }
        else ta.setSelectionRange(ta.value.length, ta.value.length);
        // fait défiler la zone jusqu'au passage sélectionné
        const lineH = parseFloat(getComputedStyle(ta).lineHeight) || 22;
        ta.scrollTop = Math.max(0, ta.value.slice(0, ta.selectionStart).split("\n").length * lineH - ta.clientHeight / 2);
      });
      const outside = (e) => { if (!panel.isConnected) return document.removeEventListener("click", outside);
        if (!panel.hidden && !panel.contains(e.target) && !tb.contains(e.target)) open(false); };
      document.addEventListener("click", outside);
    }
    const pick = f.querySelector("[data-file]");
    if (pick) f.querySelector("[data-photo]").onclick = () => pick.click();
    if (pick) pick.onchange = async () => {
      const file = pick.files[0]; pick.value = ""; if (!file) return;
      try {
        let blob = file, name = file.name, thumb = null, scan = false;
        if (file.type.startsWith("image/")) {
          const r = await Scan.open(file); if (!r) return; // annulé
          blob = r.pdf; thumb = r.thumb; scan = !Store.isStaff?.(); // la photo entière n'est jointe que pour un client
          name = "Document scanné du " + new Date().toLocaleDateString("fr-FR").replace(/\//g, "-") + ".pdf";
        } else if (file.type !== "application/pdf") return toast("Envoyez une photo ou un PDF");
        if (blob.size > 10 * 1024 * 1024) return toast("Document trop lourd (10 Mo maximum)");
        const choix = await confirmFile(blob, name, Store.isStaff?.() ? "le client" : "votre conseiller", scan);
        if (choix === "change") return pick.click();
        if (choix !== "send") return;
        if (enCours(c.id)) return toast("Un envoi est déjà en cours, patientez");
        suivre(root, c.id, { doc: "Envoi du document…" });
        const entiere = scan ? await Scan.photoEntiere(file).catch(() => null) : null;
        await sendDoc(c.id, blob, name, thumb, entiere); suivre(root, c.id, null); toast(staff ? "Document envoyé au client" : "Document envoyé à votre conseiller"); await reload(true);
      } catch (err) { if (enCours(c.id)) suivre(root, c.id, { rate: err.message }); toast(err.message); }
    };
    const raw = f.querySelector("[data-file-raw]");
    if (raw) f.querySelector("[data-attach]").onclick = () => raw.click();
    if (raw) raw.onchange = async () => {
      const file = raw.files[0]; raw.value = ""; if (!file) return;
      try {
        if (file.size > 10 * 1024 * 1024) return toast("Fichier trop lourd (10 Mo maximum)");
        const blob = await prepFile(file);
        if (!blob) return toast("Ce type de fichier n'est pas accepté. Envoyez un PDF, une photo ou un document Word.");
        if (blob.size > 10 * 1024 * 1024) return toast("Fichier trop lourd (10 Mo maximum)");
        const choix = await confirmFile(blob, file.name || "Document");
        if (choix === "change") return raw.click();
        if (choix !== "send") return;
        if (enCours(c.id)) return toast("Un envoi est déjà en cours, patientez");
        suivre(root, c.id, { doc: "Envoi du fichier…" });
        await sendDoc(c.id, blob, file.name || "Document", null); suivre(root, c.id, null); toast(staff ? "Document envoyé au client" : "Document envoyé à votre conseiller"); await reload(true);
      } catch (err) { if (enCours(c.id)) suivre(root, c.id, { rate: err.message }); toast(err.message); }
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const body = ta.value.trim(); if (!body) return;
      if (enCours(c.id)) return toast("Un envoi est déjà en cours, patientez");
      const btn = f.querySelector(":scope > button.btn-primary"); btn.disabled = true;
      // Le message s'affiche tout de suite « Envoi en cours… » et quitte la case : impossible de l'envoyer deux fois
      suivre(root, c.id, { texte: body }); ta.value = ""; grow();
      const rendre = () => { const t = root.querySelector("#chatInput") || ta; if (!t.value.trim()) t.value = body; t.dispatchEvent(new Event("input")); const b = root.querySelector("[data-compose] > button.btn-primary"); if (b) b.disabled = false; btn.disabled = false; };
      try {
        // Conseiller → client qui lit dans une autre langue : traduit automatiquement avant l'envoi
        const vers = Store.isStaff() ? c.clientLang : null;
        if (vers) {
          const nom = LANGUE(vers);
          const { data, error } = await sb.functions.invoke("traduire", { body: { texte: body, vers } });
          let raison = "";
          if (error) { raison = "la traduction n'a pas marché"; try { raison = (await error.context.json()).erreur || raison; } catch { /* rien */ } }
          if (!error && data?.texte) {
            const { error: e2 } = await sb.from("chat_messages").insert({ chat_id: c.id, body: data.texte, body_fr: body, lang: vers });
            fail(e2, "Message non envoyé : la conversation est peut-être fermée");
          } else if (confirm(`Impossible de traduire en ${nom} (${raison}).\n\nEnvoyer le message en français quand même ?`)) await send(c.id, body);
          else { suivre(root, c.id, null); rendre(); return; }
        } else await send(c.id, body);
        suivre(root, c.id, null); await reload(true);
      }
      catch (err) { suivre(root, c.id, { rate: err.message.replace(/\.?$/, ".") + " Votre texte est gardé dans la case." }); rendre(); }
    };
  }
  /* Mise à jour en direct : on garde la position de lecture (page et fil de messages) */
  const holdScroll = (root) => {
    const y = window.scrollY, boxes = [...root.querySelectorAll(".chat-thread, .chat-side")].map(b => b.scrollTop);
    return () => { root.querySelectorAll(".chat-thread, .chat-side").forEach((b, i) => { if (boxes[i] != null) b.scrollTop = boxes[i]; }); window.scrollTo(0, y); };
  };
  const toBottom = (root) => { const t = root.querySelector(".chat-thread"); if (t) t.lastElementChild?.scrollIntoView({ block: "end" }); };

  /* ---- Domaines proposés pour une nouvelle demande ---- */
  const TOPICS = () => [
    { id: "lettre", label: "Une lettre que je ne comprends pas", icon: "mail-question" },
    { id: "traduction", label: "Faire traduire un document", icon: "languages" },
    ...CATEGORIES.map(c => ({ id: c.id, label: c.label, icon: c.icon })),
    { id: "autre", label: "Autre chose", icon: "circle-help" },
  ];
  // Sujet d'une démarche : « domaine › ce que le client a cliqué » (ex. « Impôts › Faire ma déclaration de revenus »)
  const sujetDe = (d) => {
    const cat = typeof CATEGORIES !== "undefined" ? CATEGORIES.find(k => k.id === d.cat) : null;
    const act = typeof demAction === "function" ? demAction(d) : d.title;
    return (cat ? cat.label + " › " : "") + (act === "Faire cette démarche" ? d.title : act);
  };
  const topicFromQuery = (q) => {
    if (!q) return null;
    const d = typeof demOf === "function" ? demOf(q) : null;
    if (d) return sujetDe(d);
    return TOPICS().find(t => t.id === q)?.label || null;
  };

  /* =========================================================
     Côté client : #/chat, #/chat/nouveau, #/chat/:id
     ========================================================= */
  async function mount(el, id, opts = {}) {
    const me = Store.me();
    const sujet = opts.query?.get("sujet");
    const shell = (inner) => opts.embedded ? inner : pageHead({ title: "Écrire à un conseiller", sub: "Posez votre question par écrit. Un conseiller vous répond ici, dans votre espace." }) + `<div class="page-body">${inner}</div>`;

    if (!me) {
      if (sujet) try { localStorage.setItem("pd_chat_sujet", JSON.stringify({ s: sujet, t: Date.now() })); } catch {}
      // Arrivée par le lien d'un e-mail (#/chat/<dossier>) : la personne a déjà un compte,
      // on lui propose de se connecter et on la ramène sur ce dossier.
      if (id && /^[0-9a-f-]{36}$/i.test(id)) {
        el.innerHTML = shell(`<div class="card chat-gate">
          <span class="tile-ico">${ico("mail-open")}</span>
          <h2>Votre conseiller vous a répondu</h2>
          <p>Indiquez votre e-mail pour lire son message et lui répondre. Utilisez le même e-mail : vous retrouverez toute la conversation.</p>
          <div class="btn-row"><a class="btn btn-primary" href="#/compte?next=chat/${id}">${ico("mail")} Recevoir mon lien de connexion</a></div></div>`);
        return;
      }
      const choisi = topicFromQuery(sujet);
      el.innerHTML = shell(`<div class="card chat-gate">
        <span class="tile-ico">${ico("message-circle")}</span>
        <h2>${choisi ? esc(choisi) : "Écrire à un conseiller"}</h2>${Choix.rappel()}
        <form class="stack" id="magicForm" novalidate style="text-align:left">${magicFormHTML()}</form>
</div>`);
      wireMagicForm(el, "chat"); Choix.brancherRappel(el);
      return;
    }
    if (ESPACE === "conseiller" && !opts.embedded) { location.replace("#/admin/chat"); return; }
    // Compte de l'équipe sur le site client : les demandes se traitent dans l'espace conseiller
    if (ESPACE === "client" && Store.isStaff()) {
      el.innerHTML = shell(`<div class="card chat-gate">
        <span class="tile-ico">${ico("shield-check")}</span>
        <h2>Vous êtes connecté avec un compte de l'équipe</h2>
        <p>Les demandes des clients se traitent dans l'espace conseiller.</p>
        <div class="btn-row"><a class="btn btn-primary" href="conseiller/">${ico("arrow-right")} Aller à l'espace conseiller</a></div></div>`);
      return;
    }

    el.innerHTML = shell(`<p class="muted">Chargement…</p>`);
    let chats;
    try { chats = await list(); } catch (e) { el.innerHTML = shell(`<div class="notice">${ico("triangle-alert")}<p>${esc(e.message)}</p></div>`); return; }
    const active = chats.find(c => c.status !== "fermé");
    let saved = null;
    try { const o = JSON.parse(localStorage.getItem("pd_chat_sujet")); if (o && Date.now() - o.t < 7 * 864e5) saved = o.s; } catch {}
    try { localStorage.removeItem("pd_chat_sujet"); } catch {}
    const wanted = sujet || saved;
    const wantedTopic = topicFromQuery(wanted);

    // Un sujet choisi (démarche cliquée) : sa conversation en cours s'il y en a une, sinon une nouvelle demande
    // (une conversation par sujet, pour que le conseiller sache toujours pourquoi le client vient)
    if (!id && wantedTopic) id = chats.find(c => c.status !== "fermé" && c.topic === wantedTopic)?.id || "nouveau";
    // Pas de sujet : la conversation en cours, sinon une nouvelle demande
    if (!id) id = active && !Choix.vientDuCode() ? active.id : "nouveau";

    if (id === "nouveau") return newRequest(el, shell, chats, wantedTopic, opts);
    return conversation(el, shell, id, chats, opts);
  }

  function pastList(chats, currentId, base, top) {
    const others = chats.filter(c => c.id !== currentId);
    if (!others.length) return "";
    return `<details class="chat-past${top ? " chat-past-top" : ""}"${top ? " open" : ""}><summary>${top ? "Mes dossiers" : "Mes autres conversations"} (${others.length})</summary><ul>${others.map(c => `<li><a href="${base}${c.id}">
      <span><strong>${esc(c.topic)}</strong><span class="small muted">${when(c.updated_at)}</span></span>${badge(c.status)}</a></li>`).join("")}</ul></details>`;
  }

  /* Nouvelle demande : le client suit son chemin, domaine puis démarche
     (ex. « CAF et aides sociales › Demander le RSA »), pour que le conseiller
     comprenne d'emblée pourquoi il vient. Venu d'une démarche : sujet déjà rempli. */
  function newRequest(el, shell, chats, preset, opts) {
    let topic = preset || null, domaine = null;
    const tile = (attr, val, icon, label) => `<button type="button" class="tile" ${attr}="${esc(val)}"><span class="tile-ico">${ico(icon)}</span><span class="tile-text"><strong>${esc(label)}</strong></span>${ico("chevron-right")}</button>`;
    const draw = () => {
      let corps;
      if (topic === TOPICS().find(t => t.id === "traduction").label) {
        corps = `<button type="button" class="linklike" data-change>${ico("chevron-left")} Tous les sujets</button><div data-f-trad></div>`;
      } else if (topic) {
        const deja = chats.find(x => x.topic === topic && x.status !== "fermé");
        corps = `${deja ? `<div class="notice">${ico("hourglass")}<p><strong>${deja.status === "demande" ? "Vous avez déjà envoyé une demande sur ce sujet : elle attend un conseiller." : "Vous avez déjà une conversation ouverte sur ce sujet."}</strong> <a href="#/chat/${esc(deja.id)}">Ouvrir la conversation</a></p></div>` : ""}<p class="chat-topic">${ico("tag")} <strong>${esc(topic)}</strong> <button type="button" class="linklike" data-change>Changer</button></p>
          <form class="stack" data-ask>
            <div class="field"><label for="chatQ">Votre message</label>
              <textarea id="chatQ" maxlength="2000" required placeholder="Expliquez simplement ce dont vous avez besoin. Par exemple : j'ai reçu une lettre de la CAF qui me demande de rembourser 400 €, je ne comprends pas pourquoi."></textarea></div>
            <p class="small muted" style="margin:0">${ico("lock")} Ne mettez pas de mot de passe ni de numéro de carte bancaire.</p>
            <button class="btn btn-primary">${ico("send")} Envoyer ma demande</button></form>`;
      } else if (domaine) {
        const dems = (typeof DEMARCHES !== "undefined" ? DEMARCHES : []).filter(d => d.cat === domaine.id);
        corps = `<button type="button" class="linklike" data-back>${ico("chevron-left")} Tous les sujets</button>
          <h2 class="guide-q">${esc(domaine.label)} : que souhaitez-vous faire ?</h2>
          <div class="tiles">${dems.map(d => tile("data-dem", d.id, d.icon || domaine.icon, sujetDe(d).split(" › ").pop())).join("")}
            ${tile("data-autre", domaine.label, "circle-help", "Autre chose dans ce domaine")}</div>`;
      } else {
        corps = `<h2 class="guide-q">C'est à quel sujet ?</h2>
          <div class="tiles">${TOPICS().map(t => tile("data-topic", t.id, t.icon, t.label)).join("")}</div>`;
      }
      el.innerHTML = shell(`${pastList(chats, null, "#/chat/", true)}<div class="card chat-new">${Choix.rappel()}${corps}</div>`);
      Choix.brancherRappel(el);
      const ft = el.querySelector("[data-f-trad]"); if (ft) Souhait.formulaire(ft, null);
      el.querySelectorAll("[data-topic]").forEach(b => b.onclick = () => {
        const t = TOPICS().find(x => x.id === b.dataset.topic);
        const aDesDemarches = typeof DEMARCHES !== "undefined" && DEMARCHES.some(d => d.cat === t.id);
        if (aDesDemarches) domaine = t; else topic = t.label;
        draw(); el.querySelector("#chatQ")?.focus();
      });
      el.querySelectorAll("[data-dem]").forEach(b => b.onclick = () => { topic = topicFromQuery(b.dataset.dem); draw(); el.querySelector("#chatQ")?.focus(); });
      el.querySelector("[data-autre]")?.addEventListener("click", (e) => { topic = e.currentTarget.dataset.autre; draw(); el.querySelector("#chatQ")?.focus(); });
      el.querySelector("[data-back]")?.addEventListener("click", () => { domaine = null; draw(); });
      el.querySelector("[data-change]")?.addEventListener("click", () => { topic = null; draw(); });
      const f = el.querySelector("[data-ask]");
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const q = el.querySelector("#chatQ").value.trim(); if (!q) return;
        const btn = f.querySelector("button"); btn.disabled = true;
        try { const c = await request(topic, q); toast("Demande envoyée"); location.hash = "#/chat/" + c.id; }
        catch (err) { toast(err.message); btn.disabled = false; }
      };
    };
    draw();
  }
  /* Le client choisit la langue dans laquelle il lit les réponses (gardée dans son compte) */
  const choixLangue = () => {
    const cur = Store.me()?.lang || "FR";
    return `<div class="chat-lang"><label for="chatLang">${ico("languages")} Je lis les réponses en :</label>
      <select id="chatLang" data-lang>${LANGUES_CLIENT.map(l => `<option value="${l.id}" ${l.id === cur ? "selected" : ""} lang="${l.id.toLowerCase()}">${esc(l.nom)}</option>`).join("")}</select></div>`;
  };
  async function changerLangue(sel) {
    const l = LANGUES_CLIENT.find(x => x.id === sel.value) || LANGUES_CLIENT[0];
    sel.disabled = true;
    try { if (typeof I18n !== "undefined" && I18n.actif) I18n.set(l.id, { compte: false }); await Store.updateMe({ lang: l.id }); toast(l.id === "FR" ? "Les réponses arriveront en français" : `Les réponses de votre conseiller arriveront en ${l.fr} (${l.nom})`); }
    catch (err) { toast(err.message); sel.value = Store.me()?.lang || "FR"; }
    finally { sel.disabled = false; }
  }
  async function conversation(el, shell, id, chats, opts) {
    const here = location.hash;
    const render = async (scroll) => {
      let c;
      try { c = await get(id); } catch (e) { toast(e.message); return; }
      if (!c) { el.innerHTML = shell(`<div class="notice">${ico("circle-help")}<p>Conversation introuvable. <a href="#/chat">Retour</a></p></div>`); return; }
      const [adv, choix] = await Promise.all([c.owner ? sb.rpc("chat_owner_name", { p_chat: c.id }).then(r => r.data?.[0]) : null, c.choisi && c.status !== "fermé" ? sb.rpc("chat_choix", { p_chat: c.id }).then(r => r.data) : null]);
      const keep = el.querySelector("#chatInput")?.value || "", back = holdScroll(el);
      el.innerHTML = shell(`<div class="card chat-box">
          <div class="chat-head"><div><strong>${esc(c.topic)}</strong><span class="small muted">Commencée ${when(c.created_at).toLowerCase()}</span>${adv ? `<span class="small chat-adviser">${ico("user-round-check")} Votre ${adv.gender === "f" ? "conseillère" : "conseiller"} : <strong>${esc(adv.first_name)}</strong></span>` : ""}</div>${badge(c.status)}</div>
          ${c.status !== "fermé" && typeof Alertes !== "undefined" ? Alertes.card() : ""}
          ${choix ? `<p class="small choix-suivi">${c.owner ? "" : `<span>Votre demande est envoyée à :</span> <strong translate="no">${esc(choix)}</strong><br>`}<button type="button" class="linklike" data-autre-conseiller>Demander un autre conseiller</button></p>` : ""}
          ${choixLangue()}
          ${thread(c, false)}
          ${composer(c, false)}
        </div>${pastList(chats, c.id, "#/chat/")}`);
      const ta = el.querySelector("#chatInput"); if (ta && keep) ta.value = keep;
      wireCompose(el, c, render); wireDocs(el, c, render);
      const ac = el.querySelector("[data-autre-conseiller]");
      if (ac) ac.onclick = async () => {
        if (!confirm("Demander un autre conseiller ? Votre demande et vos documents restent dans cette conversation.")) return;
        ac.disabled = true;
        const { error } = await sb.rpc("chat_autre_conseiller", { p_chat: c.id });
        if (error) { ac.disabled = false; return toast("Demande impossible pour le moment : réessayez"); }
        Choix.oublier(); toast("Votre demande est transmise aux autres conseillers"); render(false);
      };
      const ls = el.querySelector("[data-lang]"); if (ls) ls.onchange = () => changerLangue(ls);
      if (typeof Alertes !== "undefined") Alertes.wire(el);
      if (!document.hidden) sb.rpc("chat_seen", { p_chat: c.id }).then(() => {}, () => {}); // lu : pas d'e-mail de rappel
      fillDocs(el);
      if (c.status === "fermé") {
        el.querySelector(".chat-thread")?.insertAdjacentHTML("beforebegin", "<div data-rn-bande></div>");
        Renouv.bande(el, c, () => render(true));
      }
      if (chats.some(x => x.status === "fermé")) Renouv.badges(el);
      if (scroll) toBottom(el); else back();
    };
    await render(true);
    live((p) => {
      if (location.hash !== here) return; // on a changé de page
      const row = p.new || {};
      // nouveau message : on descend en bas ; simple mise à jour : on reste où on lit
      if (p.resume || row.id === id || row.chat_id === id) render(p.eventType === "INSERT" && row.chat_id === id);
      if (p.eventType === "INSERT" && row.chat_id === id && row.author !== Store.s.user && typeof Alertes !== "undefined") Alertes.ding("message");
    });
  }

  /* =========================================================
     Côté équipe : onglet « Conversations » du back-office
     ========================================================= */
  const ADM = { chats: null, last: null }; // gardé entre deux pages de l'espace conseillers
  /* Mes appels prévus aujourd'hui (rendez-vous téléphoniques que j'ai proposés) */
  async function appelsDuJour() {
    if (typeof Appel === "undefined") return [];
    const { data, error } = await sb.from("call_offers").select("id, chat_id, client, call_at, phone").eq("created_by", Store.s.user).eq("status", "choisi");
    if (error) { console.error(error); return []; }
    const jour = (d) => new Date(d).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
    const auj = jour(Date.now());
    return (data || []).filter(o => o.call_at && jour(o.call_at) === auj && new Date(o.call_at) > Date.now() - 60 * 60e3)
      .sort((a, b) => a.call_at.localeCompare(b.call_at));
  }
  function appelsHtml(calls) {
    if (!calls?.length) return "";
    const nom = (uid) => { const u = Store.s.users?.find(x => x.id === uid); return (u && u.name) || "Client"; };
    return `<section class="calls-today" aria-label="Mes appels prévus aujourd'hui"><h3>${ico("phone")} Appels prévus aujourd'hui</h3><ul>${calls.map(o => `<li><a href="#/admin/chat/${esc(o.chat_id)}"><strong>${esc(Appel.libQuand(o.call_at).heure)}</strong><span>${esc(nom(o.client))}</span></a></li>`).join("")}</ul></section>`;
  }

  /* Supprimer une demande, ou tout un client : une seule fenêtre, et « supprimé » n'est annoncé qu'après relecture de la base */
  async function supprimer(c, tout, qui) {
    const lot = (ADM.chats || []).filter(x => tout ? x.client === c.client : x.id === c.id), ids = lot.length ? lot.map(x => x.id) : [c.id];
    const ouverts = lot.filter(x => x.status !== "fermé").length, n = ids.length;
    const f = Traduction.outils.fenetre(`<form class="stack" novalidate><h3>${ico("trash-2")} ${tout ? "Supprimer ce client ?" : "Supprimer cette demande ?"}</h3>
      <p style="margin:0"><strong>${esc(qui)}</strong>${tout ? `<br>Son compte et ${n > 1 ? `ses ${n} dossiers` : "son dossier"} : conversations, documents, demandes de paiement.` : `<br>${esc(c.topic)} : la conversation, les documents et les demandes de paiement. Le compte du client reste.`}</p>
      ${ouverts ? `<p class="notice" style="margin:0">${ico("triangle-alert")}<span>${ouverts > 1 ? ouverts + " dossiers sont encore en cours." : "Ce dossier est encore en cours."}</span></p>` : ""}<p class="notice" style="margin:0" data-paie hidden></p>
      <p class="small muted" style="margin:0">Rien ne pourra être récupéré. Pour garder une copie, utilisez d'abord « Télécharger le dossier ».</p>
      <div class="field"><label for="supMot">Écrivez « supprimer » pour confirmer</label><input id="supMot" autocomplete="off" autocapitalize="none" spellcheck="false"></div>
      <p class="dv-msg err" role="alert" data-err hidden></p>
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-danger">Supprimer définitivement</button></div></form>`);
    let force = false;
    const pret = sb.from("payments").select("id").in("chat_id", ids).eq("status", "en attente").then(({ data, error }) => {
      if (error) return; // le serveur préviendra lui-même
      force = true;
      const p = f.$("[data-paie]"); if (!data.length || !p) return;
      p.hidden = false; p.innerHTML = `${ico("triangle-alert")}<span>${data.length > 1 ? data.length + " paiements sont encore en attente." : "Un paiement est encore en attente."}</span>`; window.lucide && lucide.createIcons();
    });
    // true : plus rien dans la base ; false : encore là ; null : impossible à vérifier
    const parti = async () => {
      const r = await Promise.all([sb.from("chats").select("id").in("id", ids), ...(tout ? [sb.from("profiles").select("id").eq("id", c.client)] : [])]);
      return r.some(x => x.error) ? null : r.every(x => !x.data.length);
    };
    f.$("form").onsubmit = async (e) => {
      e.preventDefault(); f.dire("");
      const go = f.$("button.btn-danger"), non = f.$("[data-x]"); if (go.disabled) return;
      if (f.$("#supMot").value.trim().toLowerCase() !== "supprimer") { f.dire("Rien n'est supprimé pour l'instant : écrivez le mot « supprimer » dans la case."); return f.$("#supMot").focus(); }
      go.disabled = non.disabled = true; go.textContent = "Suppression en cours…";
      let erreur = "", ok = null;
      try {
        await pret;
        const { data, error } = await sb.functions.invoke("equipe", { body: { action: tout ? "delete_client" : "delete_chat", id: tout ? c.client : c.id, force } });
        if (error || !data?.ok) {
          let j = data || {}; try { j = await error.context.json() || j; } catch {}
          erreur = j.erreur || ""; if (j.bloque) { force = true; erreur += " Pour supprimer quand même, appuyez encore une fois."; }
        }
        ok = await parti();
      } catch { /* réseau coupé : ok reste inconnu */ }
      if (!ok) {
        go.disabled = non.disabled = false; go.textContent = "Supprimer définitivement";
        const t = erreur || (ok === null ? "Pas de réponse du serveur : vérifiez votre connexion, puis réessayez." : "La suppression n'a pas abouti. Réessayez.");
        return f.d.isConnected ? f.dire(t) : toast(t);
      }
      // L'ancienne copie de la liste ne doit plus montrer ce qui vient d'être supprimé
      const S = Store.s, liens = new Set(ids.map(i => "#/admin/chat/" + i));
      if (ADM.chats) ADM.chats = ADM.chats.filter(x => !ids.includes(x.id));
      S.notifications = S.notifications.filter(x => !liens.has(x.link));
      if (tout) S.users = S.users.filter(u => u.id !== c.client);
      if (typeof Pastilles !== "undefined") Pastilles.refresh({ silent: true });
      const titre = tout ? "Client supprimé" : "Demande supprimée";
      if (!f.d.isConnected) toast(titre);
      else {
        f.d.innerHTML = `<div class="stack" role="status"><h3>${ico("circle-check")} ${titre}</h3><p style="margin:0">${tout ? `Le compte de ${esc(qui)} et ${n > 1 ? "ses dossiers" : "son dossier"} n'existent plus.` : `La demande de ${esc(qui)} n'existe plus.`}</p><div class="btn-row"><button type="button" class="btn btn-primary" data-fini>Fermer</button></div></div>`;
        window.lucide && lucide.createIcons(); f.$("[data-fini]").onclick = f.fermer; f.$("[data-fini]").focus();
      }
      if (liens.has(location.hash.split("?")[0])) location.hash = "#/admin/chat";
    };
  }

  async function admin(pane, openId) {
    const S = Store.s;
    const person = (uid) => S.users.find(u => u.id === uid);
    const name = (uid) => person(uid)?.name || "Client";
    const initials = (uid) => (name(uid).split(/\s+/).map(w => w[0] || "").join("").slice(0, 2) || "?").toUpperCase();
    const here = location.hash;
    // Étiquettes côté équipe
    const ST = { demande: ["Nouvelle", "new"], ouvert: ["En cours", "ok"], "fermé": ["Clôturé", "muted"] };
    const stBadge = (s) => `<span class="badge chat-badge ${ST[s]?.[1] || ""}">${ST[s]?.[0] || esc(s)}</span>`;
    const me = Store.s.user, gerant = Store.isGerant();
    // L'administrateur regarde ou intervient s'il le veut : rien ne lui est « à traiter »,
    // et son passage n'efface aucune alerte de l'équipe (sauf avec son client de test).
    const admin = Store.isAdmin(), discret = (uid) => admin && !person(uid)?.test;
    let filter = admin ? "open" : "todo", view = "conv", scope = gerant ? "all" : "mine", cherche = sessionStorage.getItem("pd_isearch") || "";
    // Recherche d'un client : sans accents ni majuscules, sur le nom, le sujet, l'e-mail et le téléphone
    const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const stamp = (iso) => { const d = new Date(iso), t = new Date(); return d.toDateString() === t.toDateString() ? hour(iso) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };

    async function lastMessages(ids) {
      if (!ids?.length) return {};
      const { data } = await sb.from("chat_messages").select("chat_id,body,body_fr,lang,attachment,from_staff,created_at").in("chat_id", ids).order("created_at", { ascending: false }).limit(400);
      const m = {}; (data || []).forEach(x => { if (!m[x.chat_id]) m[x.chat_id] = x; }); return m;
    }
    async function clientDocs(ids) {
      if (!ids.length) return [];
      const { data } = await sb.from("chat_messages").select("chat_id,attachment,from_staff,created_at,doc_state").in("chat_id", ids).not("attachment", "is", null).order("created_at", { ascending: false });
      return (data || []).filter(d => !d.doc_state); // les documents supprimés ou refusés ne comptent plus
    }

    let opened = null; // { id, c, docs } : la fiche affichée
    const draw = async (scroll, refetch = true) => {
      let chats = ADM.chats, last = ADM.last;
      // Le dossier ouvert est demandé en même temps que la liste
      const avance = openId && (refetch || !chats || opened?.id !== openId) ? get(openId) : null;
      avance?.catch(() => {}); // l'erreur est montrée plus bas
      if (refetch || !chats) {
        try { chats = await list();
          // Non-gérant : seuls mes dossiers et les sans-responsable (jamais ceux d'un collègue)
          const vis = chats.filter(c => gerant || !c.owner || c.owner === me).map(c => c.id);
          [last, ADM.calls, ADM.relais] = await Promise.all([lastMessages(vis), appelsDuJour(), admin ? [] : sb.rpc("relais_liste").then(r => r.data || [])]); ADM.chats = chats; ADM.last = last; }
        catch (e) { pane.innerHTML = `<div class="notice">${ico("triangle-alert")}<p>${esc(e.message)}</p></div>`; return; }
        if (location.hash !== here) return;
      }
      const equipiers = await collegues(!!person(ADM.chats?.find(x => x.id === openId)?.client)?.test);
      const staffList = await team(), first = Object.fromEntries(staffList.map(t => [t.id, t.first_name || "Conseiller"]));
      const coul = Object.fromEntries(staffList.map(t => [t.id, t.couleur]));
      const pc = (id) => id ? pastille(coul[id]) : "";
      const ownerName = (c) => c.owner ? (c.owner === me ? "Vous" : first[c.owner] || "Conseiller") : "Sans responsable";
      const choisiHtml = (c) => c.choisi ? `<span class="badge choix-badge">${ico("user-round-check")} ${c.choisi === me ? "Vous a choisi" : "A choisi " + esc(first[c.choisi] || "un conseiller")}</span>` : "";
      // Dossiers d'un collègue restés sans réponse 24 h : proposés à l'équipe, en disant qui les suivait
      const relaisHtml = !ADM.relais?.length ? "" : `<section class="relais" aria-label="Dossiers à reprendre"><h3>${ico("alarm-clock")} À reprendre : sans réponse depuis 24 h</h3><ul>${ADM.relais.map(r => `<li><div><strong>${esc(r.client || "Client")}</strong> · ${esc(r.sujet)}${r.traducteur ? `<br><span class="small">Le traducteur attend une réponse.</span>` : ""}<br><span class="small muted">Suivi par ${esc(r.suivi_par || "un conseiller")}</span></div><button type="button" class="btn btn-primary btn-sm" data-relais="${esc(r.chat_id)}" data-de="${esc(r.suivi_par || "un conseiller")}">${ico("hand")} Prendre le relais</button></li>`).join("")}</ul></section>`;
      // En retard : le client attend depuis plus de 24 h (marqué par le serveur, effacé dès que l'équipe répond)
      const late = (c) => !!c.alert24_at && c.status !== "fermé";
      // « À traiter » : nouvelle demande, ou le client a écrit en dernier
      const waiting = (c) => c.status === "demande" || (c.status === "ouvert" && last[c.id] && !last[c.id].from_staff);
      const inScope = (c) => (gerant && scope === "all") || c.owner === me || !c.owner;
      const byLate = (a, b) => late(b) - late(a);
      const pastDone = (c) => chats.filter(x => x.client === c.client && x.id !== c.id && x.status === "fermé").length;
      const fidele = (c, big) => { const n = pastDone(c); return n ? `<span class="badge fidele${big ? " lg" : ""}" title="Ce client a déjà été accompagné par nous">${ico("star")} Déjà client · ${n} dossier${n > 1 ? "s" : ""} terminé${n > 1 ? "s" : ""}</span>` : ""; };
      const scoped = chats.filter(inScope);
      const sets = {
        todo: scoped.filter(waiting).sort(byLate),
        open: scoped.filter(c => c.status === "ouvert").sort(byLate),
        done: scoped.filter(c => c.status === "fermé"),
      };
      const preview = (c) => {
        const l = last[c.id];
        if (!l) return esc(c.question_fr || c.question);
        return (l.from_staff ? "Vous : " : "") + (l.attachment ? "📎 Document" : esc(l.body_fr && l.lang !== "FR" ? l.body_fr : l.body));
      };
      const item = (c) => `<li><a class="inbox-item ${c.id === openId ? "on" : ""} ${waiting(c) ? "unread" : ""}" href="#/admin/chat/${c.id}">
        <span class="avatar avatar-fiche" data-fiche="${esc(c.client)}" title="Ouvrir la fiche client">${esc(initials(c.client))}</span>
        <span class="inbox-text"><span class="inbox-top"><strong>${esc(name(c.client))}</strong><span class="small muted">${stamp((last[c.id] || c).created_at || c.updated_at)}</span></span>
          <span class="small inbox-topic">${stBadge(c.status)} ${esc(c.topic)}</span>
          ${fidele(c)}
          ${late(c) ? `<span class="badge late">${ico("alarm-clock")} Prioritaire – sans réponse depuis 24 h</span>` : ""}
          <span class="small inbox-owner ${c.owner ? "" : "none"}">${c.owner ? pastille(coul[c.owner]) || ico("user-round") : ico("user-round-x")} ${esc(ownerName(c))}</span>
          <span class="small muted inbox-prev">${preview(c)}</span></span></a></li>`;
      // Une ligne par client : toutes ses demandes sont regroupées dans son dossier
      const ST_PL = { demande: ["nouvelle", "nouvelles"], ouvert: ["en cours", "en cours"], "fermé": ["clôturée", "clôturées"] };
      const resumeClient = (cid) => { const all = chats.filter(x => x.client === cid), n = {};
        all.forEach(x => { n[x.status] = (n[x.status] || 0) + 1; });
        return `${all.length} demande${all.length > 1 ? "s" : ""}` + ["demande", "ouvert", "fermé"].filter(k => n[k]).map(k => ` · ${n[k]} ${ST_PL[k][n[k] > 1 ? 1 : 0]}`).join(""); };
      const grouper = (arr) => { const m = new Map(); arr.forEach(c => { if (!m.has(c.client)) m.set(c.client, []); m.get(c.client).push(c); }); return [...m.values()]; };
      const nbClients = (arr) => new Set(arr.map(c => c.client)).size;
      const groupItem = (g) => { const c = g[0], cur = g.find(x => x.id === openId) ? true : (opened?.c?.client === c.client && !!openId);
        const recent = g.reduce((a, b) => ((last[b.id] || b).created_at || b.updated_at) > ((last[a.id] || a).created_at || a.updated_at) ? b : a, c);
        return `<li><a class="inbox-item ${cur ? "on" : ""} ${!admin && g.some(waiting) ? "unread" : ""}" href="#/admin/chat/${c.id}">
        <span class="avatar avatar-fiche" data-fiche="${esc(c.client)}" title="Ouvrir la fiche client">${esc(initials(c.client))}</span>
        <span class="inbox-text"><span class="inbox-top"><strong>${esc(name(c.client))}</strong><span class="small muted">${stamp((last[recent.id] || recent).created_at || recent.updated_at)}</span></span>
          <span class="small inbox-count">${ico("folder-open")} ${esc(resumeClient(c.client))}</span>
          <span class="small inbox-topic">${stBadge(c.status)} ${esc(c.topic)}${g.length > 1 ? ` <span class="muted">+ ${g.length - 1} autre${g.length > 2 ? "s" : ""}</span>` : ""}</span>
          ${choisiHtml(c)}${g.some(late) ? `<span class="badge late">${ico("alarm-clock")} Prioritaire – sans réponse depuis 24 h</span>` : ""}
          <span class="small inbox-owner ${c.owner ? "" : "none"}">${c.owner ? pastille(coul[c.owner]) || ico("user-round") : ico("user-round-x")} ${esc(ownerName(c))}</span>
          <span class="small muted inbox-prev">${preview(recent)}</span></span></a></li>`; };
      const tabsHtml = (admin ? [["open", "En cours"], ["todo", "En attente"], ["done", "Clôturés"]] : [["todo", "À traiter"], ["open", "En cours"], ["done", "Clôturés"]])
        .map(([k, l]) => `<button type="button" class="inbox-tab ${filter === k ? "on" : ""}" data-filter="${k}">${l} <span>${nbClients(sets[k])}</span></button>`).join("");
      const q = sansAccent(cherche.trim());
      const trouve = (c) => { const p = person(c.client) || {}; return sansAccent([name(c.client), c.topic, p.email, p.phone].join(" ")).includes(q); };
      // Recherche : dans mes dossiers et les sans-responsable (le gérant cherche partout)
      const xs = q ? chats.filter(c => inScope(c) && trouve(c)) : sets[filter];
      const chercheHtml = `<div class="search-box inbox-search">${ico("search")}<label for="iq" class="sr-only">Rechercher un client</label><input id="iq" type="search" placeholder="Rechercher un client (nom, e-mail, téléphone)" value="${esc(cherche)}" autocomplete="off"></div>`;
      const scopeHtml = !gerant || admin ? "" : `<div class="inbox-scope" role="group" aria-label="Quels dossiers afficher">
        <button type="button" class="seg ${scope === "mine" ? "on" : ""}" data-scope="mine" aria-pressed="${scope === "mine"}" title="Les vôtres, et ceux qui n'ont pas encore de responsable">Mes dossiers</button>
        <button type="button" class="seg ${scope === "all" ? "on" : ""}" data-scope="all" aria-pressed="${scope === "all"}">Tous</button></div>`;
      const listHtml = `${typeof Alertes !== "undefined" ? Alertes.card() : ""}${relaisHtml}${appelsHtml(ADM.calls)}${chercheHtml}${q ? `<p class="small muted inbox-res">${nbClients(xs)} client${nbClients(xs) > 1 ? "s" : ""} trouvé${nbClients(xs) > 1 ? "s" : ""}, tous onglets confondus</p>` : `${scopeHtml}<div class="inbox-tabs" role="tablist">${tabsHtml}</div>`}
        ${xs.length ? `<ul class="inbox-list">${grouper(xs).map(groupItem).join("")}</ul>`
          : `<p class="small muted inbox-none">${q ? "Aucun client ne correspond à cette recherche." : filter === "todo" ? admin ? "Aucun client n'attend de réponse." : "Rien à traiter. Les nouvelles demandes des clients arrivent ici." : "Aucune conversation ici."}</p>`}`;

      let right = `<div class="card chat-empty"><p class="muted">${ico("inbox")} Touchez un client pour ouvrir son dossier.</p></div>`;
      let c = null;
      if (openId && !refetch && opened?.id !== openId) right = `<div class="card chat-empty"><p class="muted">Ouverture de la fiche…</p></div>`;
      else if (openId) {
        if (refetch || opened?.id !== openId) {
          const owner = chats.find(x => x.id === openId)?.client;
          try {
            const cc = await (avance || get(openId));
            if (cc && cc.owner && cc.owner !== me && !gerant) {
              // Dossier pris en charge par un collègue : pas d'accès aux messages
              opened = { id: openId, c: null, blocked: true, docs: [], events: [] };
            } else {
              const mesChats = chats.filter(x => x.client === owner && (gerant || !x.owner || x.owner === me));
              const [dd, ev] = await Promise.all([clientDocs(mesChats.map(x => x.id)),
                sb.from("chat_events").select("*").eq("chat_id", openId).order("created_at").then(r => r.data || [])]);
              opened = { id: openId, c: cc, docs: dd, events: ev };
              if (cc?.client && !discret(cc.client)) sb.rpc("client_mark_seen", { p_client: cc.client }).then(() => typeof Pastilles !== "undefined" && Pastilles.refresh({ silent: true }));
              // Conversation ouverte : ses alertes disparaissent (la base vérifie qu'on en est responsable)
              if (cc?.client && !discret(cc.client)) sb.rpc("alertes_vu", { p_chat: openId }).then(async ({ data }) => {
                if (!data) return;
                // Un remboursement ou un prix à décider garde son alerte : on relit ce qui reste
                const lien = "#/admin/chat/" + openId;
                const { data: reste, error } = await sb.from("notifications").select("id").eq("link", lien);
                if (error) return;
                const garde = new Set((reste || []).map(n => n.id));
                Store.s.notifications = Store.s.notifications.filter(n => n.link !== lien || garde.has(n.id));
                if (typeof Pastilles !== "undefined") Pastilles.refresh({ silent: true });
              });
            }
          } catch (e) { toast(e.message); }
          if (location.hash !== here) return;
        }
        c = opened?.c;
        if (opened?.blocked) right = `<div class="card chat-empty"><p class="muted">${ico("lock")} Ce client est pris en charge par un autre conseiller. Seul ce conseiller peut lui parler et recevoir ses notifications. Le gérant peut superviser.</p></div>`;
        else if (c) {
          const who = person(c.client) || {};
          const mine = chats.filter(x => x.client === c.client && (gerant || !x.owner || x.owner === me));
          // Ses demandes : d'abord celles en cours ou nouvelles, puis les clôturées ; les plus récentes en premier
          const rang = { demande: 0, ouvert: 0, "fermé": 1 };
          const demandes = mine.slice().sort((a, b) => (rang[a.status] ?? 1) - (rang[b.status] ?? 1) || String(b.updated_at).localeCompare(String(a.updated_at)));
          const docs = opened.docs;
          const pieces = S.dossiers.filter(d => d.client === c.client).flatMap(d => d.files.map(f => ({ ...f, dossier: d.title })));
          const letters = S.letters.filter(l => l.client === c.client).slice().reverse();
          const events = opened.events || [];
          const mineOwn = c.owner === me, canAct = mineOwn || gerant || !c.owner;
          c.readOnly = !(mineOwn || gerant);   // seul le responsable (ou le gérant) écrit au client
          c.names = first;
          // à qui rendre : la personne d'avant, si le dossier m'a été passé (reprise ou transfert)
          const lastIn = [...events].reverse().find(e => e.to_owner === c.owner);
          const backTo = mineOwn && lastIn && ["repris", "transféré", "réattribué"].includes(lastIn.kind) && lastIn.from_owner
            && staffList.find(t => t.id === lastIn.from_owner && t.active) ? lastIn.from_owner : null;
          const others = equipiers.filter(t => t.id !== c.owner);
          const pickTo = (label, icon) => others.length ? `<details class="owner-pick"><summary class="btn btn-ghost btn-sm">${ico(icon)} ${label}</summary>
              <div class="owner-pick-list" role="list">${others.map(t => `<button type="button" class="btn btn-ghost btn-sm" role="listitem" data-to="${esc(t.id)}">${esc(t.first_name || "Conseiller")}${t.id === me ? " (vous)" : ""}</button>`).join("")}</div></details>` : "";
          const acts = [], moi = discret(c.client); // administrateur : confier d'abord, prendre soi-même seulement s'il le veut
          if (moi && !c.owner) acts.push(pickTo("Confier à…", "users"));
          if (c.status === "demande" && !c.owner) acts.push(`<button class="btn ${moi ? "btn-ghost" : "btn-primary"} btn-sm" data-own="accept">${ico("check")} ${moi ? "M'en occuper moi-même" : "Accepter la demande"}</button>`);
          if (c.status !== "fermé" && canAct) acts.push(`<button class="btn btn-ghost btn-sm" data-trop-tot>${ico("alarm-clock")} Trop tôt : programmer un rappel</button>`);
          if (c.status === "demande" && canAct) acts.push(`<button class="btn btn-ghost btn-sm" data-st="fermé">${ico("x")} Refuser</button>`);
          if (c.status !== "demande" && !c.owner) acts.push(`<button class="btn ${moi ? "btn-ghost" : "btn-primary"} btn-sm" data-own="take">${ico("hand")} ${moi ? "M'en occuper moi-même" : "Prendre ce dossier"}</button>`);
          if (c.owner && !mineOwn && gerant) acts.push(`<button class="btn btn-ghost btn-sm" data-own="retake">${ico("hand")} Reprendre le dossier</button>`);
          if (backTo) acts.push(`<button class="btn btn-ghost btn-sm" data-own="back">${ico("undo-2")} Rendre à ${esc(first[backTo] || "Conseiller")}</button>`);
          if (mineOwn) acts.push(pickTo("Transférer à…", "forward"));
          else if (gerant && !(moi && !c.owner)) acts.push(pickTo("Réattribuer à…", "users"));
          if (c.status === "ouvert" && canAct) acts.push(`<button class="btn btn-ghost btn-sm" data-st="fermé">${ico("lock")} Clôturer le dossier</button>`);
          if (c.status === "fermé" && canAct) acts.push(`<button class="btn btn-ghost btn-sm" data-st="ouvert">${ico("lock-open")} Rouvrir le dossier</button>`);
          if (gerant) acts.push(`<details class="owner-pick del-pick"><summary class="btn btn-ghost btn-sm btn-danger-ghost">${ico("trash-2")} Supprimer…</summary>
              <div class="owner-pick-list" role="list"><button type="button" class="btn btn-ghost btn-sm" role="listitem" data-wipe="chat">${ico("folder-x")} Cette demande seulement</button>
              <button type="button" class="btn btn-ghost btn-sm" role="listitem" data-wipe="client">${ico("user-x")} Tout le client (compte et dossiers)</button></div></details>`);
          const actions = acts.join("");
          const nDocs = docs.length + pieces.length;
          const seg = [["conv", ico("message-circle") + " Messages"], ["docs", ico("paperclip") + ` Documents <span>${nDocs}</span>`], ["hist", ico("history") + ` Historique <span>${events.length + letters.length}</span>`]]
            .map(([k, l]) => `<button type="button" class="seg ${view === k ? "on" : ""}" data-view="${k}">${l}</button>`).join("");
          let body;
          if (view === "docs") {
            const tile = (d) => {
              const a = d.attachment, pdf = a.mime === "application/pdf";
              return `<li><a class="doc-tile" data-doc="${esc(a.path)}" target="_blank" rel="noopener">
                ${a.thumb || !pdf ? `<img data-thumb="${esc(a.thumb || a.path)}" alt="" loading="lazy">` : `<span class="doc-pdf">${ico("file-text")}<span>PDF</span></span>`}
                <span class="small"><strong>${d.from_staff ? "Envoyé par vous" : "Reçu du client"}</strong><br><span class="muted">${esc(day(d.created_at))}</span></span></a></li>`;
            };
            body = `<div class="fiche-body">${nDocs ? `<ul class="doc-grid">${docs.map(tile).join("")}${pieces.map(f => `<li><button type="button" class="doc-tile" data-piece="${esc(f.id)}">
                <span class="doc-pdf">${ico("file")}<span>${esc((f.name || "").split(".").pop().toUpperCase().slice(0, 4) || "DOC")}</span></span>
                <span class="small"><strong>${esc(f.name)}</strong><br><span class="muted">${esc(f.dossier || "")}</span></span></button></li>`).join("")}</ul>`
              : `<p class="muted">Aucun document pour ce client. Les photos et PDF envoyés dans la conversation, par lui ou par vous, apparaissent ici.</p>`}</div>`;
          } else if (view === "hist") {
            const VERB = { "accepté": "accepté la demande", "transféré": "transféré le dossier", "repris": "repris le dossier", "rendu": "rendu le dossier", "réattribué": "réattribué le dossier" };
            const evName = (id) => id ? (id === me ? "vous" : first[id] || "un conseiller") : "";
            const evNom = (id) => `${pc(id)}${esc(evName(id))}`;
            const evLine = (e) => { const who = e.actor === me ? "Vous" : first[e.actor] || "Un conseiller";
              const to = !["accepté", "repris"].includes(e.kind) && e.to_owner ? ` à ${evNom(e.to_owner)}` : "";
              const from = e.kind === "repris" && e.from_owner ? ` (il était suivi par ${evNom(e.from_owner)})` : "";
              return `<li><span>${ico("history")} ${pc(e.actor)}<strong>${esc(who)}</strong> ${e.actor === me ? "avez" : "a"} ${VERB[e.kind] || esc(e.kind)}${to}${from}${e.reason ? ` — « ${esc(e.reason)} »` : ""}</span><span class="small muted">${esc(when(e.created_at))}</span></li>`; };
            body = `<div class="fiche-body stack">
              <h4>Historique du dossier</h4>${events.length ? `<ul class="hist-list">${events.map(evLine).join("")}</ul>` : `<p class="small muted">Rien pour l'instant : ici s'inscriront l'acceptation, les transferts, reprises et rendus.</p>`}
              <h4>Ses courriers</h4>${letters.length ? `<ul class="hist-list">${letters.map(l => `<li><span>${ico("mail")} <strong>${esc(l.dest?.nom || l.subject || "Courrier")}</strong></span><span class="small muted">${fdate(l.created)} · ${esc(l.status || "")}</span></li>`).join("")}</ul>` : `<p class="small muted">Aucun courrier.</p>`}
            </div>`;
          } else {
            body = `${thread(c, true, name(c.client))}
              ${c.status === "ouvert" && c.readOnly ? `<div class="notice owner-ro">${ico("lock")}<p>Dossier suivi par ${pc(c.owner)}<strong>${esc(ownerName(c))}</strong> : seul ce conseiller peut lui parler. Le gérant peut superviser ou réattribuer.</p></div>`
              : c.status === "ouvert" ? composer(c, true) : `<p class="small muted chat-hint" data-clos>${c.status === "demande" ? "Acceptez la demande pour répondre au client : il pourra alors vous écrire et vous envoyer ses documents." : "Dossier clôturé : le client ne peut plus écrire ici, il peut seulement relire. S'il revient, il doit faire une nouvelle demande, que vous accepterez ou non."}</p>`}`;
          }
          right = `<div class="card chat-box fiche">
            <div class="fiche-head">
              <button type="button" class="avatar lg avatar-fiche" data-fiche="${esc(c.client)}" title="Ouvrir la fiche client" aria-label="Ouvrir la fiche client de ${esc(name(c.client))}">${esc(initials(c.client))}</button>
              <div class="fiche-id"><strong>Dossier de ${esc(name(c.client))}</strong>${fidele(c, true)}
                <span class="small">${who.email ? `<a href="mailto:${esc(who.email)}">${esc(who.email)}</a>` : ""}${who.phone ? ` · <a href="tel:${esc(who.phone)}">${esc(who.phone)}</a>` : ""}</span>
                <span class="small muted">${esc(resumeClient(c.client))}</span>
                <button type="button" class="btn btn-ghost btn-sm fiche-ouvrir" data-fiche="${esc(c.client)}">${ico("id-card")} Fiche client</button></div></div>
            <h4 class="dem-titre">Ses demandes</h4>
            <ul class="dem-grid">${demandes.map(x => `<li><a class="dem-card ${x.id === c.id ? "on" : ""}" href="#/admin/chat/${x.id}" ${x.id === c.id ? 'aria-current="true"' : ""}>
              <strong>${esc(x.topic)}</strong>
              <span class="small">${stBadge(x.status)} ${late(x) ? `<span class="badge late">${ico("alarm-clock")} 24 h</span>` : ""}</span>
              <span class="small muted">${x.owner ? pastille(coul[x.owner]) || ico("user-round") : ico("user-round-x")} ${esc(ownerName(x))} · ${esc(stamp((last[x.id] || x).created_at || x.updated_at))}</span></a></li>`).join("")}</ul>
            <div class="dem-sel"><div class="dem-sel-titre">${ico("folder-open")} <strong>${esc(c.topic)}</strong> ${stBadge(c.status)} ${choisiHtml(c)}</div>
              <span class="small muted">Demande du ${esc(new Date(c.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }))} · ${c.owner ? "Responsable : " + pc(c.owner) : ""}${esc(ownerName(c))}</span></div>
            <div class="btn-row chat-actions">${actions}${typeof Equipe !== "undefined" && !gerant && !c.readOnly ? `<button class="btn btn-ghost btn-sm" data-ask-gerant>${ico("shield-question")} Demander à mon gérant</button>` : ""}${typeof Equipe !== "undefined" && !admin ? `<button class="btn btn-ghost btn-sm" data-ask>${ico("message-circle-question")} Demander l'avis d'un collègue</button>` : ""}${gerant && !admin && typeof Support !== "undefined" ? `<button class="btn btn-ghost btn-sm" data-montrer>${ico("hand-helping")} Demander à l'administrateur</button>` : ""}${typeof Sauvegarde !== "undefined" ? `<button class="btn btn-ghost btn-sm" data-dossier-zip title="Conversation, documents et paiements dans un fichier .zip">${ico("download")} Télécharger le dossier</button>` : ""}</div>
            <div data-rn-bande></div>
            <div class="segs" role="tablist">${seg}</div>
            ${body}
          </div>`;
        }
      }
      const keep = pane.querySelector("#chatInput")?.value || "", back = holdScroll(pane);
      pane.innerHTML = `<div class="chat-admin inbox ${openId ? "has-open" : ""}"><div class="chat-side">${listHtml}</div><div class="chat-main">
        ${openId ? `<a class="btn btn-ghost btn-sm chat-back" href="#/admin/chat">${ico("arrow-left")} Toutes les demandes</a>` : ""}${right}</div></div>`;
      const ta = pane.querySelector("#chatInput"); if (ta && keep) ta.value = keep;
      pane.querySelectorAll("[data-filter]").forEach(b => b.onclick = () => { filter = b.dataset.filter; draw(false, false); });
      pane.querySelectorAll("[data-scope]").forEach(b => b.onclick = () => { scope = b.dataset.scope; draw(false, false); });
      const iq = pane.querySelector("#iq"); let iqT;
      if (iq) iq.oninput = () => { clearTimeout(iqT); iqT = setTimeout(async () => { cherche = iq.value; sessionStorage.setItem("pd_isearch", cherche); await draw(false, false); const v = pane.querySelector("#iq"); if (v) { v.focus(); v.setSelectionRange(v.value.length, v.value.length); } }, 250); };
      const ownDo = async (b, fn, args, ok) => {
        b.disabled = true;
        try { await owner(fn, args); toast(ok); } catch (e) { toast(e.message); }
        draw(true);
      };
      pane.querySelectorAll("[data-relais]").forEach(b => b.onclick = async () => {
        if (!confirm(`Prendre le relais de ${b.dataset.de} ? Le client et votre collègue sont prévenus.`)) return;
        b.disabled = true;
        const { error } = await sb.rpc("chat_take", { p_chat: b.dataset.relais, p_reason: "Sans réponse depuis 24 heures" });
        if (error) { toast(error.code === "P0001" ? error.message : "Action impossible pour le moment"); return draw(true); }
        toast("Dossier repris : vous en êtes responsable"); location.hash = "#/admin/chat/" + b.dataset.relais;
      });
      pane.querySelectorAll("[data-own]").forEach(b => b.onclick = () => {
        const k = b.dataset.own;
        if (k === "accept") return ownDo(b, "chat_accept", { p_chat: c.id }, "Demande acceptée : vous en êtes responsable");
        if (k === "take") return ownDo(b, "chat_take", { p_chat: c.id, p_reason: null }, "Dossier pris : vous en êtes responsable");
        if (k === "retake") {
          const r = prompt(`Reprendre le dossier suivi par ${ownerName(c)} ?\nRaison (facultative), par exemple « ${ownerName(c)} est absent » :`, "");
          if (r === null) return;
          return ownDo(b, "chat_take", { p_chat: c.id, p_reason: r.trim() || null }, "Dossier repris : vous en êtes responsable");
        }
        if (k === "back") return ownDo(b, "chat_give_back", { p_chat: c.id }, "Dossier rendu");
      });
      pane.querySelectorAll("[data-to]").forEach(b => b.onclick = () => {
        const who = first[b.dataset.to] || "ce collègue";
        if (!confirm(`Confier ce dossier à ${who} ? ${who === "Vous" ? "" : who + " sera prévenu et deviendra responsable."}`)) return;
        ownDo(b, "chat_transfer", { p_chat: c.id, p_to: b.dataset.to }, "Dossier confié à " + who);
      });
      pane.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { view = b.dataset.view; draw(view === "conv", false); });
      pane.querySelectorAll("[data-piece]").forEach(b => b.onclick = async () => {
        const f = S.dossiers.flatMap(d => d.files).find(x => x.id === b.dataset.piece);
        const blob = f && await Store.fileBlob(f);
        if (!blob) return toast("Document introuvable");
        window.open(URL.createObjectURL(blob), "_blank");
      });
      pane.querySelectorAll("[data-ask]").forEach(b => b.onclick = () => c && Equipe.ask(c.id, !!person(c.client)?.test));
      pane.querySelectorAll("[data-ask-gerant]").forEach(b => b.onclick = () => c && Equipe.askGerant(c, draw));
      pane.querySelectorAll("[data-montrer]").forEach(b => b.onclick = () => Support.montrer());
      const sv = pane.querySelector("[data-dossier-zip]");
      if (sv && c) sv.onclick = async () => {
        sv.disabled = true;
        try { await Sauvegarde.dossier(c.id); } catch (e) { toast(e.message); }
        sv.disabled = false;
      };
      pane.querySelectorAll("[data-wipe]").forEach(b => b.onclick = () => {
        b.closest("details")?.removeAttribute("open");
        supprimer(c, b.dataset.wipe === "client", name(c.client));
      });
      const tt = pane.querySelector("[data-trop-tot]");
      if (tt && c) tt.onclick = () => Renouv.ouvrir({ client: c.client, chat: c.id, fini: () => draw(true) });
      if (c?.status === "fermé") Renouv.bande(pane, c, () => draw(false));
      pane.querySelectorAll("[data-st]").forEach(b => b.onclick = async () => {
        const st = b.dataset.st;
        if (st === "fermé" && !confirm(c.status === "demande" ? "Refuser cette demande ? Le client pourra en faire une nouvelle." : "Clôturer ce dossier ? Le client verra que son dossier est clôturé et ne pourra plus écrire dans cette conversation.")) return;
        b.disabled = true;
        try { await setStatus(c.id, st); toast(st === "ouvert" ? "Dossier rouvert : le client peut de nouveau écrire" : (c.status === "demande" ? "Demande refusée" : "Dossier clôturé")); } catch (e) { toast(e.message); }
        if (st === "ouvert") filter = "open";
        draw(true);
      });
      if (typeof Alertes !== "undefined") Alertes.wire(pane);
      if (c && view === "conv") { wireCompose(pane, c, draw); wireDocs(pane, c, draw); traduireFil(c, () => draw(false, false)); }
      fillDocs(pane);
      if (scroll && view === "conv") toBottom(pane); else back();
    };
    if (ADM.chats) await draw(true, false); // affichage immédiat avec ce qu'on a déjà, puis mise à jour
    await draw(true);
    let t = 0; // plusieurs événements d'affilée → un seul rechargement
    let down = false; // un nouveau message dans la conversation ouverte → on descend ; sinon on reste où on lit
    live((p) => { if (p.eventType === "INSERT" && p.new?.chat_id === openId) down = true;
      clearTimeout(t); t = setTimeout(() => { if (location.hash === here) draw(view === "conv" && (down || p.resume)); down = false; }, 350); });
  }

  return { mount, admin, team, collegues, nomComplet, statut, STATUS, deposer, enEnvoi: () => [...suivi.values()].some(v => !v.rate), files: { prepFile, confirmFile, fillDocs, ACCEPT_FICHIER } };
})();

Views.chat = (el, [id], query) => Chat.mount(el, id, { query });

// Téléphone : toucher le fond assombri ferme le menu « Supprimer… » ou « Transférer… »
document.addEventListener("click", (e) => { const d = e.target; if (d instanceof HTMLDetailsElement && d.matches(".owner-pick[open]")) d.open = false; });
