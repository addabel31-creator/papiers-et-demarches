/* =========================================================
   Prise de rendez-vous + Espace client.
   ========================================================= */
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

Views.rdv = (el, _p, query) => {
  const me = Store.me() || {};
  const st = { type: "tel", dur: "60", advisor: "any", demarche: query.get("demarche") || "", date: null, time: null, month: new Date(), name: me.name || "", email: me.email || "", phone: me.phone || "", msg: "" };
  st.month.setDate(1);

  /* Créneaux déjà pris (base, tous clients confondus) + ceux déjà mis dans le panier */
  let busy = [], loadedFor = "";
  const monthKey = () => ymd(st.month).slice(0, 7);
  async function loadSlots() {
    const key = monthKey(), y = st.month.getFullYear(), m = st.month.getMonth();
    let rows = [];
    try { rows = await Store.takenSlots(ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))); } catch (e) { console.error(e); }
    if (key !== monthKey()) return; // le mois a changé entre-temps
    busy = rows.map(r => ({ day: String(r.day).slice(0, 10), slot: String(r.slot).slice(0, 5), advisor: r.advisor }));
    loadedFor = key;
    if (el.isConnected) render();
  }
  const inCart = () => Store.s.cart.filter(i => i.kind === "rdv" && i.rdv).map(i => ({ day: i.rdv.date, slot: i.rdv.time, advisor: i.rdv.advisor }));
  const taken = (date, time, adv) => [...busy, ...inCart()].some(r => r.day === date && r.slot === time && (adv === "any" || r.advisor === adv));
  /* « Premier disponible » : le créneau n'est complet que si tous les conseillers sont occupés */
  const full = (date, time, adv) => adv === "any" ? ADVISORS.every(a => taken(date, time, a.id)) : taken(date, time, adv);
  const slotsFor = (date) => {
    const day = new Date(date + "T12:00").getDay();
    return day === 6 ? RDV_HOURS.filter(h => h < "12:00") : RDV_HOURS;
  };

  function render() {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const y = st.month.getFullYear(), m = st.month.getMonth();
    const first = (new Date(y, m, 1).getDay() + 6) % 7;
    const n = new Date(y, m + 1, 0).getDate();
    const max = new Date(today); max.setDate(max.getDate() + 60);
    let cal = ["L", "M", "M", "J", "V", "S", "D"].map(d => `<div class="dow">${d}</div>`).join("") + "<div></div>".repeat(first);
    for (let i = 1; i <= n; i++) {
      const d = new Date(y, m, i), key = ymd(d);
      const off = d <= today || d > max || d.getDay() === 0;
      cal += `<button ${off ? "disabled" : ""} data-d="${key}" class="${st.date === key ? "selected" : ""}">${i}</button>`;
    }
    const price = Store.rdvPrice(st.dur);
    const ready = loadedFor === monthKey();
    el.innerHTML = pageHead({ title: "Être appelé par un conseiller", sub: "Un conseiller vous appelle au créneau choisi, étudie votre situation et prend votre dossier en main." }) + `<div class="page-body"><div class="detail"><div class="stack">
        <div class="card"><h3>1. Durée et sujet</h3>
          <div class="field"><label>Durée</label><select id="dur">${RDV_DURATIONS.map(d => `<option value="${d.id}" ${d.id === st.dur ? "selected" : ""}>${d.label} – ${euro(Store.rdvPrice(d.id))}</option>`).join("")}</select></div>
          <div class="grid-2"><div class="field"><label>Démarche concernée</label><select id="dem"><option value="">Je ne sais pas / autre</option>${DEMARCHES.map(d => `<option value="${d.id}" ${d.id === st.demarche ? "selected" : ""}>${esc(d.title)}</option>`).join("")}</select></div>
          ${ADVISORS.some(a => /^Conseiller d/.test(a.name)) ? "" : `<div class="field"><label>Conseiller</label><select id="adv"><option value="any">Premier disponible</option>${ADVISORS.map(a => `<option value="${a.id}" ${a.id === st.advisor ? "selected" : ""}>${esc(a.name)} – ${esc(a.spec)}</option>`).join("")}</select></div>`}</div></div>
        <div class="card"><h3>2. Date et heure</h3>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <button class="btn btn-ghost btn-sm" id="prevM" aria-label="Mois précédent">${ico("chevron-left")}</button><strong>${st.month.toLocaleDateString(LOC(), { month: "long", year: "numeric" })}</strong><button class="btn btn-ghost btn-sm" id="nextM" aria-label="Mois suivant">${ico("chevron-right")}</button></div>
          <div class="cal" id="cal">${cal}</div>
          ${st.date ? `<h4 style="margin:18px 0 8px">Créneaux du ${fdate(st.date + "T12:00", { weekday: "long", day: "numeric", month: "long" })}</h4>
            ${ready ? `<div class="slots" id="slots">${slotsFor(st.date).map(h => `<button data-h="${h}" ${full(st.date, h, st.advisor) ? "disabled" : ""} class="${st.time === h ? "selected" : ""}">${h}</button>`).join("")}</div>`
              : `<p class="muted small">Chargement des créneaux disponibles…</p>`}` : `<p class="muted small" style="margin-top:12px">Choisissez un jour (dimanches fermés, samedi matin uniquement).</p>`}
        </div>
        <div class="card"><h3>3. Vos coordonnées</h3><div class="grid-2">
          <div class="field"><label>Nom complet</label><input data-f="name" autocomplete="name" value="${esc(st.name)}"></div>
          <div class="field"><label>Téléphone</label><input data-f="phone" type="tel" autocomplete="tel" value="${esc(st.phone)}" aria-describedby="telHint"><p class="small muted" id="telHint" style="margin:6px 0 0">Le conseiller vous appelle à ce numéro.</p></div></div>
          <div class="field"><label>E-mail</label><input data-f="email" type="email" autocomplete="email" value="${esc(st.email)}"></div>
          <div class="field"><label>Votre situation en quelques mots (facultatif)</label><textarea data-f="msg">${esc(st.msg)}</textarea></div></div>
      </div>
      <aside class="card" style="position:sticky;top:90px"><h2>Récapitulatif</h2>
        <p>${ico("phone")} Rendez-vous par téléphone<br>
        <span class="muted small">${RDV_DURATIONS.find(d => d.id === st.dur).label}</span></p>
        ${st.demarche ? `<p class="small">Sujet : ${esc(demOf(st.demarche)?.title || "")}</p>` : ""}
        <p>${st.date && st.time ? `<strong>${fdate(st.date + "T12:00", { weekday: "long", day: "numeric", month: "long" })} à ${st.time}</strong>` : `<span class="muted">Date non choisie</span>`}</p>
        <hr><div style="display:flex;justify-content:space-between;align-items:center"><span>Total</span><span class="price">${euro(price)}</span></div>
        <button class="btn btn-accent" style="width:100%;margin-top:14px" id="book">Réserver et payer</button>
        <p class="small muted" style="margin-top:10px">Le rendez-vous est enregistré après le paiement. Conditions d'annulation : à confirmer.</p>
      </aside></div></div>`;

    const changeMonth = (delta) => { st.month.setMonth(st.month.getMonth() + delta); render(); loadSlots(); };
    el.querySelector("#dur").onchange = (e) => { st.dur = e.target.value; render(); };
    el.querySelector("#dem").onchange = (e) => { st.demarche = e.target.value; render(); };
    el.querySelector("#adv") && (el.querySelector("#adv").onchange = (e) => { st.advisor = e.target.value; st.time = null; render(); });
    el.querySelector("#prevM").onclick = () => { const t = new Date(); if (st.month > t) changeMonth(-1); };
    el.querySelector("#nextM").onclick = () => changeMonth(1);
    el.querySelector("#cal").onclick = (e) => { const b = e.target.closest("[data-d]"); if (b && !b.disabled) { st.date = b.dataset.d; st.time = null; render(); } };
    el.querySelector("#slots")?.addEventListener("click", (e) => { const b = e.target.closest("[data-h]"); if (b && !b.disabled) { st.time = b.dataset.h; render(); } });
    el.querySelectorAll("[data-f]").forEach(i => i.oninput = () => st[i.dataset.f] = i.value);
    el.querySelector("#book").onclick = () => {
      if (!st.date || !st.time) return toast("Choisissez une date et un créneau");
      if (!st.name.trim() || !/^\S+@\S+\.\S+$/.test(st.email.trim()) || !st.phone.trim()) return toast("Nom, e-mail et téléphone sont obligatoires");
      if (full(st.date, st.time, st.advisor)) { st.time = null; render(); return toast("Ce créneau n'est plus libre, choisissez-en un autre"); }
      const adv = st.advisor === "any" ? (ADVISORS.find(a => !taken(st.date, st.time, a.id)) || ADVISORS[0]).id : st.advisor;
      Store.addToCart({
        kind: "rdv",
        title: `Rendez-vous ${rdvType(st.type).label.toLowerCase()} – ${RDV_DURATIONS.find(d => d.id === st.dur).label.split(" – ")[0]}`,
        detail: `${fdate(st.date + "T12:00")} à ${st.time}`, price,
        rdv: { dur: st.dur, advisor: adv, demarche: st.demarche, date: st.date, time: st.time, name: st.name.trim(), email: st.email.trim(), phone: st.phone.trim(), msg: st.msg.trim() },
      });
      toast("Créneau ajouté au panier, finalisez le paiement"); location.hash = "#/panier";
    };
  }
  render();
  loadSlots();
};

/* ---------------- Entrée dans l'espace client ----------------
   Un seul écran côté client, sans mot de passe : e-mail seul si déjà enregistré,
   prénom, nom et e-mail la première fois.
   Les anciennes adresses #/compte/connexion, /inscription, /verification,
   /oubli et /nouveau-mdp arrivent toutes ici. */
/* Deux limites Supabase différentes, deux messages différents :
   - même e-mail : un lien toutes les 60 secondes ("only request this after N seconds") ;
   - plafond d'e-mails du projet ("email rate limit exceeded") : attendre une minute
     ne sert à rien, il faut utiliser le dernier lien reçu ou réessayer plus tard. */
function authError(err) {
  const m = String(err?.message || err || "");
  const after = m.match(/only request this after (\d+) seconds/i);
  if (after) return { wait: Number(after[1]) + 2, msg: `Un lien vient déjà d'être envoyé à cet e-mail. Regardez votre boîte e-mail, ou réessayez dans ${after[1]} secondes.` };
  if (/email rate limit|over_email_send_rate_limit/i.test(m)) return { wait: 300, msg: "Trop d'e-mails ont été envoyés en peu de temps. Utilisez le dernier lien reçu, il reste valable. Sinon, réessayez dans une heure." };
  if (/rate limit|too many|security purposes/i.test(m)) return { wait: 60, msg: "Trop de demandes en peu de temps. Regardez votre boîte e-mail, ou réessayez dans une minute." };
  if (/invalid.*email|email.*invalid|unable to validate email/i.test(m)) return { wait: 0, msg: "Cet e-mail ne semble pas valide." };
  if (/signups? not allowed|disabled/i.test(m)) return { wait: 0, msg: "L'entrée dans l'espace est momentanément fermée. Contactez-nous." };
  if (/network|fetch/i.test(m)) return { wait: 0, msg: "Connexion impossible. Vérifiez votre accès à Internet." };
  return { wait: 0, msg: "Envoi impossible pour le moment. Réessayez dans quelques minutes." };
}

/* Formulaire d'entrée partagé (Mon espace + écrire à un conseiller).
   Client déjà enregistré : e-mail seul, pré-rempli sur cet appareil.
   Première fois : prénom, nom et e-mail. Même e-mail = même compte. */
function magicFormHTML() {
  const known = Store.knownClient();
  return `<div class="seg" role="tablist" aria-label="Entrée dans mon espace" style="display:flex;gap:8px;margin-bottom:16px">
      <button type="button" class="btn ${known ? "btn-primary" : "btn-ghost"}" data-magic-mode="retour" style="flex:1">J'ai déjà un compte</button>
      <button type="button" class="btn ${known ? "btn-ghost" : "btn-primary"}" data-magic-mode="nouveau" style="flex:1">Première fois</button>
    </div>
    <p class="small muted" data-magic-hint style="margin:0 0 14px">${known ? `Bonjour${known.first ? " " + esc(known.first) : ""} : indiquez votre e-mail, nous vous envoyons un lien. Vous retrouverez vos conversations et vos documents.` : "Indiquez votre prénom, votre nom et votre e-mail. Nous vous envoyons un lien pour entrer dans votre espace."}</p>
    <div class="grid-2" data-magic-names ${known ? "hidden" : ""}><div class="field"><label for="mFirst">Votre prénom</label><input id="mFirst" autocomplete="given-name"></div>
    <div class="field"><label for="mLast">Votre nom</label><input id="mLast" autocomplete="family-name"></div></div>
    <div class="field"><label for="mEmail">Votre e-mail</label><input id="mEmail" type="email" autocomplete="email" value="${known ? esc(known.email) : ""}" required></div>
    <label class="check small"><input type="checkbox" id="mCgv"> <span>J'accepte les <a href="#/mentions">conditions générales et la politique de confidentialité</a>.</span></label>
    <button type="submit" class="btn btn-primary magic-submit" style="width:100%;margin-top:16px">${known ? "Connexion" : ico("mail") + " Recevoir mon lien de connexion"}</button>
    <p class="small muted" style="margin:12px 0 0">Pas de mot de passe. Nous vous envoyons un e-mail, vous cliquez sur le bouton, et vous êtes dans votre espace.</p>
    <div id="magicDone"></div>`;
}
function wireMagicForm(el, next) {
  let mode = Store.knownClient() ? "retour" : "nouveau";
  let sending = false;
  /* Dernier envoi gardé sur l'appareil : recharger la page ne renvoie pas un lien,
     et le bouton reste bloqué le temps que Supabase accepte un nouvel envoi. */
  let cooldownUntil = 0;
  try {
    const last = JSON.parse(localStorage.getItem("pd_magic_last") || "null");
    if (last?.at) cooldownUntil = Math.max(0, last.at + 60000);
  } catch {}
  const names = el.querySelector("[data-magic-names]"), hint = el.querySelector("[data-magic-hint]");
  const submitBtn = () => el.querySelector(".magic-submit");
  const waitLeft = () => Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
  function refreshBtn() {
    const btn = submitBtn(); if (!btn) return;
    const left = waitLeft();
    btn.disabled = sending || left > 0;
    btn.innerHTML = sending ? "Envoi en cours…"
      : left > 0 ? `Réessayer dans ${left >= 60 ? Math.ceil(left / 60) + " min" : left + " s"}`
      : mode === "retour" ? "Connexion" : ico("mail") + " Recevoir mon lien de connexion";
  }
  const timer = setInterval(() => { if (!el.isConnected) return clearInterval(timer); if (waitLeft() > 0 || sending) refreshBtn(); }, 1000);
  const setMode = (m) => {
    mode = m;
    names.hidden = m === "retour";
    hint.textContent = m === "retour"
      ? "Indiquez votre e-mail, nous vous envoyons un lien. Vous retrouverez vos conversations et vos documents."
      : "Indiquez votre prénom, votre nom et votre e-mail. Nous vous envoyons un lien pour entrer dans votre espace.";
    el.querySelectorAll("[data-magic-mode]").forEach(b => {
      const on = b.dataset.magicMode === m;
      b.classList.toggle("btn-primary", on); b.classList.toggle("btn-ghost", !on);
    });
    refreshBtn();
  };
  el.querySelectorAll("[data-magic-mode]").forEach(b => b.onclick = () => setMode(b.dataset.magicMode));
  refreshBtn();
  const form = el.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (sending) return; // un seul envoi par clic, jamais de double demande
    const left = waitLeft();
    if (left > 0) return toast(`Un lien vient déjà d'être envoyé. Regardez votre boîte e-mail, ou réessayez dans ${left} secondes.`);
    const email = el.querySelector("#mEmail").value.trim().toLowerCase();
    const first = mode === "nouveau" ? el.querySelector("#mFirst").value.trim() : "";
    const last = mode === "nouveau" ? el.querySelector("#mLast").value.trim() : "";
    if (mode === "nouveau" && (!first || !last)) return toast("Indiquez votre prénom et votre nom");
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast("Cet e-mail ne semble pas valide");
    if (!el.querySelector("#mCgv").checked) return toast("Acceptez les conditions pour continuer");
    sending = true; refreshBtn();
    let r;
    try { r = await Store.magicLink({ first, last, email, next: next || "compte" }); }
    catch (err) { r = { ok: false, error: err }; }
    sending = false;
    if (!r.ok) {
      const info = authError(r.error);
      if (info.wait > 0) cooldownUntil = Date.now() + info.wait * 1000;
      refreshBtn();
      el.querySelector("#magicDone").innerHTML = `<div class="notice" style="margin-top:14px">${ico("mail")}<p>${esc(info.msg)}</p></div>`;
      return toast(info.msg);
    }
    cooldownUntil = Date.now() + 60000;
    try { localStorage.setItem("pd_magic_last", JSON.stringify({ email, at: Date.now() })); } catch {}
    refreshBtn();
    el.querySelector("#magicDone").innerHTML = `<div class="notice" style="margin-top:14px">${ico("mail-check")}<p><strong>Regardez votre e-mail.</strong> Nous avons envoyé un lien à ${esc(email)}. Cliquez sur le bouton dans l'e-mail pour entrer dans votre espace. Pensez aux courriers indésirables. Inutile de redemander un lien tout de suite : celui-ci reste valable.</p></div>`;
  };
}


function authView(el, _tab, query) {
  const next = query?.get("next") || "";
  const known = Store.knownClient();
  el.innerHTML = pageHead({ title: "Mon espace", sub: known ? "Vous avez déjà un compte : indiquez votre e-mail pour recevoir votre lien de connexion." : "Entrez dans votre espace pour échanger avec votre conseiller et recevoir votre dossier." }) + `<div class="page-body"><div class="auth">
      <form class="card" id="fMagic" novalidate>${magicFormHTML()}</form>
    </div></div>`;
  wireMagicForm(el, next || "compte");
}

/* ---------------- Espace client ---------------- */
const accFileSize = (n) => n >= 1048576 ? (n / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " Mo" : Math.max(1, Math.round((n || 0) / 1024)) + " Ko";
const accOrderRef = (id) => String(id).slice(0, 8).toUpperCase();


/* Conversations + documents envoyés par le conseiller : bien visibles dans l'espace.
   Nouveau = message du conseiller pas encore lu (client_seen_at de la conversation). */
async function accData(me) {
  const { data: chats } = await sb.from("chats").select("id, topic, status, updated_at, client_seen_at").eq("client", me.id).order("updated_at", { ascending: false });
  const list = chats || [];
  let msgs = [];
  if (list.length) {
    const { data } = await sb.from("chat_messages").select("id, chat_id, body, attachment, doc_state, created_at")
      .in("chat_id", list.map(c => c.id)).eq("from_staff", true).order("created_at", { ascending: false }).limit(300);
    msgs = data || [];
  }
  const seen = Object.fromEntries(list.map(c => [c.id, c.client_seen_at]));
  const topic = Object.fromEntries(list.map(c => [c.id, c.topic]));
  const isNew = (m) => !seen[m.chat_id] || new Date(m.created_at) > new Date(seen[m.chat_id]);
  const docs = msgs.filter(m => m.attachment?.path && !m.doc_state).map(m => ({ ...m, topic: topic[m.chat_id] || "", nouveau: isNew(m) }));
  return { chats: list, msgs, docs, newMsgs: msgs.filter(isNew).length, newDocs: docs.filter(d => d.nouveau).length };
}
async function accResume(el, me) {
  try {
    const d = await accData(me);
    if (!el.isConnected) return;
    const set = (sel, txt) => { const n = el.querySelector(sel); if (n) n.textContent = txt; };
    set('[data-acc-info="chat"]', d.chats.length ? `${d.chats.length} conversation${d.chats.length > 1 ? "s" : ""}` : "Écrire à mon conseiller");
    set('[data-acc-info="documents"]', d.docs.length ? `${d.docs.length} document${d.docs.length > 1 ? "s" : ""} reçu${d.docs.length > 1 ? "s" : ""}` : "Aucun document pour l'instant");
    const show = (key, n, one, many) => {
      const b = el.querySelector(`[data-acc-new="${key}"]`);
      if (b) { b.hidden = !n; b.textContent = n > 1 ? `${n} ${many}` : one; }
      const dot = el.querySelector(`[data-acc-dot="${key}"]`);
      if (dot) { dot.hidden = !n; dot.textContent = n > 9 ? "9+" : n ? String(n) : ""; }
    };
    show("chat", d.newMsgs, "Nouveau message", "nouveaux messages");
    show("documents", d.newDocs, "Nouveau document", "nouveaux documents");
  } catch (e) { console.error(e); }
}
async function accOpenDoc(path, name, download) {
  const { data } = await sb.storage.from("chat").createSignedUrl(path, 3600);
  if (!data?.signedUrl) return toast("Document introuvable, réessayez");
  if (!download) { window.open(data.signedUrl, "_blank", "noopener"); return; }
  try {
    const blob = await (await fetch(data.signedUrl)).blob(), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name || "document.pdf";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Document enregistré dans vos téléchargements");
  } catch { window.open(data.signedUrl, "_blank", "noopener"); }
}

Views.compte = (el, [tab], query) => {
  const me = Store.me();
  if (!me) return authView(el, tab, query);
  if (["inscription", "verification", "oubli", "connexion", "nouveau-mdp"].includes(tab)) { location.hash = "#/compte"; return; }
  tab = tab || "dossiers";
  const mine = (arr) => arr.filter(x => x.client === me.id);
  const tabs = PAID_OFFERS
    ? { dossiers: ico("folder") + " Mes dossiers", chat: ico("message-circle") + " Mes conversations", documents: ico("folder-open") + " Mes documents", courriers: ico("mail") + " Mes courriers", rdv: ico("calendar-days") + " Mes rendez-vous", factures: ico("receipt") + " Factures", profil: ico("user-round") + " Mon profil" }
    : { chat: ico("message-circle") + " Mes conversations", documents: ico("folder-open") + " Mes documents", courriers: ico("mail") + " Mes courriers", profil: ico("user-round") + " Mon profil" };
  if (!PAID_OFFERS && !mine(Store.s.letters).length) delete tabs.courriers; // les courriers se font maintenant avec un conseiller
  if (!PAID_OFFERS && (tab === "dossiers" || !tabs[tab])) tab = "chat";
  el.innerHTML = pageHead({ title: "Bonjour " + esc(me.first || me.name), sub: "Vos conversations, vos documents et votre profil sont ici." }) + `<div class="page-body">${Store.isStaff() ? `<div class="notice info" style="margin-bottom:20px">${ico("shield-check")}<p>Ceci est un compte de l'équipe. Les demandes des clients se traitent dans <a href="conseiller/"><strong>l'espace conseiller</strong></a>.</p></div>` : ""}
    <div class="acc-resume" id="accResume" aria-live="polite">
      <a class="card acc-card" href="#/compte/chat"><span class="acc-ico">${ico("message-circle")}</span><strong>Mes conversations</strong><span class="small muted" data-acc-info="chat">Écrire à mon conseiller</span><span class="acc-new" data-acc-new="chat" hidden>Nouveau message</span></a>
      <a class="card acc-card" href="#/compte/documents"><span class="acc-ico">${ico("folder-open")}</span><strong>Mes documents</strong><span class="small muted" data-acc-info="documents">Documents de mon conseiller</span><span class="acc-new" data-acc-new="documents" hidden>Nouveau document</span></a>
      <a class="card acc-card" href="#/compte/profil"><span class="acc-ico">${ico("user-round")}</span><strong>Mon profil</strong><span class="small muted">${esc(me.email)}</span></a>
    </div>
    <div class="with-side">
    <nav class="side-nav">${Object.entries(tabs).map(([k, v]) => `<button class="${k === tab ? "active" : ""}" data-tab="${k}">${v}<span class="nav-dot" data-acc-dot="${k}" hidden></span></button>`).join("")}<button data-logout>${ico("log-out")} Déconnexion</button></nav>
    <section id="pane"></section></div></div>`;
  accResume(el, me);
  el.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => location.hash = "#/compte/" + b.dataset.tab);
  el.querySelector("[data-logout]").onclick = async () => { try { await Store.logout(); } catch (e) { console.error(e); } location.hash = "#/"; };
  const pane = el.querySelector("#pane");

  if (tab === "chat") { Chat.mount(pane, null, { embedded: true }); return; }

  if (tab === "dossiers") {
    const ds = mine(Store.s.dossiers);
    pane.innerHTML = ds.length ? ds.slice().reverse().map(d => {
      const dem = demOf(d.demarche);
      const msg = (d.messages || []).filter(x => x.from === "conseiller").slice(-1)[0];
      return `<div class="card" style="margin-bottom:16px">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><h3>${esc(d.title)}</h3><span class="muted small">Dossier ${esc(d.ref)} · ouvert le ${fdate(d.created)}</span></div><div>${badge(d.status)}</div></div>
        ${msg ? `<div class="notice info" style="margin-top:12px">${ico("message-square")}<p><strong>Message du conseiller</strong> <span class="small muted">(${fdate(msg.at)})</span><br>${esc(msg.text)}</p></div>` : ""}
        ${dem ? `<details style="margin-top:12px"><summary class="small"><strong>Pièces attendues (${dem.docs.length})</strong></summary><ul class="small">${dem.docs.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
        <div style="margin-top:12px"><label class="small" for="up-${d.id}">Envoyer des documents (PDF, JPG, PNG · 15 Mo maximum par fichier)</label><input id="up-${d.id}" type="file" multiple accept=".pdf,.jpg,.jpeg,.png" data-up="${d.id}">
          <p class="small muted" data-upmsg="${d.id}" style="margin:6px 0 0" aria-live="polite"></p></div>
        ${d.files.length ? `<p class="small" style="margin:10px 0 4px"><strong>Documents envoyés (${d.files.length})</strong></p><ul class="small" style="margin-top:0">${d.files.map(f => `<li>${ico("paperclip")} ${esc(f.name)} <span class="muted">(${accFileSize(f.size)}, ${fdate(f.date)})</span></li>`).join("")}</ul>` : ""}
      </div>`;
    }).join("") : `<div class="card empty">Aucun dossier pour l'instant.<br><br><a class="btn btn-primary" href="#/">Commencer une démarche</a></div>`;
    pane.querySelectorAll("[data-up]").forEach(i => i.onchange = async () => {
      if (!i.files.length) return;
      const info = pane.querySelector(`[data-upmsg="${i.dataset.up}"]`);
      i.disabled = true; if (info) info.textContent = "Envoi en cours…";
      let refused;
      try { refused = await Store.uploadFiles(i.dataset.up, Array.from(i.files)); }
      catch (e) { i.disabled = false; if (info) info.textContent = ""; return toast(e.message || "Envoi impossible, réessayez"); }
      toast(refused.length ? `Non envoyé (plus de 15 Mo ou erreur) : ${refused.join(", ")}` : "Documents envoyés à votre conseiller");
      Views.compte(el, [tab]);
    });
  }

  if (tab === "documents") {
    pane.innerHTML = `<div class="card"><h2>${ico("folder-open")} Mes documents</h2>
      <p class="muted">Les documents envoyés par votre conseiller sont ici. Touchez « Ouvrir » pour les voir, « Télécharger » pour les garder.</p>
      <div id="accDocs"><p class="muted">Chargement…</p></div></div>`;
    accData(me).then(d => {
      const box = pane.querySelector("#accDocs"); if (!box) return;
      const letters = mine(Store.s.letters).filter(l => l.html);
      if (!d.docs.length && !letters.length) {
        box.innerHTML = `<div class="notice info">${ico("folder-open")}<p><strong>Aucun document pour l'instant.</strong><br>Quand votre conseiller vous en enverra un, il apparaîtra ici, avec une pastille rouge « Nouveau document ».</p></div>
          <div class="btn-row" style="margin-top:14px"><a class="btn btn-primary" href="#/compte/chat">${ico("message-circle")} Aller à ma conversation</a></div>`;
        return;
      }
      box.innerHTML = `<ul class="acc-docs">${d.docs.map(m => `<li class="${m.nouveau ? "is-new" : ""}">
          <span class="acc-doc-ico">${ico(/image\//.test(m.attachment.mime || "") ? "image" : "file-text")}</span>
          <span class="acc-doc-txt"><strong>${esc(m.attachment.name || "Document")}</strong>
          <span class="small muted">Envoyé par votre conseiller · ${fdate(m.created_at)}${m.attachment.size ? " · " + accFileSize(m.attachment.size) : ""}${m.topic ? "<br>" + esc(m.topic) : ""}</span>
          ${m.nouveau ? `<span class="acc-new">Nouveau document</span>` : ""}</span>
          <span class="acc-doc-acts">
            <button type="button" class="btn btn-primary btn-sm" data-acc-open="${esc(m.attachment.path)}" data-name="${esc(m.attachment.name || "document")}">${ico("eye")} Ouvrir</button>
            <button type="button" class="btn btn-ghost btn-sm" data-acc-dl="${esc(m.attachment.path)}" data-name="${esc(m.attachment.name || "document")}">${ico("download")} Télécharger</button>
            <a class="btn btn-ghost btn-sm" href="#/chat/${esc(m.chat_id)}">${ico("message-circle")} Conversation</a>
          </span></li>`).join("")}
        ${letters.slice().reverse().map(l => `<li><span class="acc-doc-ico">${ico("mail")}</span>
          <span class="acc-doc-txt"><strong>Courrier du ${fdate(l.created)}</strong><span class="small muted">${esc(l.dest?.nom || "")}</span></span>
          <span class="acc-doc-acts"><a class="btn btn-primary btn-sm" href="#/compte/courriers">${ico("eye")} Ouvrir</a></span></li>`).join("")}
      </ul>`;
      box.querySelectorAll("[data-acc-open]").forEach(b => b.onclick = () => accOpenDoc(b.dataset.accOpen, b.dataset.name, false));
      box.querySelectorAll("[data-acc-dl]").forEach(b => b.onclick = () => accOpenDoc(b.dataset.accDl, b.dataset.name, true));
    }).catch(e => { console.error(e); const box = pane.querySelector("#accDocs"); if (box) box.innerHTML = `<p class="muted">Documents introuvables pour le moment. Réessayez dans un instant.</p>`; });
  }
  if (tab === "courriers") {
    const ls = mine(Store.s.letters);
    pane.innerHTML = (ls.length ? `<div class="card table-wrap" style="padding:0"><table><thead><tr><th>Date</th><th>Destinataire</th><th>Envoi</th><th>Statut</th><th></th></tr></thead><tbody>
      ${ls.slice().reverse().map(l => `<tr><td>${fdate(l.created)}</td><td>${esc(l.dest?.nom || "")}</td><td>${l.kind === "redaction" ? "Rédaction · " : ""}${esc(letterMode(l.mode).label)}${l.tracking ? `<br><span class="small muted">N° ${esc(l.tracking)}</span>` : ""}</td><td>${badge(l.status)}</td><td>${l.html ? `<button class="btn btn-ghost btn-sm" data-view="${l.id}">Voir</button>` : ""}</td></tr>`).join("")}</tbody></table></div><div id="lv" style="margin-top:20px"></div>`
      : `<div class="card empty">Aucun courrier.</div>`);
    pane.querySelectorAll("[data-view]").forEach(b => b.onclick = () => {
      const l = ls.find(x => String(x.id) === b.dataset.view);
      // html : courrier généré par le site lui-même (letters.js), affiché tel quel
      pane.querySelector("#lv").innerHTML = (l?.html || "") + `<button class="btn btn-ghost" style="margin-top:10px" onclick="window.print()">${ico("printer")} Imprimer</button>`;
      pane.querySelector("#lv").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  if (tab === "rdv") {
    const rs = mine(Store.s.rdvs);
    pane.innerHTML = `<div class="btn-row" style="margin-bottom:14px"><a class="btn btn-primary" href="#/rdv">Nouveau rendez-vous</a></div>` + (rs.length ? rs.slice().reverse().map(r => `<div class="card" style="margin-bottom:12px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
      <div><strong>${fdate(r.date + "T12:00", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} à ${esc(r.time)}</strong><br>
      <span class="small muted">${rdvType(r.type).label} · ${esc(RDV_DURATIONS.find(d => d.id === String(r.dur))?.label || "")} · ${esc(ADVISORS.find(a => a.id === r.advisor)?.name || "")}</span></div>
      <div style="text-align:right">${badge(r.status)}${r.status === "confirmé" && new Date(r.date + "T" + r.time) - new Date() > 864e5 ? `<br><button class="btn btn-danger btn-sm" style="margin-top:8px" data-cancel="${r.id}">Annuler</button>` : ""}</div></div>`).join("")
      : `<div class="card empty">Aucun rendez-vous.</div>`);
    pane.querySelectorAll("[data-cancel]").forEach(b => b.onclick = async () => {
      if (!confirm("Annuler ce rendez-vous ?")) return;
      b.disabled = true;
      try { await Store.setRdv(b.dataset.cancel, { status: "annulé" }); toast("Rendez-vous annulé"); Views.compte(el, [tab]); }
      catch (e) { b.disabled = false; toast(e.message); }
    });
  }
  if (tab === "factures") {
    const os = mine(Store.s.orders);
    pane.innerHTML = os.length ? `<div class="card table-wrap" style="padding:0"><table><thead><tr><th>Référence</th><th>Date</th><th>Détail</th><th>Montant</th><th></th></tr></thead><tbody>
      ${os.slice().reverse().map(o => `<tr><td>${accOrderRef(o.id)}</td><td>${fdate(o.date)}</td><td class="small">${o.items.map(i => esc(i.title)).join("<br>")}</td><td><strong>${euro(o.total)}</strong></td><td><button class="btn btn-ghost btn-sm" data-inv="${o.id}">Facture</button></td></tr>`).join("")}</tbody></table></div><div id="inv"></div>`
      : `<div class="card empty">Aucune facture.</div>`;
    pane.querySelectorAll("[data-inv]").forEach(b => b.onclick = () => {
      const o = os.find(x => String(x.id) === b.dataset.inv);
      pane.querySelector("#inv").innerHTML = `<div class="card printable" style="margin-top:20px"><h2>Facture ${accOrderRef(o.id)}</h2>
        <p class="small">${esc(BRAND.name)} – ${esc(BRAND.address)} – SIRET ${esc(BRAND.siret)}<br>Client : ${esc(me.name)} – ${esc(me.email)}<br>Date : ${fdate(o.date)} · Paiement : ${esc(o.payment)}</p>
        <table><tbody>${o.items.map(i => `<tr><td>${esc(i.title)}</td><td>${euro(i.price)}</td></tr>`).join("")}
        <tr><td>Total HT</td><td>${euro(o.total / 1.2)}</td></tr><tr><td>TVA 20 %</td><td>${euro(o.total - o.total / 1.2)}</td></tr><tr class="total-row"><td>Total TTC</td><td>${euro(o.total)}</td></tr></tbody></table>
        <button class="btn btn-ghost" style="margin-top:12px" onclick="window.print()">${ico("printer")} Imprimer / PDF</button></div>`;
    });
  }
  if (tab === "profil") {
    const a = me.address && typeof me.address === "object" ? me.address : { street: me.address || "" };
    pane.innerHTML = `<div class="card" style="max-width:640px"><form id="fp" novalidate>
      <dl class="recap" style="margin-bottom:18px">
        <dt>Prénom et nom</dt><dd>${esc(me.name)}</dd>
        ${me.birth ? `<dt>Date de naissance</dt><dd>${fdate(me.birth + "T12:00")}</dd>` : ""}
        <dt>E-mail</dt><dd>${esc(me.email)} ${me.verified ? `<span class="badge ok">${ico("check")} validé</span>` : ""}</dd>
      </dl>
      <p class="small muted" style="margin-top:-8px">Pour modifier votre nom, votre date de naissance ou votre e-mail, contactez-nous : ce sont vos informations d'identité.</p>
      <div class="field"><label for="pfPhone">Téléphone</label><input id="pfPhone" name="phone" type="tel" autocomplete="tel" value="${esc(me.phone)}"></div>
      <fieldset class="field" style="border:0;padding:0;margin:0 0 4px"><legend style="font-weight:600;margin-bottom:8px">Adresse postale</legend>
        <div class="field"><label for="pfStreet">Numéro et rue</label><input id="pfStreet" name="street" autocomplete="address-line1" value="${esc(a.street)}"></div>
        <div class="field"><label for="pfExtra">Complément (bâtiment, étage…) – facultatif</label><input id="pfExtra" name="extra" autocomplete="address-line2" value="${esc(a.extra)}"></div>
        <div class="grid-2"><div class="field"><label for="pfZip">Code postal</label><input id="pfZip" name="zip" inputmode="numeric" autocomplete="postal-code" maxlength="5" value="${esc(a.zip)}"></div>
        <div class="field"><label for="pfCity">Ville</label><input id="pfCity" name="city" autocomplete="address-level2" value="${esc(a.city)}"></div></div>
      </fieldset>
      <div class="field"><label for="pfType">Type de compte</label><select id="pfType" name="type"><option value="particulier" ${me.type === "particulier" ? "selected" : ""}>Particulier</option><option value="entreprise" ${me.type === "entreprise" ? "selected" : ""}>Entreprise</option></select></div>
      <div class="field"><label for="pfLang">Langue des réponses de votre conseiller</label><select id="pfLang" name="lang">${LANGUES_CLIENT.map(l => `<option value="${l.id}" ${l.id === (me.lang || "FR") ? "selected" : ""} lang="${l.id.toLowerCase()}">${esc(l.nom)}</option>`).join("")}</select>
        <p class="small muted" style="margin:6px 0 0">Votre conseiller vous écrit en français : ses messages sont traduits automatiquement dans cette langue.</p></div>
      <button class="btn btn-primary">Enregistrer</button></form></div>`;
    pane.querySelector("#fp").onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const phone = f.phone.trim();
      if (phone && Store.normPhone(phone).length < 9) return toast("Indiquez un numéro de téléphone valide");
      const zip = f.zip.trim();
      if (zip && !/^\d{5}$/.test(zip)) return toast("Le code postal contient 5 chiffres");
      const address = { street: f.street.trim(), extra: f.extra.trim(), zip, city: f.city.trim() };
      const btn = e.target.querySelector("button.btn-primary");
      btn.disabled = true;
      try { if (typeof I18n !== "undefined" && I18n.actif) I18n.set(f.lang, { compte: false }); await Store.updateMe({ phone, address, type: f.type, lang: f.lang }); toast("Profil enregistré"); }
      catch (err) { toast(err.message); }
      finally { btn.disabled = false; }
    };
  }
};
