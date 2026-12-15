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

/* ---------------- Connexion / création de compte ----------------
   #/compte              → se connecter
   #/compte/inscription  → créer un compte
   #/compte/verification → valider l'e-mail (lien reçu, ou code à 6 chiffres)
   #/compte/oubli        → mot de passe oublié (envoi d'un lien)
   #/compte/nouveau-mdp  → choisir un nouveau mot de passe (après le lien)
   ?next=panier          → page où revenir après connexion */

/* Messages d'erreur Supabase traduits en français simple */
function authError(err) {
  const m = String(err?.message || err || "");
  if (/rate limit|too many|only request this after|security purposes/i.test(m)) return "Trop de demandes en peu de temps. Patientez une minute puis réessayez.";
  if (/password.*(at least|short|weak|characters)|weak password/i.test(m)) return "Ce mot de passe est trop simple. Choisissez-en un plus long, avec chiffres et lettres.";
  if (/invalid.*email|email.*invalid|unable to validate email/i.test(m)) return "Cet e-mail ne semble pas valide.";
  if (/already registered|already exists/i.test(m)) return "Un compte existe déjà avec cet e-mail.";
  if (/signups? not allowed|disabled/i.test(m)) return "La création de compte est momentanément fermée. Contactez-nous.";
  if (/network|fetch/i.test(m)) return "Connexion impossible. Vérifiez votre accès à Internet.";
  return "Une erreur est survenue. Réessayez dans un instant.";
}

function authView(el, tab, query) {
  if (query?.get("next")) sessionStorage.setItem("pd_next", query.get("next"));
  const done = () => { const n = sessionStorage.getItem("pd_next"); sessionStorage.removeItem("pd_next"); location.hash = n ? "#/" + n : "#/compte"; };
  const pending = () => sessionStorage.getItem("pd_pending") || "";
  const head = (title, sub) => pageHead({ title, sub });
  const wrap = (inner) => `<div class="page-body"><div class="auth">${inner}</div></div>`;
  const busy = (btn, on, label) => { if (!btn) return; btn.disabled = on; if (label) btn.textContent = label; };

  /* --- Se connecter --- */
  if (!tab || tab === "connexion") {
    el.innerHTML = head("Se connecter", "Accédez à vos dossiers, courriers et rendez-vous.") + wrap(`
      <form class="card" id="fLogin" novalidate>
        <div class="field"><label for="lEmail">E-mail</label><input id="lEmail" type="email" autocomplete="email" required></div>
        <div class="field"><label for="lPw">Mot de passe</label><input id="lPw" type="password" autocomplete="current-password" required></div>
        <div id="unv"></div>
        <button class="btn btn-primary" style="width:100%">Se connecter</button>
        <p class="small" style="margin:12px 0 0;text-align:center"><a href="#/compte/oubli">Mot de passe oublié ?</a></p>
      </form>
      <div class="auth-switch"><p>Vous n'avez pas encore de compte ?</p><a class="btn btn-ghost" href="#/compte/inscription">${ico("user-plus")} Créer un compte</a></div>`);
    el.querySelector("#fLogin").onsubmit = async (e) => {
      e.preventDefault();
      const email = el.querySelector("#lEmail").value.trim().toLowerCase(), pw = el.querySelector("#lPw").value;
      if (!email || !pw) return toast("Indiquez votre e-mail et votre mot de passe");
      const btn = e.target.querySelector("button.btn-primary");
      busy(btn, true);
      let r;
      try { r = await Store.signIn(email, pw); } catch (err) { busy(btn, false); return toast(authError(err)); }
      busy(btn, false);
      if (r.ok) { toast("Bienvenue " + (r.user?.first || r.user?.name || "")); return done(); }
      if (r.reason === "unverified") {
        sessionStorage.setItem("pd_pending", email);
        el.querySelector("#unv").innerHTML = `<div class="notice warn" style="margin-bottom:14px">${ico("mail-warning")}<div><p><strong>Votre e-mail n'est pas encore validé.</strong></p>
          <p class="small" style="margin-top:4px">Ouvrez l'e-mail que nous vous avons envoyé et cliquez sur le lien qu'il contient. Pensez à regarder dans les courriers indésirables.</p>
          <div class="btn-row" style="margin-top:10px"><button type="button" class="btn btn-primary btn-sm" id="unvResend">Renvoyer l'e-mail</button><a class="btn btn-ghost btn-sm" href="#/compte/verification">J'ai reçu un code</a></div></div></div>`;
        el.querySelector("#unvResend").onclick = async () => {
          const ok = await Store.resendConfirmation(email);
          toast(ok ? "E-mail renvoyé à " + email : "Envoi impossible pour le moment. Patientez une minute puis réessayez.");
          if (ok) location.hash = "#/compte/verification";
        };
        return;
      }
      toast("E-mail ou mot de passe incorrect");
    };
    return;
  }

  /* --- Créer un compte --- */
  if (tab === "inscription") {
    el.innerHTML = head("Créer un compte", "Votre nom, votre e-mail et un mot de passe : c'est tout. Un e-mail de validation vous est ensuite envoyé.") + wrap(`
      <form class="card" id="fReg" novalidate>
        <div class="grid-2"><div class="field"><label for="rFirst">Prénom</label><input id="rFirst" autocomplete="given-name" required></div>
        <div class="field"><label for="rLast">Nom</label><input id="rLast" autocomplete="family-name" required></div></div>
        <div class="field"><label for="rEmail">E-mail</label><input id="rEmail" type="email" autocomplete="email" required></div>
        <div class="grid-2"><div class="field"><label for="rPw">Mot de passe</label><input id="rPw" type="password" autocomplete="new-password" minlength="8" required>
          <p class="small muted" style="margin:6px 0 0">8 caractères minimum.</p></div>
        <div class="field"><label for="rPw2">Confirmer le mot de passe</label><input id="rPw2" type="password" autocomplete="new-password" required></div></div>
        <label class="check small"><input type="checkbox" id="rCgv"> <span>J'accepte les <a href="#/mentions">conditions générales et la politique de confidentialité</a>.</span></label>
        <div id="dup"></div>
        <button class="btn btn-primary" style="width:100%;margin-top:16px">Créer mon compte</button>
      </form>
      <div class="auth-switch"><p>Vous avez déjà un compte ?</p><a class="btn btn-ghost" href="#/compte">${ico("log-in")} Se connecter</a></div>`);
    const dup = el.querySelector("#dup");
    const showDup = (field) => {
      const why = { email: "Un compte existe déjà avec cet e-mail.", phone: "Un compte existe déjà avec ce numéro de téléphone.", identity: "Un compte existe déjà à ce nom, avec cette date de naissance." }[field] || "Un compte existe déjà.";
      dup.innerHTML = `<div class="notice dup-notice">${ico("user-check")}<div><p><strong>${why}</strong></p>
        <p class="small" style="margin-top:4px">Pour protéger vos dossiers, une même personne ne peut avoir qu'un seul compte. Connectez-vous, ou récupérez l'accès avec « Mot de passe oublié ».</p>
        <div class="btn-row" style="margin-top:10px"><a class="btn btn-primary btn-sm" href="#/compte">Se connecter</a><a class="btn btn-ghost btn-sm" href="#/compte/oubli">Mot de passe oublié</a><a class="btn btn-ghost btn-sm" href="#/rdv">Nous contacter</a></div></div></div>`;
      dup.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    el.querySelector("#fReg").onsubmit = async (e) => {
      e.preventDefault();
      const v = (id) => el.querySelector(id).value.trim();
      const d = { first: v("#rFirst"), last: v("#rLast"), birth: "", email: v("#rEmail").toLowerCase(), phone: "", pw: el.querySelector("#rPw").value };
      dup.innerHTML = "";
      if (!d.first || !d.last) return toast("Indiquez votre prénom et votre nom");
      if (!/^\S+@\S+\.\S+$/.test(d.email)) return toast("Cet e-mail ne semble pas valide");
      if (d.pw.length < 8) return toast("Le mot de passe doit faire au moins 8 caractères");
      if (d.pw !== el.querySelector("#rPw2").value) return toast("Les deux mots de passe ne sont pas identiques");
      if (!el.querySelector("#rCgv").checked) return toast("Acceptez les conditions pour continuer");
      const btn = e.target.querySelector("button.btn-primary");
      busy(btn, true, "Création en cours…");
      try {
        const found = await Store.checkDuplicate({ email: d.email, phone: "", first: d.first, last: d.last, birth: null });
        if (found) return showDup(found);
        const r = await Store.signUp(d);
        if (r.duplicate) return showDup(r.duplicate);
        if (!r.ok) return toast(authError(r.error));
        sessionStorage.setItem("pd_pending", d.email);
        location.hash = "#/compte/verification";
      } catch (err) {
        toast(err instanceof TypeError || !err?.message ? authError(err) : err.message);
      } finally { busy(btn, false, "Créer mon compte"); }
    };
    return;
  }

  /* --- Valider l'e-mail --- */
  if (tab === "verification") {
    const email = pending();
    if (!email) { location.hash = "#/compte"; return; }
    el.innerHTML = head("Validez votre e-mail", "") + wrap(`
      <div class="card">
        <p>${ico("mail-check")} Nous avons envoyé un e-mail à <strong>${esc(email)}</strong>.</p>
        <p>Ouvrez-le et cliquez sur le lien pour activer votre compte.</p>
        <p class="small muted">Vous ne le trouvez pas ? Regardez dans les courriers indésirables (spam), ou demandez un nouvel envoi.</p>
        <div class="btn-row" style="justify-content:space-between;margin-top:12px"><button type="button" class="btn btn-ghost btn-sm" id="resend">${ico("refresh-cw")} Renvoyer l'e-mail</button><a class="small" href="#/compte/inscription">Changer d'e-mail</a></div>
      </div>
      <form class="card" id="fCode" novalidate style="margin-top:16px">
        <div class="field"><label for="cCode">Vous avez reçu un code à 6 chiffres ? (facultatif)</label><input id="cCode" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="••••••"></div>
        <button class="btn btn-primary" style="width:100%">Valider avec ce code</button>
      </form>
      <div class="auth-switch"><a href="#/compte">${ico("arrow-left")} Retour à la connexion</a></div>`);
    el.querySelector("#resend").onclick = async (e) => {
      busy(e.currentTarget, true);
      const ok = await Store.resendConfirmation(email);
      busy(e.currentTarget, false);
      toast(ok ? "E-mail renvoyé à " + email : "Envoi impossible pour le moment. Patientez une minute puis réessayez.");
    };
    el.querySelector("#fCode").onsubmit = async (e) => {
      e.preventDefault();
      const code = el.querySelector("#cCode").value.replace(/\D/g, "");
      if (code.length !== 6) return toast("Le code contient 6 chiffres");
      const btn = e.target.querySelector("button.btn-primary");
      busy(btn, true);
      const ok = await Store.verifyCode(email, code);
      busy(btn, false);
      if (!ok) return toast("Code incorrect ou expiré");
      sessionStorage.removeItem("pd_pending");
      const me = Store.me();
      toast("Compte validé, bienvenue " + (me?.first || me?.name || ""));
      done();
    };
    return;
  }

  /* --- Mot de passe oublié --- */
  if (tab === "oubli") {
    el.innerHTML = head("Mot de passe oublié", "Nous vous envoyons un lien pour choisir un nouveau mot de passe.") + wrap(`
      <form class="card" id="fForgot" novalidate>
        <div class="field"><label for="fEmail">E-mail de votre compte</label><input id="fEmail" type="email" autocomplete="email" required></div>
        <div id="sent"></div>
        <button class="btn btn-primary" style="width:100%">Recevoir un lien</button>
      </form>
      <div class="auth-switch"><a href="#/compte">${ico("arrow-left")} Retour à la connexion</a></div>`);
    el.querySelector("#fForgot").onsubmit = async (e) => {
      e.preventDefault();
      const email = el.querySelector("#fEmail").value.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return toast("Cet e-mail ne semble pas valide");
      const btn = e.target.querySelector("button.btn-primary");
      busy(btn, true);
      try { await Store.sendReset(email); } catch (err) { console.error(err); }
      busy(btn, false);
      // Même message que le compte existe ou non, pour ne pas révéler qui est inscrit
      el.querySelector("#sent").innerHTML = `<div class="notice info" style="margin-bottom:14px">${ico("mail")}<p>Si un compte existe avec <strong>${esc(email)}</strong>, un e-mail vient d'être envoyé avec un lien. Cliquez dessus pour choisir un nouveau mot de passe.</p></div>`;
    };
    return;
  }

  /* --- Nouveau mot de passe (après le lien de l'e-mail) --- */
  if (tab === "nouveau-mdp") {
    el.innerHTML = head("Nouveau mot de passe", "Choisissez votre nouveau mot de passe.") + wrap(`
      <form class="card" id="fNew" novalidate>
        <div class="field"><label for="nPw">Nouveau mot de passe</label><input id="nPw" type="password" autocomplete="new-password" minlength="8" required><p class="small muted" style="margin:6px 0 0">8 caractères minimum.</p></div>
        <div class="field"><label for="nPw2">Confirmer le mot de passe</label><input id="nPw2" type="password" autocomplete="new-password" required></div>
        <button class="btn btn-primary" style="width:100%">Changer mon mot de passe</button>
      </form>`);
    el.querySelector("#fNew").onsubmit = async (e) => {
      e.preventDefault();
      const pw = el.querySelector("#nPw").value;
      if (pw.length < 8) return toast("Le mot de passe doit faire au moins 8 caractères");
      if (pw !== el.querySelector("#nPw2").value) return toast("Les deux mots de passe ne sont pas identiques");
      const btn = e.target.querySelector("button.btn-primary");
      busy(btn, true);
      const ok = await Store.setPassword(pw);
      busy(btn, false);
      if (!ok) return toast(Store.me() ? "Mot de passe non changé. Choisissez-en un plus long ou réessayez." : "Le lien a expiré. Refaites une demande « Mot de passe oublié ».");
      sessionStorage.removeItem("pd_recovery");
      toast("Mot de passe changé");
      location.hash = "#/compte";
    };
    return;
  }
  location.hash = "#/compte";
}

/* ---------------- Espace client ---------------- */
const accFileSize = (n) => n >= 1048576 ? (n / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " Mo" : Math.max(1, Math.round((n || 0) / 1024)) + " Ko";
const accOrderRef = (id) => String(id).slice(0, 8).toUpperCase();

Views.compte = (el, [tab], query) => {
  const me = Store.me();
  if (me && tab === "nouveau-mdp") return authView(el, tab, query);
  if (!me || ["inscription", "verification", "oubli", "connexion", "nouveau-mdp"].includes(tab)) { if (me) { location.hash = "#/compte"; return; } return authView(el, tab, query); }
  tab = tab || "dossiers";
  const mine = (arr) => arr.filter(x => x.client === me.id);
  const tabs = PAID_OFFERS
    ? { dossiers: ico("folder") + " Mes dossiers", courriers: ico("mail") + " Mes courriers", rdv: ico("calendar-days") + " Mes rendez-vous", factures: ico("receipt") + " Factures", profil: ico("user-round") + " Mon profil" }
    : { chat: ico("message-circle") + " Mes conversations", courriers: ico("mail") + " Mes courriers", profil: ico("user-round") + " Mon profil" };
  if (!PAID_OFFERS && !mine(Store.s.letters).length) delete tabs.courriers; // les courriers se font maintenant avec un conseiller
  if (!PAID_OFFERS && (tab === "dossiers" || !tabs[tab])) tab = "chat";
  el.innerHTML = pageHead({ title: "Bonjour " + esc(me.first || me.name) }) + `<div class="page-body">${Store.isStaff() ? `<div class="notice info" style="margin-bottom:20px">${ico("shield-check")}<p>Ceci est un compte de l'équipe. Les demandes des clients se traitent dans <a href="conseiller/"><strong>l'espace conseiller</strong></a>.</p></div>` : ""}<div class="with-side">
    <nav class="side-nav">${Object.entries(tabs).map(([k, v]) => `<button class="${k === tab ? "active" : ""}" data-tab="${k}">${v}</button>`).join("")}<button data-logout>${ico("log-out")} Déconnexion</button></nav>
    <section id="pane"></section></div></div>`;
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
    }).join("") : `<div class="card empty">Aucun dossier pour l'instant.<br><br><a class="btn btn-primary" href="#/demarches">Commencer une démarche</a></div>`;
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
