/* =========================================================
   Routeur (hash) et éléments communs.
   Routes : #/  #/demarches[/cat]  #/demarche/:id  #/outils[/:tool]
            #/courrier  #/rdv  #/entreprises  #/tarifs  #/panier
            #/compte[/:tab]  #/admin[/:tab]  #/mentions
   ========================================================= */
(function () {
  const app = document.getElementById("app");
  const routes = {
    "": Views.home, demarches: Views.demarches, demarche: Views.demarche, outils: Views.outils,
    courrier: Views.courrier, rdv: Views.rdv, entreprises: Views.entreprises, tarifs: Views.tarifs,
    panier: Views.panier, compte: Views.compte, admin: Views.admin, mentions: Views.mentions, avis: Views.avis, chat: Views.chat,
    avec: (el, p) => Choix.page(el, p[0]),
    traduction: (el, p) => Souhait.page(el, p[0]),
    cv: (el, p) => (typeof CvForm !== "undefined" ? CvForm.page(el, p[0]) : Views.notFound(el)),
  };
  const STAFF = ESPACE === "conseiller";
  if (STAFF) {
    // Espace conseiller : uniquement les écrans de l'équipe
    for (const k of Object.keys(routes)) if (k !== "admin") routes[k] = () => location.replace("#/admin/" + (PAID_OFFERS ? "dashboard" : "chat"));
    routes[""] = (el) => Views.admin(el, []);
  } else {
    // Site client : plus d'écran de l'équipe ; une ancienne adresse #/admin mène à l'espace conseiller
    routes.admin = () => location.replace("conseiller/");
  }
  /* Passage conseiller → site client (« Voir le site client ») : on pose un repère
     sur l'appareil pour pouvoir revenir. Côté client, le bouton « Retour conseiller »
     n'apparaît que si ce repère ou une session conseiller existe sur l'appareil :
     un vrai client ne le voit jamais. La session conseiller est conservée telle quelle. */
  if (STAFF) {
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest('a[href="../"], a.side-link');
      if (a) { try { localStorage.setItem("pd_retour_conseiller", "1"); } catch {} }
    }, true);
  } else {
    let retour = false;
    try { retour = !!localStorage.getItem("pd_retour_conseiller") || !!localStorage.getItem("pd-auth-conseiller"); } catch {}
    if (retour) {
      const b = document.createElement("a");
      b.className = "retour-conseiller";
      b.href = "conseiller/";
      b.innerHTML = '<i data-lucide="arrow-left"></i> Retour conseiller';
      b.setAttribute("aria-label", "Retour à l'espace conseiller");
      document.body.appendChild(b);
    }
  }
  // Site gratuit pour l'instant : les pages payantes renvoient ailleurs
  if (!PAID_OFFERS && !STAFF) {
    document.querySelectorAll("[data-paid]").forEach(n => n.hidden = true);
    const to = (h) => () => { location.replace(h); };
    Object.assign(routes, { rdv: to("#/chat"), panier: to("#/"), entreprises: to("#/") });
  }
  // Outils et courriers à l'administration : réservés à l'espace conseiller
  if (!STAFF) {
    const to = (h) => () => { location.replace(h); };
    Object.assign(routes, { outils: to("#/"), courrier: to("#/chat") });
  }

  let authReturn = false, authRedirectDone = false;
  const isAuthHash = () => /access_token=|type=(magiclink|recovery|signup|invite)/.test(location.hash);
  function magicDestination() {
    let next = "";
    try { next = localStorage.getItem("pd_magic_next") || ""; } catch {}
    if (!next) { try { if (localStorage.getItem("pd_chat_sujet")) next = "chat"; } catch {} }
    next = String(next).replace(/^#\/?/, "");
    if (!/^(compte|(chat|traduction)(\/[0-9a-f-]{36})?|panier|courrier|demarches|tarifs|avis|mentions)$/i.test(next)) next = "chat";
    try { localStorage.removeItem("pd_magic_next"); localStorage.removeItem("pd_magic_pending"); } catch {}
    return "#/" + next;
  }
  /* Retour du lien e-mail : le jeton peut arriver après #/chat dans les anciens liens.
     On le lit où qu'il soit, on nettoie l'adresse, puis la session est reconnue. */
  async function consumeAuthReturn() {
    if (!isAuthHash()) return;
    authReturn = true;
    if (typeof Place !== "undefined") Place.oublier(); // un lien de connexion concerne toujours son propre compte
    const h = location.hash;
    const at = h.indexOf("access_token=");
    const params = new URLSearchParams(at >= 0 ? h.slice(at) : h.replace(/^#/, ""));
    const access = params.get("access_token"), refresh = params.get("refresh_token");
    if (STAFF && params.get("type") === "recovery") { try { sessionStorage.setItem("pd_staff_recovery", "1"); } catch {} }
    // Lien de réinitialisation retombé sur le site client : on le renvoie à l'espace conseiller
    if (!STAFF && params.get("type") === "recovery") { location.replace("conseiller/" + h); return; }
    // Lien qui n'a pas été demandé depuis cet appareil : on demande avant d'ouvrir le compte
    // (évite d'être connecté à l'insu de soi sur le compte de quelqu'un d'autre)
    let demande = 0; try { demande = Number(localStorage.getItem("pd_magic_pending") || 0); } catch {}
    if (!STAFF && access && Date.now() - demande > 2 * 3600e3) {
      history.replaceState(null, "", location.pathname + location.search);
      // Le serveur vérifie le lien avant qu'on affiche à qui il appartient
      let qui = ""; try { const { data } = await sb.auth.getUser(access); qui = data?.user?.email || ""; } catch {}
      if (!qui) { authReturn = false; toast("Ce lien a expiré ou a déjà servi. Demandez-en un nouveau."); return; }
      if (!confirm(`Ouvrir l'espace de ${qui} sur cet appareil ?`)) { authReturn = false; return; }
    }
    try { localStorage.setItem("pd_magic_pending", String(Date.now())); } catch {}
    history.replaceState(null, "", location.pathname + location.search);
    if (access && refresh) { try { await sb.auth.setSession({ access_token: access, refresh_token: refresh }); } catch (e) { console.error(e); } }
  }

  function scrollDemarchesHome() {
    const target = document.getElementById("demarches-accueil") || document.getElementById("guide");
    if (!target) return;
    const head = document.querySelector(".site-header")?.offsetHeight || 0;
    const y = target.getBoundingClientRect().top + window.scrollY - head - 12;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, y), behavior: calm ? "auto" : "smooth" });
  }
  if (!STAFF) document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("[data-demarches-home]");
    if (!a) return;
    e.preventDefault();
    document.getElementById("mainNav")?.classList.remove("open");
    if (location.hash === "#/?demarches=1") { route(); }
    else location.hash = "#/?demarches=1";
  });

  function route() {
    const h = location.hash;
    if (isAuthHash()) { app.innerHTML = '<p class="muted" style="padding:40px 0">Connexion en cours…</p>'; return; }
    if (/error_code=|error=/.test(h)) {
      const p = new URLSearchParams(h.slice(h.indexOf("error")));
      toast(p.get("error_code") === "otp_expired" ? "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau avec « Mot de passe oublié ? »." : "Le lien n'a pas fonctionné, réessayez.");
      try { localStorage.removeItem("pd_magic_pending"); sessionStorage.removeItem("pd_staff_recovery"); } catch {}
      location.hash = STAFF ? "#/admin" : "#/compte"; return;
    }
    // Site en maintenance (décidé par l'administrateur) : une seule page pour les clients
    if (!STAFF && window.PD_MAINT) { if (typeof Ouverture !== "undefined") Ouverture.client(); return; }
    const [path, qs] = location.hash.replace(/^#\/?/, "").split("?");
    const [name, ...params] = path.split("/").filter(Boolean);
    const view = routes[name || ""] || Views.notFound;
    const query = new URLSearchParams(qs || "");
    view(app, params.map(decodeURIComponent), query);
    const demarchesHome = !STAFF && !name && query.get("demarches") === "1";
    // Nouvelle page : on arrive tout en haut, sauf Démarches qui descend à la section démarches de l'accueil
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    if (demarchesHome) requestAnimationFrame(() => setTimeout(scrollDemarchesHome, 30));
    // Messages et membres de l'équipe : une seule entrée de menu, « Équipe »
    const ecran = params[0] === "equipe" ? "messages" : params[0];
    document.querySelectorAll(".main-nav a").forEach(a => a.classList.toggle("active", demarchesHome ? a.hasAttribute("data-demarches-home") : a.getAttribute("href") === "#/" + (name || "")));
    document.querySelectorAll(".tabbar a").forEach(a => a.toggleAttribute("aria-current", a.dataset.tab === (name === "admin" || (STAFF && !name) ? "admin/" + (ecran || (Store.isAdmin() ? "administration" : PAID_OFFERS ? "dashboard" : "chat")) : demarchesHome ? "demarches" : (name || ""))));
    if (STAFF) document.querySelectorAll(".main-nav a[href^='#/admin']").forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#/admin/" + (ecran || (Store.isAdmin() ? "administration" : PAID_OFFERS ? "dashboard" : "chat"))));
    document.getElementById("mainNav").classList.remove("open");
    document.getElementById("burger")?.setAttribute("aria-expanded", "false");
    app.focus({ preventScroll: true });
  }

  let lastUser = undefined;
  function header() {
    const me = Store.me();
    if (STAFF) {
      // Barre du bas de l'équipe : seulement une fois connecté avec un compte de l'équipe
      document.querySelector(".tabbar-staff").hidden = !Store.isStaff();
      document.body.classList.toggle("staff-in", Store.isStaff());
      // Mêmes onglets sur téléphone et sur ordinateur, selon le rôle
      const adm = Store.isAdmin(), ger = Store.isGerant();
      for (const [id, on] of [["navTarifs", ger], ["navOuv", ger], ["navSupport", ger && !adm], ["navMontrer", ger && !adm], ["navSupportAdm", adm], ["navAdm", adm], ["tabAdm", adm], ["tabBoutique", !adm], ["tabAlertes", !adm], ["navAlertes", !adm]]) {
        const n = document.getElementById(id); if (n) n.hidden = !on;
      }
      // Qui suis-je ? L'administrateur a sa propre couleur (violet), le rôle est écrit en haut
      document.body.classList.toggle("role-admin", adm);
      document.querySelector(".staff-header .logo")?.setAttribute("href", adm ? "#/admin/administration" : "#/admin/chat");
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", adm ? "#4a1d6b" : "#12302c");
      const msgs = document.getElementById("navMsgs"); if (msgs) msgs.hidden = !Store.isStaff();
      const aide = document.getElementById("navAide"); if (aide) aide.hidden = !Store.isStaff();
      // Qui est connecté : prénom et rôle, toujours visibles en haut
      const who = document.getElementById("staffWho");
      if (who) {
        const on = Store.isStaff() && !!me; who.hidden = !on;
        if (on) {
          const role = adm ? "Administrateur" : ger ? "Gérant" : me.gender === "f" ? "Conseillère" : "Conseiller";
          const ini = ((me.first || "?")[0] + ((me.last || "")[0] || "")).toUpperCase();
          who.innerHTML = `<span class="staff-who-ava" aria-hidden="true">${esc(ini)}</span><span class="staff-who-txt"><strong>${esc(me.first || me.name || "")}</strong><span>${role}</span></span>`;
          const tag = document.querySelector(".staff-tag"); if (tag) tag.textContent = role;
          who.title = "Connecté : " + (me.name || "") + " (" + role + ")";
          who.setAttribute("aria-label", who.title);
        }
      }
    } else {
      document.getElementById("cartCount").textContent = Store.s.cart.length;
      document.getElementById("navAccount").textContent = me ? (me.first || me.name.split(" ")[0]) : "Mon espace";
    }
    document.getElementById("navLogout").hidden = !me;
    // Retour du lien e-mail : session reconnue, entrée directe, jamais l'écran mot de passe
    if (!STAFF && Store.s.ready && me && !authRedirectDone) {
      let pending = 0;
      try { pending = Number(localStorage.getItem("pd_magic_pending") || 0); } catch {}
      if (authReturn || (pending && Date.now() - pending < 2 * 3600e3)) {
        authRedirectDone = true;
        const dest = magicDestination();
        if (location.hash === dest) route(); else location.hash = dest;
        lastUser = Store.s.user;
        return;
      }
    }
    // Connexion ou déconnexion : on réaffiche la page
    if (Store.s.ready && Store.s.user !== lastUser) {
      const first = lastUser === undefined; lastUser = Store.s.user;
      if (!first) route();
    }
  }

  document.getElementById("burger").onclick = (e) => {
    const n = document.getElementById("mainNav"); n.classList.toggle("open");
    e.currentTarget.setAttribute("aria-expanded", n.classList.contains("open"));
  };
  // Gérant : montrer un problème depuis n'importe quel écran (même si un dossier ne s'ouvre pas)
  const mo = document.getElementById("navMontrer");
  if (mo) mo.onclick = (e) => { e.preventDefault(); document.getElementById("mainNav").classList.remove("open"); document.getElementById("burger").setAttribute("aria-expanded", "false"); Support.montrer(); };
  document.getElementById("navLogout").onclick = async (e) => {
    e.preventDefault(); document.getElementById("mainNav").classList.remove("open");
    if (typeof Sauvegarde !== "undefined" && !(await Sauvegarde.auto.avantDeQuitter())) return; // gérant : copie sur son ordinateur d'abord
    if (typeof Place !== "undefined") Place.oublier();
    try { await Store.logout(); } catch (err) { console.error(err); }
    toast("Vous êtes déconnecté"); location.hash = STAFF ? "#/admin" : "#/";
  };
  if (!STAFF) {
    document.getElementById("footBrand").textContent = BRAND.tagline;
    // Coordonnées : on n'affiche que les vraies (pas les exemples à compléter)
    const real = [BRAND.address, BRAND.phone, BRAND.email, BRAND.hours].filter(v => v && !isPlaceholder(v));
    document.getElementById("footContact").innerHTML = real.length ? real.map(esc).join("<br>") : `<a href="#/chat">Écrire à un conseiller</a>`;
  }

  // Nouvelle version publiée ? On recharge (téléphones et appli de l'écran d'accueil gardent l'ancienne en mémoire)
  const VERSION = document.querySelector('meta[name="version"]')?.content || "dev";
  // Quelqu'un écrit ou une fenêtre est ouverte : on ne recharge pas, on réessaiera un peu plus tard
  const occupe = () => !!document.querySelector("dialog[open], .scan-overlay, #saveAll:disabled")
    || (typeof Chat !== "undefined" && Chat.enEnvoi()) || (typeof Sauvegarde !== "undefined" && Sauvegarde.enCours())
    || [...document.querySelectorAll("textarea, input:not([type=hidden]):not([type=checkbox]):not([type=radio])")].some(i => i.value !== i.defaultValue && i.getClientRects().length);
  let verif = 0;
  const checkVersion = () => {
    if (VERSION === "dev" || document.hidden || Date.now() - verif < 20000) return;
    verif = Date.now();
    fetch(ROOT + "version.txt?t=" + Date.now(), { cache: "no-store" }).then(r => r.ok ? r.text() : null)
      .then(v => {
        v = v && v.trim(); if (!/^\d{14}$/.test(v || "") || v === VERSION || occupe()) return;
        // Le serveur peut renvoyer l'ancienne page quelques minutes après une publication :
        // on réessaie, mais au plus 5 fois et jamais deux fois en moins de 2 minutes (pas de boucle).
        const k = "pd_maj_" + v;
        try {
          const [n, t] = (sessionStorage.getItem(k) || "0:0").split(":").map(Number);
          if (n >= 5 || Date.now() - (t || 0) < 120000) return;
          sessionStorage.setItem(k, (n + 1) + ":" + Date.now());
        } catch { return; }
        // Adresse nouvelle (?v=…) : oblige le serveur à donner la page à jour
        const u = new URL(location.href); u.searchParams.set("v", v + "-" + Date.now()); location.replace(u.href);
      }).catch(() => {});
  };
  checkVersion();
  // L'appli peut rester ouverte des jours sur un téléphone : on vérifie aussi en changeant d'écran et toutes les 5 minutes
  addEventListener("pageshow", checkVersion);
  addEventListener("hashchange", checkVersion);
  setInterval(checkVersion, 300000);
  document.addEventListener("visibilitychange", checkVersion);
  // Conseiller : en revenant sur l'appli, on vérifie que le compte est toujours actif (sinon Store.load le déconnecte)
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || !Store.isStaff()) return;
    const { data } = await sb.from("profiles").select("active").eq("id", Store.s.user).maybeSingle();
    if (!data || data.active === false) Store.load().catch(() => {});
  });

  // Remplace les <i data-lucide> par des SVG à chaque modification du DOM
  let raf = 0;
  // Petit œil sur chaque champ mot de passe : voir ce qu'on tape pour ne pas se tromper
  const eyes = () => document.querySelectorAll('input[type="password"]:not([data-eye])').forEach(i => {
    i.dataset.eye = "1";
    const w = document.createElement("span"); w.className = "pw-wrap"; i.replaceWith(w); w.appendChild(i);
    const b = document.createElement("button"); b.type = "button"; b.className = "pw-eye";
    const set = (show) => { i.type = show ? "text" : "password"; b.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe"); b.setAttribute("aria-pressed", show); b.innerHTML = `<i data-lucide="${show ? "eye-off" : "eye"}"></i>`; };
    b.onmousedown = (e) => e.preventDefault(); // garde le curseur dans le champ
    b.onclick = () => { set(i.type === "password"); i.focus(); };
    set(false); w.appendChild(b);
  });
  // Seulement les nouvelles icônes <i data-lucide> ; on retire ensuite la marque des SVG créés,
  // sinon lucide les recrée à chaque passage (boucle sans fin qui fait perdre des clics).
  const icons = () => {
    raf = 0; eyes();
    if (window.lucide && document.querySelector("i[data-lucide]")) lucide.createIcons({ attrs: { "aria-hidden": "true" } });
    document.querySelectorAll("svg[data-lucide]").forEach(s => s.removeAttribute("data-lucide"));
  };
  new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(icons); }).observe(document.body, { childList: true, subtree: true });
  icons();

  document.addEventListener("store:change", header);
  // Retour ou changement d'écran : une fiche ou un devis resté ouvert ne doit pas recouvrir la nouvelle page
  window.addEventListener("hashchange", () => { document.querySelector(".fiche-ov [data-x]")?.click(); route(); });
  // Premier affichage : on attend les données (session, tarifs, dossiers…)
  app.innerHTML = '<p class="muted" style="padding:40px 0">Chargement…</p>';
  // Client de test : l'administrateur a ouvert ce site depuis l'espace conseiller (jeton à usage unique)
  async function entreeTest() {
    if (STAFF && !enEssai()) return;
    const cle = STAFF ? Essai.cleJeton(Essai.role()) : "pd_test_th";
    let th = ""; try { th = localStorage.getItem(cle) || ""; localStorage.removeItem(cle); } catch {}
    if (!th) return;
    const { error } = await sb.auth.verifyOtp({ token_hash: th, type: "email" });
    if (error) toast("Le test n'a pas pu démarrer : relancez-le depuis l'espace conseiller");
    else if (!STAFF) try { localStorage.removeItem("pd_appareil"); } catch {}
  }
  function bandeTest() {
    const t = !STAFF && Store.me()?.test;
    let b = document.getElementById("bandeTest");
    if (!t) { if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement("div"); b.id = "bandeTest"; b.className = "bande-test"; b.setAttribute("role", "status");
    b.innerHTML = `${ico("flask-conical")} <span><strong>Mode test</strong> : vous êtes le client de test. Votre vraie équipe n'est pas prévenue.</span>`;
    document.body.prepend(b);
  }
  document.addEventListener("store:change", bandeTest);
  /* Prénom et nom obligatoires : un compte client sans nom le complète avant tout */
  let nomOuvert = false;
  async function nomObligatoire() {
    const me = Store.me();
    if (STAFF || nomOuvert || !me || me.role !== "client" || ((me.first || "").trim() && (me.last || "").trim())) return;
    nomOuvert = true;
    let pre = {}; try { const o = JSON.parse(localStorage.getItem("pd_noms") || "null"); if (o && String(o.email).toLowerCase() === String(me.email).toLowerCase()) pre = o; } catch {}
    const d = document.createElement("dialog"); d.className = "pay-dialog nom-oblig"; d.setAttribute("aria-labelledby", "nomT");
    d.innerHTML = `<form method="dialog" class="stack" novalidate>
        <h2 id="nomT" style="margin:0">Votre prénom et votre nom</h2>
        <p class="muted" style="margin:0">Votre conseiller en a besoin pour s'occuper de vos démarches. Écrivez-les comme sur vos papiers officiels.</p>
        <div class="field"><label for="nomF">Prénom</label><input id="nomF" autocomplete="given-name" maxlength="60" value="${esc(me.first || pre.first || "")}"></div>
        <div class="field"><label for="nomL">Nom</label><input id="nomL" autocomplete="family-name" maxlength="60" value="${esc(me.last || pre.last || "")}"></div>
        <button class="btn btn-primary btn-block">Enregistrer</button></form>`;
    document.body.appendChild(d);
    d.addEventListener("cancel", (e) => e.preventDefault()); // obligatoire : pas de fermeture avec Échap
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const f = d.querySelector("#nomF").value.trim(), l = d.querySelector("#nomL").value.trim();
      if (!f || !l) return toast("Indiquez votre prénom et votre nom");
      const b = d.querySelector("button"); b.disabled = true;
      const { error } = await sb.rpc("profil_nommer", { p_first: f, p_last: l });
      if (error) { b.disabled = false; return toast("Enregistrement impossible, réessayez"); }
      try { localStorage.removeItem("pd_noms"); } catch {}
      d.close(); d.remove(); nomOuvert = false;
      toast("Merci, c'est enregistré");
      await Store.load();
    };
    d.showModal();
    (d.querySelector("#nomF").value ? d.querySelector("#nomL") : d.querySelector("#nomF")).focus();
  }
  document.addEventListener("store:change", nomObligatoire);
  let panne = false;
  entreeTest().then(consumeAuthReturn).then(() => Store.load()).catch(e => { console.error(e); panne = !Store.s.ready; toast("Connexion au serveur impossible, réessayez dans un instant"); })
    .finally(() => {
      header();
      if (authReturn && !Store.me()) { toast("Ce lien a expiré ou a déjà servi. Demandez-en un nouveau avec « Mot de passe oublié ? »."); try { localStorage.removeItem("pd_magic_pending"); sessionStorage.removeItem("pd_staff_recovery"); } catch {} location.hash = STAFF ? "#/admin" : "#/compte"; }
      else if (panne) { // le serveur n'a pas répondu : on le dit, au lieu d'afficher la page de connexion
        app.innerHTML = `<div class="page-body"><div class="notice">${ico("triangle-alert")}<p>Le serveur ne répond pas pour l'instant. <button type="button" class="btn btn-primary btn-sm" id="reessayer">Réessayer</button></p></div></div>`;
        document.getElementById("reessayer").onclick = () => location.reload();
      }
      else if (!isAuthHash() && !authRedirectDone) route();
      if (!STAFF && typeof PointClient !== "undefined") PointClient.start();
      // Horaires, congés, maintenance : avis aux clients (revu toutes les 5 minutes)
      if (!STAFF && typeof Ouverture !== "undefined") { Ouverture.client(); setInterval(() => Ouverture.client(), 5 * 60e3); }
    });
})();
