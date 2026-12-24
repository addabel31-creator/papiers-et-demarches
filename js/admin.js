/* =========================================================
   Back-office de l'agence : notifications, dossiers, rendez-vous,
   courriers, commandes, clients, tarifs.
   Accès réservé aux comptes de l'équipe (rôle conseiller ou gérant),
   contrôlé aussi côté base par ses règles de sécurité.
   ========================================================= */
Views.admin = (el, [tab, sub], query) => {
  const me = Store.me();
  // Retour du lien « Mot de passe oublié » : choisir le nouveau mot de passe
  let recovery = false; try { recovery = !!sessionStorage.getItem("pd_staff_recovery"); } catch {}
  if (recovery && me && !aLaPlace()) {
    el.innerHTML = `<div class="page-body"><div class="card stack staff-login">
      <span class="staff-badge">${ico("shield-check")} Espace conseiller</span>
      <h1 style="font-size:1.6rem;margin:4px 0 0">Nouveau mot de passe</h1>
      <p class="muted" style="margin:0">Bonjour ${esc(me.first || "")}, choisissez un nouveau mot de passe pour <strong>${esc(me.email || "")}</strong> (8 caractères minimum).</p>
      <form id="fNewPw" class="stack" novalidate>
        <div class="field"><label for="nPw">Nouveau mot de passe</label><input id="nPw" type="password" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" required></div>
        <div class="field"><label for="nPw2">Le même, encore une fois</label><input id="nPw2" type="password" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" required></div>
        <button class="btn btn-primary">${ico("lock")} Enregistrer mon nouveau mot de passe</button>
        <p class="small muted" id="newPwMsg" style="margin:0;text-align:center"></p></form>
      </div></div>`;
    el.querySelector("#fNewPw").onsubmit = async (e) => {
      e.preventDefault();
      const a = el.querySelector("#nPw").value, b = el.querySelector("#nPw2").value;
      const msg = el.querySelector("#newPwMsg");
      if (a.length < 8) { msg.textContent = "8 caractères minimum."; return; }
      if (a !== b) { msg.textContent = "Les deux mots de passe ne sont pas les mêmes."; return; }
      const btn = e.target.querySelector("button.btn-primary"); btn.disabled = true; msg.textContent = "Enregistrement…";
      let r; try { r = await Store.updatePassword(a); } catch { r = { ok: false }; }
      btn.disabled = false;
      if (!r.ok) { msg.textContent = "Ça n'a pas fonctionné : le lien a peut-être expiré. Demandez-en un nouveau avec « Mot de passe oublié ? »."; return; }
      try { sessionStorage.removeItem("pd_staff_recovery"); } catch {}
      if (!Store.isStaff()) { await Store.logout(); return toast("Mot de passe changé, mais ce compte n'est pas un compte de l'équipe"); }
      toast("Nouveau mot de passe enregistré, bonjour " + (Store.me()?.first || ""));
      const la = Store.isAdmin() ? "administration" : "chat";
      location.hash = "#/admin/" + la; Views.admin(el, [la]);
    };
    return;
  }
  // Connexion de l'équipe : séparée de l'espace client
  if (!me || !Store.isStaff()) {
    el.innerHTML = `<div class="page-body"><div class="card stack staff-login">
      <span class="staff-badge">${ico("shield-check")} Espace conseiller</span>
      <h1 style="font-size:1.6rem;margin:4px 0 0">Connexion de l'équipe</h1>
      <p class="muted" style="margin:0">Réservé aux conseillers et à l'administrateur de l'agence. Vous êtes client ? Connectez-vous sur <a href="${ROOT}#/compte">le site Papiers &amp; Démarches</a>.</p>
      ${me ? `<div class="notice warn">${ico("lock")}<p>Vous êtes connecté avec un <strong>compte client</strong> (${esc(me.email || "")}). Déconnectez-vous pour entrer avec votre compte de l'équipe.</p></div>
        <button type="button" class="btn btn-primary" id="staffOut">${ico("log-out")} Me déconnecter</button>`
      : `<form id="fStaff" class="stack" novalidate>
        <div class="field"><label for="sEmail">E-mail complet ou identifiant équipe</label><input id="sEmail" name="username" type="text" inputmode="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="ex. prenom@exemple.fr" required><span class="small muted">Gérant ou conseiller avec un e-mail personnel : écrivez l’adresse complète, avec le @. L’identifiant court sert seulement aux comptes équipe.</span></div>
        <div class="field"><label for="sPw">Mot de passe</label><input id="sPw" name="password" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required><span class="small" id="capsMsg" style="color:#b42318;font-weight:700"></span></div>
        <p class="small" id="staffMsg" role="alert" style="margin:0;text-align:center;font-weight:700"></p>
        <button class="btn btn-primary">${ico("log-in")} Me connecter</button>
        <button type="button" class="btn btn-ghost" id="staffForgot">${ico("mail")} Mot de passe oublié ?</button>
        <p class="small muted" id="forgotMsg" style="margin:0;text-align:center"></p></form>`}
      </div></div>`;
    const out = el.querySelector("#staffOut");
    if (out) out.onclick = async () => { await Store.logout(); };
    const f = el.querySelector("#fStaff");
    if (f) {
      try { const saved = localStorage.getItem("pd_staff_login"); if (saved) el.querySelector("#sEmail").value = saved; } catch {}
      const pwInput = el.querySelector("#sPw");
      pwInput.addEventListener("keyup", (ev) => { el.querySelector("#capsMsg").textContent = ev.getModifierState && ev.getModifierState("CapsLock") ? "Attention : les majuscules sont activées." : ""; });
    }
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      let email = el.querySelector("#sEmail").value.replace(/\s+/g, "").toLowerCase(); // sans les espaces ajoutés par le clavier du téléphone
      const pw = el.querySelector("#sPw").value;
      if (!email || !pw) return toast("Indiquez votre identifiant et votre mot de passe");
      const typed = email;
      try { localStorage.setItem("pd_staff_login", typed); } catch {}
      if (!email.includes("@")) email += "@" + STAFF_DOMAIN; // identifiant « sarah » → compte de l'équipe
      const btn = f.querySelector("button.btn-primary"); btn.disabled = true;
      let r; try { r = await Store.signIn(email, pw); } catch { r = { ok: false }; }
      btn.disabled = false;
      if (r.reason === "reseau") { // mot de passe accepté, mais le serveur n'a pas renvoyé le compte
        const m = el.querySelector("#staffMsg"); if (m) m.textContent = "Le serveur ne répond pas pour l'instant. Réessayez dans un moment.";
        return;
      }
      if (!r.ok) { // l'identifiant, le compte désactivé, ou le mot de passe
        let st = "";
        if (email.endsWith("@" + STAFF_DOMAIN)) // identifiant court seulement (jamais une adresse e-mail personnelle)
          try { st = (await sb.rpc("staff_login_status", { p_login: email.split("@")[0] })).data || ""; } catch { /* hors ligne */ }
        el.querySelector("#sPw").value = "";
        const detail = st === "inconnu" ? "cet identifiant équipe n’existe pas. Si vous êtes le gérant, écrivez votre e-mail complet avec le @."
          : st === "désactivé" ? "ce compte équipe est désactivé."
          : "le mot de passe envoyé ne correspond pas à celui enregistré pour ce compte. Sur PC, Chrome peut remplir l’ancien mot de passe : effacez le champ, tapez le nouveau mot de passe, vérifiez avec l’œil, attention aux majuscules.";
        const m = el.querySelector("#staffMsg"); if (m) m.textContent = "Connexion refusée pour " + email + " : " + detail;
        return toast("Connexion refusée pour " + email);
      }
      if (!Store.isStaff()) { const m = el.querySelector("#staffMsg"); if (m) m.textContent = "Connecté avec " + email + ", mais ce compte n’est pas conseiller/gérant dans l’application. Déconnectez-vous ci-dessus, puis reconnectez-vous."; return; }
      toast("Bonjour " + (r.user?.first || ""));
    };
    const forgot = el.querySelector("#staffForgot");
    if (forgot) forgot.onclick = async () => {
      const msg = el.querySelector("#forgotMsg");
      const email = el.querySelector("#sEmail").value.replace(/\s+/g, "").toLowerCase();
      if (!email) { msg.textContent = "Écrivez d'abord votre e-mail ci-dessus, puis touchez « Mot de passe oublié ? »."; el.querySelector("#sEmail").focus(); return; }
      if (!email.includes("@")) { msg.textContent = "Un identifiant court (sans @) n'a pas de boîte e-mail : demandez un nouveau mot de passe à votre responsable. Avec votre e-mail personnel, le lien part tout seul."; return; }
      forgot.disabled = true; msg.textContent = "Envoi de l'e-mail…";
      let r; try { r = await Store.resetPassword(email); } catch { r = { ok: false }; }
      if (r.ok) {
        msg.textContent = "E-mail envoyé à " + email + ". Ouvrez le lien reçu : vous choisirez un nouveau mot de passe, puis vous entrerez dans l'espace conseiller.";
        let left = 60; forgot.textContent = "Réessayer dans " + left + " s";
        const tick = setInterval(() => { left--; if (left <= 0) { clearInterval(tick); forgot.disabled = false; forgot.innerHTML = ico("mail") + " Mot de passe oublié ?"; } else forgot.textContent = "Réessayer dans " + left + " s"; }, 1000);
      } else {
        forgot.disabled = false;
        const m = String(r.error?.message || "");
        msg.textContent = /rate|seconds|too many/i.test(m)
          ? "Trop de demandes en peu de temps : attendez une minute, puis réessayez une seule fois. Le dernier lien reçu reste valable."
          : "L'e-mail n'a pas pu partir. Vérifiez l'adresse, puis réessayez.";
      }
    };
    return;
  }

  // L'administrateur arrive sur sa page, l'équipe sur les demandes. Il n'a pas d'onglet Alertes.
  if (Store.isAdmin() && tab === "notifications") { location.replace("#/admin/administration"); return; }
  tab = tab || (Store.isAdmin() ? "administration" : PAID_OFFERS ? "dashboard" : "chat");
  const S = Store.s;
  const cli = (id) => S.users.find(u => u.id === id);
  const unread = S.notifications.filter(n => !n.read);
  let tabs = !PAID_OFFERS ? {
    chat: ico("inbox") + ' Demandes <span class="nav-dot" data-count="demandes" hidden></span>',
    clients: ico("users") + ' Clients <span class="nav-dot" data-count="clients" hidden></span>',
    notifications: ico("bell") + ' Alertes <span class="nav-dot" data-count="alertes" hidden></span>',
    depots: ico("store") + ' Boutique <span class="nav-dot" data-count="boutique" hidden></span>',
  } : {
    dashboard: ico("layout-dashboard") + " Tableau de bord",
    notifications: ico("bell") + " Notifications" + (unread.length ? ` <span class="badge accent">${unread.length}</span>` : ""),
    chat: ico("message-circle") + " Conversations",
    dossiers: ico("folder") + " Dossiers", rdv: ico("calendar-days") + " Rendez-vous", courriers: ico("mail") + " Courriers",
    commandes: ico("credit-card") + " Commandes", clients: ico("users") + " Clients", tarifs: ico("tag") + " Tarifs",
  };
  // ancien onglet Courriers : retiré (les lettres se font dans Outils → Courriers)
  if (!PAID_OFFERS && tab === "courriers") { location.replace("#/admin/outils/courrier"); return; }
  if (typeof Outils !== "undefined") tabs.outils = ico("wrench") + " Outils";
  if (typeof Equipe !== "undefined") tabs.messages = ico("users-round") + ` Équipe <span class="badge accent" data-team-badge hidden></span>`;
  // Gérants : écrire à l'administrateur ; administrateur : leurs demandes
  if (Store.isGerant() && typeof Support !== "undefined") tabs.support = Store.isAdmin() ? ico("inbox") + ' Demandes des gérants <span class="nav-dot" data-count="support" hidden></span>' : ico("life-buoy") + " Administrateur";
  // Tarifs : modifiables par les gérants et l'administrateur seulement
  if (!PAID_OFFERS && Store.isGerant()) tabs.tarifs = ico("tag") + " Tarifs";
  // Horaires, congés (gérants et administrateur) et maintenance (administrateur)
  if (Store.isGerant() && typeof Ouverture !== "undefined") tabs.ouverture = ico("calendar-clock") + " Ouverture";
  if (typeof Guide !== "undefined") tabs.aide = ico("book-open") + " Mode d'emploi";
  // Page réservée à l'administrateur
  if (Store.isAdmin()) { delete tabs.notifications; tabs = { administration: ico("shield") + " Administration", ...tabs }; }
  if (tab === "administration" && !Store.isAdmin()) { location.replace("#/admin/chat"); return; }
  if (tab === "tarifs" && !Store.isGerant()) { location.replace("#/admin/chat"); return; }
  el.innerHTML = pageHead({ title: Store.isAdmin() ? "Espace administrateur" : Store.isGerant() ? "Espace gérant" : "Espace conseiller" }) + `<div class="page-body"><div class="with-side adm-layout">
    <nav class="side-nav">${Object.entries(tabs).map(([k, v]) => `<button class="${k === (tab === "equipe" ? "messages" : tab) ? "active" : ""}" data-tab="${k}">${v}</button>`).join("")}${Store.isGerant() && !Store.isAdmin() ? `<button type="button" id="sideMontrer">${ico("hand-helping")} Demander à l'administrateur</button>` : ""}<a class="side-link" href="${ROOT}" target="_blank" rel="noopener">${ico("external-link")} Voir le site client</a></nav>
    ${ongletsEquipe(tab, sub)}</div></div>`;
  el.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => location.hash = "#/admin/" + b.dataset.tab);
  if (el.querySelector("#sideMontrer")) el.querySelector("#sideMontrer").onclick = () => Support.montrer();
  const pane = el.querySelector("#pane");
  const refresh = () => Views.admin(el, [tab]);
  const sel = (opts, cur, attr) => `<select ${attr} style="width:auto;padding:6px 8px">${opts.map(o => `<option ${o === cur ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  /* Écriture en base : message d'erreur en cas d'échec, puis réaffichage */
  const run = async (fn, ok) => {
    try { await fn(); if (ok) toast(ok); } catch (e) { toast(e.message); }
    refresh();
  };
  const when = (iso) => fdate(iso, { day: "numeric", month: "short" }) + " à " + new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const takerName = (id) => id === me.id ? "vous" : (cli(id)?.first || cli(id)?.name || "un conseiller");
  const notifItem = (n) => `<li style="padding:10px 4px;${n.read ? "" : "background:var(--accent-soft);border-radius:8px;"}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <span>${n.read ? "" : '<span class="badge accent">non lue</span> '}<strong>${esc(n.title)}</strong>${n.body ? `<br><span class="small">${esc(n.body)}</span>` : ""}<br><span class="small muted">${when(n.created_at)}</span>
          ${n.read && n.taken_by ? `<br><span class="small taken">${ico("user-check")} Pris en charge par <strong>${esc(takerName(n.taken_by))}</strong>, le ${when(n.taken_at)}</span>` : ""}</span>
        <span class="notif-acts">${n.read ? "" : `<button type="button" class="btn btn-primary btn-sm" data-take="${n.id}">${ico("hand")} Je m'en occupe</button>`}
        ${n.link ? `<a class="btn btn-ghost btn-sm" href="${esc(n.link)}" ${n.read ? "" : `data-take-go="${n.id}"`}>${ico("eye")} Voir</a>` : ""}</span>
      </div></li>`;

  if (typeof Equipe !== "undefined") { Equipe.refreshBadge(); if (tab !== "messages") Equipe.live(() => Equipe.refreshBadge()); }
  if (tab === "messages" && aLaPlace()) {
    pane.innerHTML = `<div class="notice">${ico("lock")}<p><strong>Ses conversations avec l'équipe restent privées.</strong><br>Elles ne sont pas affichées quand vous êtes à sa place.</p></div>`;
    return;
  }
  if (tab === "messages" && typeof Equipe !== "undefined") { Equipe.mount(pane, sub || null); return; }
  if (typeof Pastilles !== "undefined") { Pastilles.start(); Pastilles.refresh({ silent: true }); }
  if (tab === "depots" && typeof Boutique !== "undefined") { Boutique.mount(pane); return; }
  if (tab === "outils" && typeof Outils !== "undefined") { Outils.mount(pane, sub || null, query); return; }
  if (tab === "chat") { Chat.admin(pane, sub || null); return; }
  if (tab === "aide" && typeof Guide !== "undefined") { Guide.mount(pane, sub || null); return; }
  if (tab === "equipe" && Store.isGerant()) { teamPane(pane); return; }
  if (tab === "administration") { administrationPane(pane); return; }
  if (tab === "support" && typeof Support !== "undefined") { Support.mount(pane, sub || null); return; }
  if (tab === "ouverture" && Store.isGerant() && typeof Ouverture !== "undefined") { Ouverture.pane(pane); return; }

  if (tab === "dashboard") {
    const now = new Date(), month = S.orders.filter(o => new Date(o.date).getMonth() === now.getMonth() && new Date(o.date).getFullYear() === now.getFullYear());
    const upcoming = S.rdvs.filter(r => r.status === "confirmé" && new Date(r.date + "T" + r.time) >= now).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const open = S.dossiers.filter(d => d.status !== "terminé");
    const toSend = S.letters.filter(l => l.status === "à expédier");
    // CA par type de prestation
    const byKind = {}; S.orders.forEach(o => o.items.forEach(i => byKind[i.kind] = (byKind[i.kind] || 0) + (i.price || 0)));
    const kindL = { demarche: "Démarches", rdv: "Rendez-vous", letter: "Courriers", abonnement: "Abonnements" };
    const maxK = Math.max(1, ...Object.values(byKind));
    pane.innerHTML = `${unread.length ? `<div class="card" style="margin-bottom:20px"><div class="card-head"><h3 style="margin:0">${ico("bell")} Nouveautés (${unread.length})</h3><a class="small" href="#/admin/notifications">Toutes les notifications</a></div>
        <ul style="list-style:none;margin:10px 0 0;padding:0;display:grid;gap:6px">${unread.slice(0, 5).map(notifItem).join("")}</ul></div>` : ""}
    <div class="grid-4">
      <div class="card"><div class="muted small">CA du mois</div><div class="kpi">${month.reduce((t, o) => t + o.total, 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}</div></div>
      <div class="card"><div class="muted small">Dossiers ouverts</div><div class="kpi">${open.length}</div></div>
      <div class="card"><div class="muted small">RDV à venir</div><div class="kpi">${upcoming.length}</div></div>
      <div class="card"><div class="muted small">Courriers à expédier</div><div class="kpi">${toSend.length}</div></div></div>
    <div class="grid-2" style="margin-top:20px">
      <div class="card"><h3>Prochains rendez-vous</h3>${upcoming.slice(0, 6).map(r => `<div style="padding:8px 0;border-bottom:1px dashed var(--line)"><strong>${fdate(r.date + "T12:00", { weekday: "short", day: "numeric", month: "short" })} ${esc(r.time)}</strong> – ${esc(r.name)}<br><span class="small muted">${rdvType(r.type).label} · ${esc(ADVISORS.find(a => a.id === r.advisor)?.name)}</span></div>`).join("") || `<p class="muted">Aucun.</p>`}</div>
      <div class="card"><h3>Chiffre d'affaires par activité</h3>${Object.keys(byKind).length ? Object.entries(byKind).map(([k, v]) => `<div style="margin:10px 0"><div class="small" style="display:flex;justify-content:space-between"><span>${esc(kindL[k] || k)}</span><strong>${euro(v)}</strong></div>
        <div style="height:8px;background:var(--soft-2);border-radius:4px"><div style="height:8px;width:${(v / maxK) * 100}%;background:var(--accent);border-radius:4px"></div></div></div>`).join("") : `<p class="muted">Pas encore de ventes.</p>`}</div></div>
    ${(() => { const withNew = S.dossiers.filter(d => d.files.some(x => x.seen === false)).length, fresh = S.dossiers.filter(d => d.status === "nouveau").length;
      return (fresh || withNew) ? `<div class="notice" style="margin-top:20px">${ico("bell")}<p>${fresh ? `<strong>${fresh} nouveau${fresh > 1 ? "x" : ""} dossier${fresh > 1 ? "s" : ""}</strong> à attribuer. ` : ""}${withNew ? `<strong>${withNew} dossier${withNew > 1 ? "s" : ""}</strong> avec de nouvelles pièces. ` : ""}<a href="#/admin/dossiers">Voir les dossiers</a></p></div>` : ""; })()}
    <div class="card" style="margin-top:20px"><div class="card-head"><h3 style="margin:0">Derniers dossiers</h3><a class="small" href="#/admin/dossiers">Tous les dossiers</a></div>
      ${S.dossiers.length ? `<ul class="adm-recent">${S.dossiers.slice().sort((x, y) => (y.updated || y.created).localeCompare(x.updated || x.created)).slice(0, 6).map(d => `<li><a href="#/admin/dossiers"><span><strong>${esc(d.title)}</strong><br><span class="small muted">${esc(cli(d.client)?.name || "—")} · ${fdate(d.updated || d.created)}</span></span><span>${d.files.some(x => x.seen === false) ? '<span class="badge accent">nouvelles pièces</span> ' : ""}${badge(d.status)}</span></a></li>`).join("")}</ul>` : `<p class="muted" style="margin:10px 0 0">Aucun dossier pour l'instant.</p>`}
    </div>
`;
  }

  if (tab === "notifications") {
    /* Trois onglets (Nouvelles / Prises en charge par moi / Historique) et une ligne par client :
       toutes les alertes d'une même personne (ou d'une même conversation) sont regroupées. */
    const vue = ["mes", "historique"].includes(sub) ? sub : "a-traiter";
    const ns = S.notifications;
    const nom = (n) => (String(n.body || "").match(/^(.+?)(?= — | \(| : | a envoyé | → )/) || [])[1]?.trim() || n.title;
    const cle = (n) => { const c = String(n.link || "").match(/#\/admin\/chat\/[\w-]+/); return c ? c[0] : (n.kind || "") + "|" + nom(n).toLowerCase(); };
    const LIB = { "Nouveau message": ["nouveau message", "nouveaux messages"], "Demande de conversation": ["nouvelle demande", "nouvelles demandes"],
      "Paiement reçu": ["paiement reçu", "paiements reçus"], "Demande de remboursement": ["demande de remboursement", "demandes de remboursement"],
      "Dépôt en boutique": ["dépôt en boutique", "dépôts en boutique"], "Nouvelle pièce reçue": ["pièce reçue", "pièces reçues"],
      "Rendez-vous réservé": ["rendez-vous", "rendez-vous"], "Sans réponse depuis 24 h": ["relance 24 h", "relances 24 h"] };
    const libelle = (t, k) => { const l = LIB[t]; return l ? `${k} ${l[k > 1 ? 1 : 0]}` : (k > 1 ? `${k} × ${t.toLowerCase()}` : t); };
    const liste = vue === "a-traiter" ? ns.filter(n => !n.read) : vue === "mes" ? ns.filter(n => n.read && n.taken_by === me.id) : ns.filter(n => n.read);
    const groupes = [];
    const parCle = new Map();
    for (const n of liste) { // les alertes arrivent de la plus récente à la plus ancienne
      let g = parCle.get(cle(n));
      if (!g) { g = { qui: nom(n), items: [] }; parCle.set(cle(n), g); groupes.push(g); }
      g.items.push(n);
    }
    const compte = (k) => k === "a-traiter" ? new Set(ns.filter(n => !n.read).map(cle)).size : k === "mes" ? new Set(ns.filter(n => n.read && n.taken_by === me.id).map(cle)).size : 0;
    const onglet = (k, l) => { const c = compte(k); return `<a class="notif-tab" href="#/admin/notifications${k === "a-traiter" ? "" : "/" + k}" ${vue === k ? 'aria-current="page"' : ""}>${l}${c ? ` <span class="badge accent">${c}</span>` : ""}</a>`; };
    const ligne = (g) => {
      const d = g.items[0], types = {};
      g.items.forEach(n => { types[n.title] = (types[n.title] || 0) + 1; });
      const resume = Object.entries(types).map(([t, k]) => libelle(t, k)).join(", ");
      const ids = g.items.map(n => n.id).join(",");
      const extrait = String(d.body || "").replace(g.qui, "").replace(/^\s*(—|:|\(.*?\)\s*:)\s*/, "").trim();
      const pris = vue !== "a-traiter" && d.taken_by ? `<br><span class="small taken">${ico("user-check")} Pris en charge par <strong>${esc(takerName(d.taken_by))}</strong>, le ${when(d.taken_at || d.created_at)}</span>` : "";
      const cleQ = sansAccent(g.qui + " " + g.items.map(n => n.body || "").join(" "));
      return `<li class="notif-grp${vue === "a-traiter" ? " a-faire" : ""}" data-q="${esc(cleQ)}"${nq && !cleQ.includes(sansAccent(nq.trim())) ? " hidden" : ""}>
        ${Store.isGerant() ? `<label class="sel-check"><input type="checkbox" data-sel-notif="${ids}"> </label>` : ""}
        <div class="notif-grp-txt"><strong>${esc(g.qui)}</strong> <span class="small muted">· ${when(d.created_at)}</span><br>
          <span class="small">${esc(resume)}</span>${extrait ? `<br><span class="small muted notif-extrait">${esc(extrait.slice(0, 120))}</span>` : ""}${pris}</div>
        <span class="notif-acts">${vue === "a-traiter" ? `<button type="button" class="btn btn-primary btn-sm" data-take="${ids}">${ico("hand")} Je m'en occupe</button>` : ""}
          ${d.link ? `<a class="btn btn-ghost btn-sm" href="${esc(d.link)}" ${vue === "a-traiter" ? `data-take-go="${ids}"` : ""}>${ico("eye")} Voir</a>` : ""}</span></li>`;
    };
    // Recherche d'un client dans les alertes : filtre les lignes sans recharger la page
    const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const nq = sessionStorage.getItem("pd_nsearch") || "";
    const vide = { "a-traiter": "Rien à traiter : tout est pris en charge.", mes: "Vous n'avez encore pris aucune alerte en charge.", historique: "Aucune alerte traitée pour l'instant." }[vue];
    pane.innerHTML = `<div class="card">
      <nav class="notif-tabs" aria-label="Alertes">${onglet("a-traiter", "Nouvelles")}${onglet("mes", "Prises en charge par moi")}${onglet("historique", "Historique")}</nav>
      ${vue === "a-traiter" && groupes.length ? `<div class="notif-bar"><span class="small muted">${groupes.length} client${groupes.length > 1 ? "s" : ""} · ${liste.length} alerte${liste.length > 1 ? "s" : ""}</span>
        <span><button class="btn btn-ghost btn-sm" id="readall">${ico("check-check")} Tout marquer comme traité</button>
        ${Store.isGerant() ? `<button class="btn btn-ghost btn-sm btn-danger-ghost" id="alertes-tout-effacer">${ico("trash-2")} Tout effacer les alertes</button>` : ""}</span></div>` : ""}
      ${vue === "historique" ? `<div class="notif-bar"><span class="small muted">Une alerte disparaît dès que la conversation est ouverte. Si personne ne s'en occupe, elle revient toutes les 24 heures. Un remboursement ou un prix à décider reste jusqu'à la réponse.</span>
        ${Store.isGerant() && groupes.length ? `<button class="btn btn-ghost btn-sm btn-danger-ghost" id="vider">${ico("trash-2")} Vider l'historique</button>` : ""}</div>` : ""}
      ${Store.isGerant() && groupes.length ? `<div class="sel-bar"><label class="sel-check"><input type="checkbox" id="notif-sel-all"> Tout cocher (alertes affichées)</label>
        <span class="small" id="notif-sel-count">Rien de coché</span>
        <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" id="notif-sel-del" disabled>${ico("trash-2")} Effacer la sélection</button>
        <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" id="alertes-tout-effacer2">${ico("trash-2")} Tout effacer les alertes</button>
        <span class="small muted" id="notif-del-progress" role="status"></span></div>` : ""}
      ${groupes.length ? `<div class="search-box notif-search">${ico("search")}<label for="nq" class="sr-only">Rechercher un client dans les alertes</label><input id="nq" type="search" placeholder="Rechercher un client" value="${esc(nq)}" autocomplete="off"></div>
      <ul class="notif-list">${groupes.map(ligne).join("")}</ul><p class="muted notif-none" hidden>Aucune alerte pour ce client dans cet onglet.</p>` : `<p class="muted" style="margin:14px 0 0">${vide}</p>`}
    </div>`;
    const nqIn = pane.querySelector("#nq");
    const filtre = () => { const v = sansAccent(nqIn.value.trim()); let n = 0; pane.querySelectorAll(".notif-grp").forEach(li => { li.hidden = !!v && !li.dataset.q.includes(v); if (!li.hidden) n++; }); pane.querySelector(".notif-none").hidden = n > 0; };
    if (nqIn) { nqIn.oninput = () => { sessionStorage.setItem("pd_nsearch", nqIn.value); filtre(); }; filtre(); }
    pane.insertAdjacentHTML("beforeend", `<p style="margin:14px 0"><a class="btn btn-ghost btn-sm" href="#/admin/aide/alertes">${ico("circle-help")} Comment marchent les alertes ?</a></p>`);
    if (typeof Alertes !== "undefined" && Alertes.sonCard) { pane.insertAdjacentHTML("beforeend", Alertes.sonCard()); Alertes.wireSons(pane); }
    // Gérant seulement : efface d'un coup toutes les alertes déjà traitées (la base vérifie aussi que c'est le gérant)
    const vd = pane.querySelector("#vider");
    if (vd) vd.onclick = () => {
      const n = liste.length;
      if (!confirm(`Vider l'historique ?\n\n${n} alerte${n > 1 ? "s" : ""} déjà traitée${n > 1 ? "s" : ""} ser${n > 1 ? "ont" : "a"} effacée${n > 1 ? "s" : ""} définitivement, pour toute l'équipe.\nLes nouvelles alertes ne sont pas touchées.`)) return;
      vd.disabled = true;
      run(async () => { const { error } = await sb.rpc("alertes_vider_historique"); if (error) throw new Error("Impossible de vider l'historique, réessayez"); await Store.load?.(); }, "Historique vidé");
    };
    // Gérant seulement : cocher des alertes, effacer la sélection, ou tout effacer en une fois.
    // Chaque lot est vérifié : un refus silencieux des droits (RLS) est dit clairement, jamais bouclé.
    const delNotifs = async (ids, prog) => {
      let n = 0;
      for (let i = 0; i < ids.length; i += 500) {
        const lot = ids.slice(i, i + 500);
        const { data: gone, error } = await sb.from("notifications").delete().in("id", lot).select("id");
        if (error) throw new Error("Effacement refusé par la base : " + error.message);
        if ((gone || []).length < lot.length) throw new Error(`Effacement refusé pour ${lot.length - (gone || []).length} alerte(s) : droits de suppression à vérifier dans Supabase (rôle gérant). ${n} alerte(s) déjà effacée(s).`);
        n += lot.length;
        if (prog) prog.textContent = `Effacement ${n} sur ${ids.length}…`;
      }
      return n;
    };
    const selBoxes = () => [...pane.querySelectorAll("[data-sel-notif]")];
    const selIds = () => selBoxes().filter(cb => cb.checked).flatMap(cb => cb.dataset.selNotif.split(","));
    const paintNotifSel = () => {
      const ids = selIds(), c = pane.querySelector("#notif-sel-count"), btn = pane.querySelector("#notif-sel-del"), all = pane.querySelector("#notif-sel-all");
      const vis = selBoxes().filter(cb => !cb.closest(".notif-grp")?.hidden);
      if (c) c.textContent = ids.length ? `${ids.length} alerte${ids.length > 1 ? "s" : ""} cochée${ids.length > 1 ? "s" : ""}` : "Rien de coché";
      if (btn) btn.disabled = !ids.length;
      if (all) { all.checked = vis.length > 0 && vis.every(cb => cb.checked); all.indeterminate = !all.checked && vis.some(cb => cb.checked); }
    };
    selBoxes().forEach(cb => cb.onchange = paintNotifSel);
    const notifAll = pane.querySelector("#notif-sel-all");
    if (notifAll) notifAll.onchange = () => { selBoxes().forEach(cb => { if (!cb.closest(".notif-grp")?.hidden) cb.checked = notifAll.checked; }); paintNotifSel(); };
    paintNotifSel();
    const notifSelDel = pane.querySelector("#notif-sel-del");
    if (notifSelDel) notifSelDel.onclick = () => {
      const ids = selIds(); if (!ids.length) return;
      if (!confirm(`ATTENTION : effacement DÉFINITIF des ${ids.length} alerte(s) cochée(s) ?\n\nSans retour possible, pour toute l'équipe. Les demandes et les conversations ne sont pas touchées.`)) return;
      if (prompt("Pour confirmer cet effacement définitif, écrivez EFFACER :") !== "EFFACER") { toast("Effacement annulé"); return; }
      notifSelDel.disabled = true;
      run(async () => {
        const n = await delNotifs(ids, pane.querySelector("#notif-del-progress"));
        await Store.load?.();
        toast(`${n} alerte${n > 1 ? "s" : ""} effacée${n > 1 ? "s" : ""} définitivement`);
      });
    };
    // Gérant seulement : effacer TOUTES les alertes, nouvelles et traitées, en lots vérifiés
    const toutEffacerAlertes = (btn) => {
      if (!confirm("ATTENTION : effacer TOUTES les alertes ?\n\nNouvelles alertes et historique seront supprimés définitivement, pour toute l'équipe. Les demandes et les conversations ne sont pas touchées.")) return;
      if (prompt("Pour confirmer cet effacement définitif, écrivez EFFACER :") !== "EFFACER") { toast("Effacement annulé"); return; }
      btn.disabled = true;
      run(async () => {
        const prog = pane.querySelector("#notif-del-progress");
        let n = 0;
        for (;;) {
          const { data: rows, error } = await sb.from("notifications").select("id").limit(500);
          if (error) throw new Error("Lecture refusée par la base : " + error.message);
          if (!rows?.length) break;
          n += await delNotifs(rows.map(r => r.id), prog);
          if (prog) prog.textContent = `Effacement en cours : ${n} alerte(s) effacée(s)…`;
          if (rows.length < 500) break;
        }
        await Store.load?.();
        toast(n ? `${n} alerte${n > 1 ? "s" : ""} effacée${n > 1 ? "s" : ""} définitivement` : "Aucune alerte à effacer");
      });
    };
    [pane.querySelector("#alertes-tout-effacer"), pane.querySelector("#alertes-tout-effacer2")].forEach(b => { if (b) b.onclick = () => toutEffacerAlertes(b); });
    const ra = pane.querySelector("#readall");
    if (ra) ra.onclick = () => { ra.disabled = true; run(() => Store.markNotificationsRead(), "Toutes les alertes sont marquées comme traitées"); };
    // Prendre en charge toutes les alertes du client : la base note le nom du conseiller et l'heure
    const take = (ids) => sb.from("notifications").update({ read: true }).in("id", ids.split(",")).eq("read", false);
    pane.querySelectorAll("[data-take]").forEach(b => b.onclick = () => { b.disabled = true; run(async () => { const { error } = await take(b.dataset.take); if (error) throw new Error("Impossible, réessayez"); await Store.load?.(); }, "Pris en charge : vous le retrouvez dans « Prises en charge par moi »"); });
    pane.querySelectorAll("[data-take-go]").forEach(a => a.addEventListener("click", () => { take(a.dataset.takeGo).then(() => Store.load?.()); }));
  }

  if (tab === "dossiers") {
    const STATUSES = ["nouveau", "en cours", "pièces manquantes", "déposé", "terminé"];
    const f = sessionStorage.getItem("pd_dfilter") || "tous", q = (sessionStorage.getItem("pd_dsearch") || "").toLowerCase();
    const last = (d) => d.updated || d.created;
    const unseen = (d) => d.files.filter(x => x.seen === false).length;
    const list = S.dossiers.filter(d => (f === "tous" || (f === "nouvelles" ? unseen(d) : d.status === f)) &&
      (!q || ((cli(d.client)?.name || "") + " " + (cli(d.client)?.email || "") + " " + d.title + " " + (d.ref || "")).toLowerCase().includes(q)))
      .sort((x, y) => last(y).localeCompare(last(x)));
    const count = (k) => k === "tous" ? S.dossiers.length : k === "nouvelles" ? S.dossiers.filter(unseen).length : S.dossiers.filter(d => d.status === k).length;
    const size = (n) => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.round((n || 0) / 1024) + " Ko";
    pane.innerHTML = `<div class="adm-filters">
        ${["tous", "nouvelles", ...STATUSES].map(k => `<button class="chip ${f === k ? "on" : ""}" data-f="${k}">${k === "tous" ? "Tous" : k === "nouvelles" ? "Nouvelles pièces" : k[0].toUpperCase() + k.slice(1)} <span class="n">${count(k)}</span></button>`).join("")}
      </div>
      <div class="search-box" style="margin:12px 0 16px;box-shadow:none">${ico("search")}<label for="dq" class="sr-only">Rechercher un client ou un dossier</label><input id="dq" placeholder="Nom du client, e-mail, n° de dossier…" value="${esc(q)}"></div>
      ${list.length ? list.map(d => {
        const c = cli(d.client), msgs = d.messages.filter(m => m.from === "conseiller"), nu = unseen(d);
        return `<article class="card adm-dossier">
          <div class="adm-head"><div><h3>${esc(d.title)}</h3><span class="small muted">${esc(d.ref)} · ouvert le ${fdate(d.created)}${d.updated ? " · dernière activité le " + fdate(d.updated) : ""}</span></div>
            <div>${nu ? `<span class="badge accent">${nu} nouvelle${nu > 1 ? "s" : ""} pièce${nu > 1 ? "s" : ""}</span> ` : ""}${badge(d.status)}</div></div>
          <div class="adm-grid">
            <div><span class="adm-label">Client</span>${c ? `<strong>${esc(c.name)}</strong><br><span class="small">${esc(c.email)}${c.phone ? " · " + esc(c.phone) : ""}</span>` : "—"}</div>
            <div><span class="adm-label">Pièces reçues (${d.files.length})</span>${d.files.length ? `<ul class="adm-files">${d.files.map((x, j) => `<li><span class="adm-fname">${ico(x.type?.startsWith("image/") ? "image" : "file-text")} ${esc(x.name)} <span class="muted">${size(x.size)}</span>${x.seen === false ? ` <span class="badge accent" data-new="${x.id}">nouveau</span>` : ""}</span><span class="adm-fbtns"><button class="btn btn-ghost btn-sm" data-view="${d.id}|${j}">${ico("eye")} Voir</button><button class="btn btn-ghost btn-sm" data-dl="${d.id}|${j}">${ico("download")} Télécharger</button></span></li>`).join("")}</ul><div class="adm-viewer" id="v_${d.id}" hidden></div>` : `<p class="small muted" style="margin:0">Aucune pour l'instant.</p>`}</div>
          </div>
          <div class="adm-actions">
            <label class="small">Statut ${sel(STATUSES, d.status, `data-ds="${d.id}"`)}</label>
            <div class="adm-msg"><input data-note="${d.id}" placeholder="Message au client : merci d'envoyer…" aria-label="Message au client"><button class="btn btn-primary btn-sm" data-send="${d.id}">${ico("send")} Envoyer</button></div>
          </div>
          ${msgs.length ? `<p class="small muted" style="margin:10px 0 0">Dernier message envoyé${msgs[msgs.length - 1].at ? " le " + fdate(msgs[msgs.length - 1].at) : ""} : « ${esc(msgs[msgs.length - 1].text)} »</p>` : ""}
        </article>`;
      }).join("") : `<div class="card empty">${S.dossiers.length ? "Aucun dossier ne correspond." : "Aucun dossier pour l'instant. Un dossier est créé quand un client paie une vérification ou une prise en charge."}</div>`}`;
    pane.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { sessionStorage.setItem("pd_dfilter", b.dataset.f); refresh(); });
    const dq = pane.querySelector("#dq"); let t; dq.oninput = () => { clearTimeout(t); t = setTimeout(() => { sessionStorage.setItem("pd_dsearch", dq.value); refresh(); const v = pane.querySelector("#dq"); if (v) { v.focus(); v.setSelectionRange(v.value.length, v.value.length); } }, 300); };
    const pick = (key) => { const [id, j] = key.split("|"); const d = S.dossiers.find(x => x.id === id); return { d, x: d.files[+j] }; };
    // Pièce consultée : on la note comme vue, sans fermer l'aperçu
    const markSeen = (x) => { if (x.seen !== false) return; pane.querySelector(`[data-new="${x.id}"]`)?.remove(); Store.markSeen(x.id).catch(e => console.error(e)); };
    const getBlob = async (b, x) => {
      b.disabled = true;
      try { const blob = await Store.fileBlob(x); if (!blob) toast("Fichier introuvable, réessayez ou demandez au client de le renvoyer"); return blob; }
      catch (e) { toast(e.message); return null; }
      finally { b.disabled = false; }
    };
    pane.querySelectorAll("[data-view]").forEach(b => b.onclick = async () => {
      const { d, x } = pick(b.dataset.view), box = pane.querySelector(`#v_${d.id}`);
      const blob = await getBlob(b, x);
      if (!blob) return;
      if (box.dataset.url) URL.revokeObjectURL(box.dataset.url);
      const type = x.type || blob.type || "";
      const url = URL.createObjectURL(type && blob.type !== type ? new Blob([blob], { type }) : blob);
      box.dataset.url = url; box.hidden = false;
      box.innerHTML = `<div class="adm-viewer-bar"><strong>${esc(x.name)}</strong><span><a class="btn btn-ghost btn-sm" href="${url}" target="_blank" rel="noopener">${ico("external-link")} Ouvrir dans un onglet</a> <button class="btn btn-ghost btn-sm" data-close>${ico("x")} Fermer</button></span></div>
        ${type.startsWith("image/") ? `<img src="${url}" alt="${esc(x.name)}">` : type === "application/pdf" || /\.pdf$/i.test(x.name) ? `<iframe src="${url}" title="${esc(x.name)}"></iframe>` : `<p class="muted">Aperçu impossible pour ce type de fichier : utilisez « Télécharger ».</p>`}`;
      // Téléphone sans lecteur de PDF dans la page : la première page en image
      const cadre = box.querySelector("iframe");
      if (cadre && navigator.pdfViewerEnabled === false && typeof Scan !== "undefined") Scan.apercuPdf(blob).then(ap => {
        if (!ap || !cadre.isConnected) return;
        const im = new Image(); im.alt = x.name; im.src = URL.createObjectURL(ap.image); im.onload = () => URL.revokeObjectURL(im.src); cadre.replaceWith(im);
      });
      box.querySelector("[data-close]").onclick = () => { URL.revokeObjectURL(url); box.hidden = true; box.innerHTML = ""; delete box.dataset.url; };
      if (window.lucide) lucide.createIcons();
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
      markSeen(x);
    });
    pane.querySelectorAll("[data-dl]").forEach(b => b.onclick = async () => {
      const { x } = pick(b.dataset.dl), blob = await getBlob(b, x);
      if (!blob) return;
      const url = URL.createObjectURL(blob), link = Object.assign(document.createElement("a"), { href: url, download: x.name });
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      markSeen(x); toast("Téléchargement lancé");
    });
    pane.querySelectorAll("[data-ds]").forEach(s => s.onchange = () => { s.disabled = true; run(() => Store.setDossierStatus(s.dataset.ds, s.value), "Statut mis à jour"); });
    pane.querySelectorAll("[data-send]").forEach(b => b.onclick = () => {
      const i = pane.querySelector(`[data-note="${b.dataset.send}"]`), text = i.value.trim();
      if (!text) return toast("Écrivez d'abord le message");
      b.disabled = true;
      run(() => Store.addMessage(b.dataset.send, text), "Message envoyé au client");
    });
  }

  if (tab === "rdv") {
    const rs = S.rdvs.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    pane.innerHTML = rs.length ? `<div class="card table-wrap" style="padding:0"><table><thead><tr><th>Date</th><th>Client</th><th>Type</th><th>Conseiller</th><th>Sujet</th><th>Statut</th></tr></thead><tbody>
      ${rs.map(r => `<tr><td><strong>${fdate(r.date + "T12:00", { day: "numeric", month: "short" })} ${esc(r.time)}</strong></td>
        <td class="small">${esc(r.name)}<br>${esc(r.phone)}<br>${esc(r.email)}</td>
        <td class="small">${rdvType(r.type).label}<br>${esc(r.dur)} min</td>
        <td>${sel(ADVISORS.map(a => a.name), ADVISORS.find(a => a.id === r.advisor)?.name, `data-ra="${r.id}"`)}</td>
        <td class="small">${esc(demOf(r.demarche)?.title || "—")}${r.msg ? `<br><span class="muted">${esc(r.msg)}</span>` : ""}</td>
        <td>${sel(["en attente de paiement", "confirmé", "réalisé", "annulé"], r.status, `data-rs="${r.id}"`)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="card empty">Aucun rendez-vous.</div>`;
    pane.querySelectorAll("[data-rs]").forEach(s => s.onchange = () => { s.disabled = true; run(() => Store.setRdv(s.dataset.rs, { status: s.value }), "Mis à jour"); });
    pane.querySelectorAll("[data-ra]").forEach(s => s.onchange = () => { s.disabled = true; run(() => Store.setRdv(s.dataset.ra, { advisor: ADVISORS.find(a => a.name === s.value).id }), "Conseiller réattribué"); });
  }

  if (tab === "courriers") {
    const RED_STATUSES = ["demande de rédaction", "en rédaction", "envoyée par e-mail", "à expédier", "expédiée"];
    const ls = S.letters.filter(l => l.status !== "en attente de paiement").slice().reverse();
    pane.innerHTML = ls.length ? `<div class="card table-wrap" style="padding:0"><table><thead><tr><th>Date</th><th>Expéditeur / Destinataire</th><th>Envoi</th><th>Statut / suivi</th><th></th></tr></thead><tbody>
      ${ls.map(l => `<tr class="${["demande de rédaction", "à expédier"].includes(l.status) ? "row-todo" : ""}"><td class="small">${["demande de rédaction", "à expédier"].includes(l.status) ? '<span class="todo-dot" title="À traiter"></span>' : ""}${fdate(l.created)}</td><td class="small"><strong>${esc(l.sender?.name || cli(l.client)?.name || "—")}</strong><br>${ico("corner-down-right")} ${esc(l.dest?.nom || "—")}</td>
        <td class="small">${l.kind === "redaction" ? "<span class='badge accent'>Rédaction demandée</span><br>" : ""}${l.mode ? esc(letterMode(l.mode)?.label || l.mode) : "—"}</td>
        <td>${l.kind === "redaction" ? sel(RED_STATUSES.includes(l.status) ? RED_STATUSES : [l.status, ...RED_STATUSES], l.status, `data-ls="${l.id}" aria-label="Statut de la demande"`) : badge(l.status)}${l.mode !== "pdf" && l.status === "à expédier" ? `<div style="display:flex;gap:6px;margin-top:6px"><input data-trk="${l.id}" placeholder="N° de suivi / recommandé" aria-label="Numéro de suivi" style="padding:6px 8px"><button class="btn btn-primary btn-sm" data-ship="${l.id}">Expédiée</button></div>` : l.tracking ? `<br><span class="small">${esc(l.tracking)}</span>` : ""}</td>
        <td>${l.html ? `<button class="btn btn-ghost btn-sm" data-view="${l.id}">${l.kind === "redaction" ? "Voir la demande" : "Imprimer"}</button>` : ""}</td></tr>`).join("")}</tbody></table></div><div id="lv" style="margin-top:20px"></div>` : `<div class="card empty">Aucun courrier ni demande de rédaction.</div>`;
    pane.querySelectorAll("[data-ship]").forEach(b => b.onclick = () => {
      const tracking = pane.querySelector(`[data-trk="${b.dataset.ship}"]`).value.trim();
      b.disabled = true;
      run(() => Store.setLetter(b.dataset.ship, { tracking, status: "expédiée" }), "Courrier marqué comme expédié");
    });
    pane.querySelectorAll("[data-ls]").forEach(s => s.onchange = () => { s.disabled = true; run(() => Store.setLetter(s.dataset.ls, { status: s.value }), "Statut mis à jour"); });
    // Le HTML du courrier est produit par le site lui-même (modèle de lettre)
    pane.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { const l = S.letters.find(x => x.id === b.dataset.view); pane.querySelector("#lv").innerHTML = l.html || ""; if (l.kind !== "redaction") setTimeout(() => window.print(), 50); });
  }

  if (tab === "commandes") {
    const ref = (o) => String(o.id).slice(0, 8).toUpperCase();
    pane.innerHTML = S.orders.length ? `<div class="card table-wrap" style="padding:0"><table><thead><tr><th>Réf.</th><th>Date</th><th>Client</th><th>Prestations</th><th>Paiement</th><th>Total</th></tr></thead><tbody>
      ${S.orders.slice().reverse().map(o => `<tr><td class="small">${esc(ref(o))}</td><td class="small">${fdate(o.date)}</td><td class="small">${esc(cli(o.client)?.name || "")}</td><td class="small">${o.items.map(i => esc(i.title)).join("<br>")}</td><td class="small">${esc(o.payment)}</td><td><strong>${euro(o.total)}</strong></td></tr>`).join("")}
      <tr class="total-row"><td colspan="5">Total encaissé</td><td>${euro(S.orders.reduce((t, o) => t + o.total, 0))}</td></tr></tbody></table></div>` : `<div class="card empty">Aucune commande.</div>`;
  }

  if (tab === "clients" && !PAID_OFFERS) {
    // Liste simple : seuls les clients qui ont envoyé un premier message (une demande)
    // apparaissent ici. Un compte créé sans message ne crée ni fiche ni alerte :
    // l'ouverture commence au premier message envoyé.
    let people = S.users.filter(u => !u.role || u.role === "client");
    pane.innerHTML = `<div class="card"><p class="muted">Chargement…</p></div>`;
    Promise.all([
      sb.from("chats").select("id,client,owner,updated_at").order("updated_at", { ascending: false }),
      sb.from("clients_vus").select("client,seen_by,seen_at"),
      sb.rpc("staff_directory"),
    ]).then(([{ data }, { data: vus }, { data: staff }]) => {
      // Non-gérant : seulement mes clients et les sans-responsable
      const lastChat = {}; (data || []).filter(c => Store.isGerant() || !c.owner || c.owner === me.id)
        .forEach(c => { if (!lastChat[c.client]) lastChat[c.client] = c.id; });
      people = people.filter(u => lastChat[u.id]); // pas de message envoyé = pas encore d'ouverture
      const vu = Object.fromEntries((vus || []).map(v => [v.client, v]));
      const who = (id) => id === me.id ? "vous" : (staff || []).find(t => t.id === id)?.first_name || "un conseiller";
      const seenLine = (u) => vu[u.id]
        ? `<span class="small muted">${ico("eye")} Ouvert par ${esc(who(vu[u.id].seen_by))}, le ${fdate(vu[u.id].seen_at)}</span>`
        : `<span class="small client-new">${ico("circle-dot")} Premier message reçu, pas encore ouvert</span>`;
      // Les clients pas encore ouverts d'abord
      people.sort((a, b) => (!!vu[a.id]) - (!!vu[b.id]));
      const ini = (u) => ((u.first || "")[0] || "") + ((u.last || "")[0] || "") || "?";
      pane.innerHTML = people.length ? `<ul class="inbox-list client-list">${people.map(u => `<li>${lastChat[u.id]
        ? `<a class="inbox-item ${vu[u.id] ? "" : "unread"}" href="#/admin/chat/${lastChat[u.id]}" data-seen="${u.id}">` : `<div class="inbox-item ${vu[u.id] ? "" : "unread"}">`}
          <span class="avatar" aria-hidden="true">${esc(ini(u).toUpperCase())}</span>
          <span class="inbox-text"><span class="inbox-top"><strong>${esc(u.name)}</strong><span class="small muted">${u.created ? "inscrit le " + fdate(u.created) : ""}</span></span>
            <span class="small muted">${esc(u.email || "")}${u.phone ? " · " + esc(u.phone) : ""}</span>
            ${seenLine(u)}
            <span class="small">${lastChat[u.id] ? `${ico("folder-open")} Ouvrir sa fiche` : `<span class="muted">Pas encore de demande</span>${vu[u.id] ? "" : ` <button type="button" class="btn btn-ghost btn-sm" data-mark-seen="${u.id}">${ico("eye")} Marquer comme vu</button>`}`}</span></span>
        ${lastChat[u.id] ? "</a>" : "</div>"}</li>`).join("")}</ul>` : `<div class="card empty">Aucun client n'a encore envoyé de message.</div>`;
      // L'administrateur regarde sans marquer le client comme « ouvert » pour l'équipe
      if (!Store.isAdmin()) pane.querySelectorAll("[data-seen]").forEach(a => a.addEventListener("click", () => { sb.rpc("client_mark_seen", { p_client: a.dataset.seen }); }));
      pane.querySelectorAll("[data-mark-seen]").forEach(b => b.onclick = async () => {
        b.disabled = true;
        const { error } = await sb.rpc("client_mark_seen", { p_client: b.dataset.markSeen });
        if (error) { toast("Impossible, réessayez"); b.disabled = false; return; }
        refresh();
      });
      if (window.lucide) lucide.createIcons();
    });
    return;
  }

  if (tab === "clients") {
    const ROLE = { client: "client", conseiller: "conseiller", gerant: "gérant" };
    pane.innerHTML = S.users.length ? `<div class="card table-wrap" style="padding:0"><table><thead><tr><th>Client</th><th>Type</th><th>Rôle</th><th>Inscrit le</th><th>Dossiers</th><th>CA</th></tr></thead><tbody>
      ${S.users.map(u => `<tr><td><strong>${esc(u.name)}</strong>${u.birth ? ` <span class="small muted">· né(e) le ${fdate(u.birth + "T12:00")}</span>` : ""}<br><span class="small muted">${esc(u.email)} ${esc(u.phone)}</span>${u.homonym ? `<br><span class="badge warn" title="Même prénom et même nom qu'un autre compte, date de naissance différente">homonyme à vérifier</span>` : ""}</td><td>${esc(u.type || "—")}</td>
        <td>${u.role && u.role !== "client" ? `<span class="badge accent">${esc(ROLE[u.role] || u.role)}</span>` : "client"}</td><td class="small">${u.created ? fdate(u.created) : "—"}</td>
        <td>${S.dossiers.filter(d => d.client === u.id).length}</td><td>${euro(S.orders.filter(o => o.client === u.id).reduce((t, o) => t + o.total, 0))}</td></tr>`).join("")}</tbody></table></div>` : `<div class="card empty">Aucun client.</div>`;
  }

  if (tab === "tarifs") {
    const num = (v, attr) => `<input type="number" min="0" step="1" value="${v ?? ""}" ${attr} style="width:90px;padding:6px 8px">`;
    pane.innerHTML = `<div class="notice info" style="margin-bottom:16px">Les prix modifiés ici s'appliquent immédiatement sur tout le site. Un seul prix par démarche : c'est celui que voit le client sur la page Tarifs, et celui que le conseiller met dans ses devis. Le client parle gratuitement avec son conseiller jusqu'à ce que le prix lui soit annoncé.</div>
      <div class="card table-wrap" style="padding:0"><table><thead><tr><th>Démarche</th><th>Prix (€)</th></tr></thead><tbody>
      ${DEMARCHES.map(d => `<tr><td>${esc(d.title)}</td><td>${num(Store.demPrice(d, "complet"), `data-p="${d.id}" data-f="complet" aria-label="Prix de ${esc(d.title)}"`)}</td></tr>`).join("")}</tbody></table></div>
      <div class="grid-2" style="margin-top:20px">
        <div class="card"><h3>Courriers</h3><p class="small muted">Laissez vide pour afficher « à définir ». Le tarif La Poste s'ajoute aux envois par courrier.</p>${[["service", LETTER_SERVICE.label, Store.letterServicePrice()], ...Object.entries(LETTER_TARIFS).filter(([, t]) => t.postal).map(([k, t]) => [k, "Supplément " + t.label.toLowerCase(), Store.letterPrice(k)])].map(([k, label, p]) => `<div class="field" style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span class="small">${esc(label)}</span><input type="number" min="0" step="0.1" value="${p ?? ""}" placeholder="à définir" data-l="${k}" aria-label="${esc(label)}" style="width:110px;padding:6px 8px"></div>`).join("")}</div>
        <div class="card"><h3>Rendez-vous</h3>${RDV_DURATIONS.map(r => `<div class="field" style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span class="small">${esc(r.label)}</span>${num(Store.rdvPrice(r.id), `data-r="${r.id}" aria-label="${esc(r.label)}"`)}</div>`).join("")}</div></div>`;
    const v = (i) => Math.max(0, parseFloat(i.value) || 0);
    const save = (key, value) => run(() => Store.setPrice(key, value), "Tarif enregistré");
    pane.querySelectorAll("[data-p]").forEach(i => i.onchange = () => save(`dem:${i.dataset.p}:${i.dataset.f}`, v(i)));
    pane.querySelectorAll("[data-l]").forEach(i => i.onchange = () => save(`letter:${i.dataset.l}`, i.value.trim() === "" ? null : v(i)));
    pane.querySelectorAll("[data-r]").forEach(i => i.onchange = () => save(`rdv:${i.dataset.r}`, v(i)));
    if (typeof Devis !== "undefined") Devis.tarifsPane(pane);
    if (typeof Traduction !== "undefined") Traduction.reglage(pane);
  }
};


/* ---------------------------------------------------------
   Onglet « Équipe » (gérant) : créer les comptes des conseillers,
   changer un mot de passe, désactiver / réactiver un compte.
   Le conseiller se connecte avec son identifiant (ex. « sarah »).
   --------------------------------------------------------- */
const STAFF_DOMAIN = "equipe.papiers-demarches.fr";
const loginFrom = (first) => (first || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9.\-]+/g, "").slice(0, 31);
const newPassword = () => { // 10 caractères faciles à dicter (sans 0/O, 1/l/I)
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", a = new Uint32Array(10); crypto.getRandomValues(a);
  return Array.from(a, n => abc[n % abc.length]).join("");
};
async function teamCall(body) {
  const { data, error } = await sb.functions.invoke("equipe", { body });
  if (error || !data?.ok) {
    let msg = data?.erreur || "L'opération n'a pas abouti, réessayez";
    try { const j = await error?.context?.json(); if (j?.erreur) msg = j.erreur; } catch {}
    throw new Error(msg);
  }
  return data;
}
/* QR code : ouvrir l'espace conseiller sur un téléphone, puis l'ajouter à l'écran d'accueil (page Équipe) */
const qrCard = () => (() => { /* QR code : ouvrir le site sur un téléphone, puis l'ajouter à l'écran d'accueil */
      if (!window.qrcode || typeof SITE_URL === "undefined") return "";
      const qr = qrcode(0, "M"); qr.addData(SITE_URL + "conseiller/?installer"); qr.make();
      return `<div class="card adm-qr" style="margin-top:20px">
        <div class="adm-qr-code">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
        <div><h3>${ico("smartphone")} L'appli conseiller sur votre téléphone</h3>
          <p>Scannez ce code avec l'appareil photo du téléphone. L'espace conseiller s'ouvre avec un bandeau <strong>« Installer »</strong> en bas : touchez-le, et l'icône foncée « P&amp;D Conseiller » arrive sur l'écran d'accueil. Si le bandeau ne vient pas :</p>
          <ul class="small" style="margin:0 0 10px;padding-left:18px"><li><strong>iPhone</strong> (Safari) : bouton Partager, puis « Sur l'écran d'accueil ».</li><li><strong>Android</strong> (Chrome) : menu ⋮, puis « Ajouter à l'écran d'accueil ».</li></ul>
          <p class="small muted" style="margin:0">Adresse : <a href="${esc(SITE_URL)}conseiller/">${esc(SITE_URL)}conseiller/</a></p></div></div>`; })();

/* ---------------------------------------------------------
   Page « Administration » : seulement pour l'administrateur.
   Tout ce qui lui est réservé, au même endroit, sur téléphone aussi.
   --------------------------------------------------------- */
async function administrationPane(pane) {
  const tuile = (href, icone, titre, texte, n) => `<li><a class="adm-tuile" href="${href}"><span class="adm-tuile-ico">${ico(icone)}</span>
    <span><strong>${titre}${n ? ` <span class="badge warn">${n} à traiter</span>` : ""}</strong><span class="small muted">${texte}</span></span>${ico("chevron-right")}</a></li>`;
  const [{ count }, { data: dts }] = await Promise.all([
    sb.from("admin_sujets").select("id", { count: "exact", head: true }).in("statut", ["reçu", "en cours"]),
    sb.from("demandes_tarif").select("id,chat_id,description,created_at").eq("statut", "en attente").order("created_at")]);
  if (!pane.isConnected) return;
  pane.innerHTML = `<div class="card adm-moi"><h2>${ico("shield")} Vous êtes l'administrateur</h2>
      <p class="small muted" style="margin:0">Vous gérez tout, sans recevoir les demandes ni les alertes des clients : c'est le travail des conseillers. Cette page n'est visible que par vous.</p></div>
    ${dts?.length ? `<div class="card team-card"><h3 style="margin-top:0">${ico("tag")} Demandes de prix en attente (${dts.length})</h3>
      <p class="small muted" style="margin:0 0 10px">Vos gérants y répondent. S'il n'y en a pas, c'est à vous de donner le prix, dans le dossier.</p>
      <ul class="adm-tuiles">${dts.map(d => tuile("#/admin/chat/" + esc(d.chat_id), "tag", esc(d.description), "Demandé le " + esc(new Date(d.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })))).join("")}</ul></div>` : ""}
    <ul class="adm-tuiles">
      ${tuile("#/admin/support", "inbox", "Demandes des gérants", "Problèmes du site, questions, idées", count)}
      ${tuile("#/admin/chat", "eye", "Suivi des clients", "Regarder ou intervenir, quand vous le voulez")}
      ${tuile("#/admin/equipe", "users-round", "Équipe", "Comptes, gérants, couleurs, sauvegarde")}
      ${tuile("#/admin/tarifs", "tag", "Tarifs", "Prix des démarches et autres prestations")}
      ${tuile("#/admin/ouverture", "calendar-clock", "Ouverture et maintenance", "Horaires, congés, fermer le site")}
      ${tuile("#/admin/depots", "store", "Boutique", "Documents déposés en boutique")}
    </ul>
    <div class="card team-card">
      <h3 style="margin-top:0">${ico("flask-conical")} Faire un test complet</h3>
      <p class="small muted" style="margin:0 0 10px">Trois comptes de test, chacun dans son onglet : écrivez comme client, répondez comme conseiller, demandez au gérant. Ils ne voient que le client de test ; votre vraie équipe et vos vrais clients ne sont jamais dérangés.</p>
      <div class="btn-row">
        <button class="btn btn-primary btn-sm" data-test="client">${ico("user-round")} Client de test</button>
        <button class="btn btn-primary btn-sm" data-test="conseiller">${ico("headset")} Conseiller de test</button>
        <button class="btn btn-primary btn-sm" data-test="gerant">${ico("shield-check")} Gérant de test</button></div>
      <h4 style="margin:18px 0 4px">Qui a été prévenu ?</h4>
      <p class="small muted" style="margin:0 0 8px">Ce que chaque action du test a déclenché. La liste se met à jour toute seule.</p>
      <div id="testJournal" aria-live="polite"><p class="small muted">Chargement…</p></div></div>
    <div id="controleTrad"></div>`;
  ControleTrad.afficher(pane.querySelector("#controleTrad"));
  pane.querySelectorAll("[data-test]").forEach(b => b.onclick = () => ouvrirTest(b));
  const journal = async () => {
    const box = pane.querySelector("#testJournal"); if (!box) return false;
    const { data, error } = await sb.from("test_journal").select("*").order("id", { ascending: false }).limit(30);
    if (!box.isConnected) return false;
    box.innerHTML = error ? `<p class="small muted">La liste n'a pas pu être chargée.</p>`
      : !data?.length ? `<p class="small muted">Rien pour l'instant : ouvrez le client de test et envoyez une demande.</p>`
      : `<ul class="hist-list">${data.map(x => `<li><span>${ico("bell")} <strong>${esc(x.qui)}</strong> : ${esc(x.titre)}${x.detail ? `<br><span class="small muted">${esc(x.detail)}</span>` : ""}</span><span class="small muted">${esc(new Date(x.at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</span></li>`).join("")}</ul>`;
    if (window.lucide) lucide.createIcons();
    return true;
  };
  journal();
  const minuteur = setInterval(() => { if (!pane.isConnected || !pane.querySelector("#testJournal")) return clearInterval(minuteur); if (!document.hidden) journal(); }, 8000);
}
// Ouvre un compte de test dans un nouvel onglet, déjà connecté
async function ouvrirTest(b) {
  const r = b.dataset.test; b.disabled = true;
  const w = window.open("about:blank", "_blank"); // ouvert tout de suite (sinon le navigateur le bloque)
  try {
    const t = await teamCall(r === "client" ? { action: "test_client" } : { action: "test_equipe", role: r });
    localStorage.setItem(r === "client" ? "pd_test_th" : Essai.cleJeton(r), t.token_hash);
    const url = new URL(r === "client" ? "../#/compte" : "?essai=" + r + "#/admin/chat", location.origin + location.pathname).href;
    if (w) w.location.href = url; else location.href = url;
  } catch (e) { if (w) w.close(); toast(e.message || "Test impossible pour le moment"); }
  finally { b.disabled = false; }
}

/* Équipe : messages et membres au même endroit. Les membres (comptes) ne concernent que les gérants et l'administrateur. */
function ongletsEquipe(tab, ouverte) {
  const pane = `<section id="pane"></section>`;
  if (!["messages", "equipe"].includes(tab) || !Store.isGerant()) return pane;
  const lien = (k, icone, nom) => `<a class="seg ${k === tab ? "on" : ""}" href="#/admin/${k}"${k === tab ? ' aria-current="page"' : ""}>${ico(icone)} ${nom}</a>`;
  return `<div class="equipe-col${ouverte ? " conv-ouverte" : ""}"><nav class="segs equipe-segs" aria-label="Équipe">${lien("messages", "messages-square", "Messages")}${lien("equipe", "users-round", "Membres")}</nav>${pane}</div>`;
}

async function teamPane(pane) {
  pane.innerHTML = `<div class="card"><p class="muted">Chargement…</p></div>`;
  const { data, error } = await sb.rpc("staff_directory");
  if (error) { pane.innerHTML = `<div class="card empty">La liste de l'équipe n'a pas pu être chargée.</div>`; return; }
  const me = Store.me(), people = (data || []).filter(p => !Store.s.users.find(u => u.id === p.id)?.test); // comptes de test : page Administration
  const reload = () => teamPane(pane);
  const admin = Store.isAdmin();
  const ROLE = (p) => p.role === "admin" ? "Administrateur" : p.role === "gerant" ? "Gérant" : p.gender === "f" ? "Conseillère" : "Conseiller";
  pane.innerHTML = `<div class="card team-card save-card">
      <h3 style="margin-top:0">${ico("hard-drive-download")} Sauvegarde</h3>
      <p class="small muted" style="margin:0 0 10px">Télécharge tous les dossiers dans un seul fichier .zip, rangés par client : conversations lisibles et imprimables, documents et paiements. Rangez-le sur votre ordinateur, une clé USB ou un Drive.</p>
      <button class="btn btn-primary btn-sm" id="saveAll">${ico("download")} Tout sauvegarder</button>
      <span class="small muted" id="saveStep" aria-live="polite"></span>
      <div class="autosave" id="autoBox"></div>
    </div>
    <div class="card team-card">
      <h3 style="margin-top:0">${ico("users-round")} L'équipe (${people.filter(p => p.active).length})</h3>
      <p class="small muted" style="margin:0 0 10px">Chacun a sa couleur : elle s'affiche à côté de son nom dans les demandes, les clients et l'historique des dossiers, pour voir d'un coup d'œil qui suit quel client. Les clients ne la voient jamais. Changez-la avec le menu « Couleur ».</p>
      <ul class="team-list">${people.map(p => `<li class="team-row${p.active ? "" : " off"}">
        <span class="avatar${couleurOk(p.couleur) ? " avatar-c" : ""}" aria-hidden="true"${couleurOk(p.couleur) ? ` style="--pc:${p.couleur}"` : ""}>${esc(((p.first_name || "?")[0] + ((p.last_name || "")[0] || "")).toUpperCase())}</span>
        <span class="team-who"><strong>${esc(p.first_name || "")} ${esc(p.last_name || "")}</strong>
          <span class="small muted">${ROLE(p)}${p.login ? " · identifiant <code>" + esc(p.login) + "</code>" : ""}</span>
          ${p.active ? "" : `<span class="badge warn">Désactivé</span>`}
          <label class="team-coul small">${pastille(p.couleur)}<span>Couleur</span>
            <select data-coul="${p.id}" aria-label="Couleur de ${esc(p.first_name || "")}">${COULEURS.map(x => `<option value="${x.c}" ${x.c === p.couleur ? "selected" : ""}>${x.nom}${people.some(o => o.id !== p.id && o.active && o.couleur === x.c) ? " (déjà prise)" : ""}</option>`).join("")}</select></label></span>
        ${p.id !== me.id && p.active && typeof Equipe !== "undefined" ? `<span class="team-ecrire"><button class="btn btn-primary btn-sm" data-ecrire="${p.id}">${ico("message-circle")} Écrire à ${esc(p.first_name || "ce collègue")}</button>${admin && p.role !== "admin" ? `<button class="btn btn-ghost btn-sm" data-place="${p.id}" data-prenom="${esc(p.first_name || "ce membre")}">${ico("eye")} Voir à sa place</button>` : ""}</span>` : ""}
        ${p.id === me.id || (p.role === "gerant" && !admin) ? "" : `<span class="team-acts">
          ${admin && p.active ? `<button class="btn btn-ghost btn-sm" data-role="${p.id}" data-v="${p.role === "gerant" ? "conseiller" : "gerant"}">${p.role === "gerant" ? ico("shield-minus") + " Retirer gérant" : ico("shield-plus") + " Nommer gérant"}</button>` : ""}
          <button class="btn btn-ghost btn-sm" data-pw="${p.id}">${ico("key-round")} Changer le mot de passe</button>
          <button class="btn btn-ghost btn-sm" data-on="${p.id}" data-v="${p.active ? "disable" : "enable"}">${p.active ? ico("user-x") + " Désactiver" : ico("user-check") + " Réactiver"}</button>
          <button class="btn btn-ghost btn-sm team-del" data-del="${p.id}">${ico("trash-2")} Supprimer</button></span>`}
        <div class="team-pwbox" id="pw_${p.id}" hidden></div></li>`).join("")}</ul></div>
    <form class="card stack team-add" id="tAdd" novalidate>
      <h3 style="margin:0">${ico("user-plus")} Ajouter un conseiller</h3>
      <div class="grid-2">
        <div class="field"><label for="tFirst">Prénom</label><input id="tFirst" required autocomplete="off"></div>
        <div class="field"><label for="tLast">Nom</label><input id="tLast" autocomplete="off"></div></div>
      <div class="grid-2">
        <div class="field"><label for="tLogin">Identifiant de connexion</label><input id="tLogin" required autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off"><span class="small muted">Lettres minuscules, chiffres, point ou tiret. Ex. : sarah, sarah.b</span></div>
        <div class="field"><label for="tPw">Mot de passe</label><div class="team-pwrow"><input id="tPw" required autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" minlength="8"><button type="button" class="btn btn-ghost btn-sm" id="tGen">${ico("dices")} Générer</button></div><span class="small muted">8 caractères minimum. Notez-le pour le donner au conseiller.</span></div></div>
      <div class="grid-2">
        <div class="field"><label for="tMail">E-mail pour les alertes <span class="muted">(facultatif)</span></label><input id="tMail" type="email" autocomplete="off"></div>
        <div class="field"><label for="tGender">Affichage <span class="muted">(facultatif)</span></label><select id="tGender"><option value="">—</option><option value="m">Conseiller</option><option value="f">Conseillère</option></select></div></div>
      <button class="btn btn-primary">${ico("user-plus")} Créer le compte</button>
    </form>${qrCard()}`;
  const $ = (s) => pane.querySelector(s);
  // « Écrire » : ouvre la conversation à deux déjà prévue dans l'onglet Messages
  pane.querySelectorAll("[data-place]").forEach(b => b.onclick = () => Place.entrer(b.dataset.place, b.dataset.prenom));
  pane.querySelectorAll("[data-ecrire]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { data: tid, error } = await sb.rpc("team_duo", { p_other: b.dataset.ecrire });
    b.disabled = false;
    if (error || !tid) return toast(error?.message || "Conversation impossible");
    location.hash = "#/admin/messages/" + tid;
  });
  pane.querySelectorAll("[data-coul]").forEach(sel => sel.onchange = async () => {
    const { error } = await sb.rpc("couleur_choisir", { p_id: sel.dataset.coul, p_couleur: sel.value });
    if (error) { toast("Changement impossible : " + error.message); return reload(); }
    toast("Couleur enregistrée"); reload();
  });
  $("#saveAll").onclick = async () => {
    const b = $("#saveAll"), step = $("#saveStep"); b.disabled = true;
    try {
      const r = await Sauvegarde.tout((i, n) => { step.textContent = ` Préparation : dossier ${i} sur ${n}…`; });
      step.textContent = " Création du fichier…";
      Sauvegarde.save(r.blob, r.name);
      step.textContent = ` ${r.count} dossier${r.count > 1 ? "s" : ""} sauvegardé${r.count > 1 ? "s" : ""}${r.miss ? ` (${r.miss} document${r.miss > 1 ? "s" : ""} introuvable${r.miss > 1 ? "s" : ""})` : ""}.`;
    } catch (e) { toast(e.message); step.textContent = ""; }
    b.disabled = false;
  };
  // Sauvegarde automatique dans un dossier de cet ordinateur
  const autoBox = $("#autoBox");
  const drawAuto = async () => {
    const A = Sauvegarde.auto, st = await A.status();
    if (!st.supported) { autoBox.innerHTML = `<h4>${ico("calendar-clock")} Sauvegarde automatique</h4><p class="small muted">Disponible avec Chrome ou Edge sur un ordinateur.</p>`; return; }
    const last = st.last ? new Date(st.last).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : null;
    autoBox.innerHTML = `<h4>${ico("calendar-clock")} ${st.auto ? "Sauvegarde automatique" : "Copie sur cet ordinateur"}</h4>${st.dir
      ? `<p class="small">${st.auto ? `<span class="badge ok">Activée</span> Chaque changement est recopié tout seul dans <strong>« ${esc(st.dir)} › Sauvegardes Papiers et Démarches »</strong>, environ une minute après, et quand vous vous déconnectez.` : `<span class="badge">À la main</span> Pour l'administrateur, la copie dans <strong>« ${esc(st.dir)} › Sauvegardes Papiers et Démarches »</strong> se fait avec le bouton ci-dessous. Seuls les gérants ont la copie automatique.`} Un dossier par client, sans doublon. Rien n'y est jamais effacé.</p>
         <p class="small muted">${last ? "Dernière sauvegarde : " + esc(last) + "." : "Pas encore de sauvegarde."}</p>
         <div class="btn-row"><button class="btn btn-ghost btn-sm" data-auto="now">${ico("refresh-cw")} Sauvegarder maintenant</button>
           <button class="btn btn-ghost btn-sm" data-auto="pick">${ico("folder-cog")} Changer de dossier</button>
           <button class="btn btn-ghost btn-sm" data-auto="off">${ico("x")} Arrêter</button></div>`
      : `<p class="small muted">Choisissez un dossier de cet ordinateur (par exemple « Documents ») : un dossier « Sauvegardes Papiers et Démarches » y sera créé, avec un dossier par client (ses conversations et ses documents)${st.auto ? ", mis à jour tout seul tant que l'espace conseiller est ouvert" : ""}. Choisissez un ordinateur protégé par un mot de passe : ces copies contiennent des pièces d'identité.</p>
         <button class="btn btn-primary btn-sm" data-auto="pick">${ico("folder-plus")} Choisir le dossier</button>`}`;
    autoBox.querySelectorAll("[data-auto]").forEach(b => b.onclick = async () => {
      const k = b.dataset.auto; b.disabled = true;
      try {
        if (k === "pick") { await A.chooseDir(); toast("Dossier choisi : première sauvegarde en cours…"); await A.runNow(true, (i, n) => { $("#saveStep").textContent = ` Sauvegarde : dossier ${i} sur ${n}…`; }); $("#saveStep").textContent = ""; toast("Sauvegarde faite dans le dossier choisi"); }
        if (k === "now") { await A.runNow(true, (i, n) => { $("#saveStep").textContent = ` Sauvegarde : dossier ${i} sur ${n}…`; }); $("#saveStep").textContent = ""; toast("Sauvegarde faite"); }
        if (k === "off" && confirm("Arrêter la sauvegarde automatique ? Les sauvegardes déjà faites restent dans le dossier.")) { await A.off(); toast("Sauvegarde automatique arrêtée"); }
      } catch (e) { if (e.name !== "AbortError") toast(e.message); $("#saveStep").textContent = ""; }
      drawAuto();
    });
  };
  drawAuto();
  let loginTouched = false;
  $("#tLogin").oninput = () => { loginTouched = true; };
  $("#tFirst").oninput = () => { if (!loginTouched) $("#tLogin").value = loginFrom($("#tFirst").value); };
  $("#tGen").onclick = () => { $("#tPw").value = newPassword(); };
  $("#tAdd").onsubmit = async (e) => {
    e.preventDefault();
    const b = { action: "create", first_name: $("#tFirst").value.trim(), last_name: $("#tLast").value.trim(), login: $("#tLogin").value.trim().toLowerCase(),
      password: $("#tPw").value, alert_email: $("#tMail").value.trim(), gender: $("#tGender").value };
    if (!b.first_name || !b.login || !b.password) return toast("Indiquez le prénom, l'identifiant et le mot de passe");
    if (!confirm(`Créer le compte de ${b.first_name} ?\n\nIdentifiant : ${b.login}\nMot de passe : ${b.password}\n\nNotez ces deux informations pour les lui donner.`)) return;
    const btn = e.submitter || $("#tAdd button.btn-primary"); btn.disabled = true;
    try { await teamCall(b); toast("Compte de " + b.first_name + " créé"); reload(); }
    catch (err) { toast(err.message); btn.disabled = false; }
  };
  pane.querySelectorAll("[data-pw]").forEach(btn => btn.onclick = () => {
    const box = $("#pw_" + btn.dataset.pw); box.hidden = !box.hidden; if (box.hidden) return;
    box.innerHTML = `<div class="team-pwrow"><input aria-label="Nouveau mot de passe" placeholder="Tapez le mot de passe de votre choix" minlength="8" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"><button type="button" class="btn btn-ghost btn-sm" data-gen>${ico("dices")} Générer</button><button type="button" class="btn btn-primary btn-sm" data-save>${ico("check")} Enregistrer</button></div><p class="small muted" style="margin:6px 0 0">8 caractères minimum. Attention : les majuscules et les espaces comptent.</p>`;
    if (window.lucide) lucide.createIcons();
    box.querySelector("input").focus();
    box.querySelector("[data-gen]").onclick = () => { box.querySelector("input").value = newPassword(); };
    box.querySelector("[data-save]").onclick = async (ev) => {
      const pw = box.querySelector("input").value;
      if (pw.length < 8) return toast("8 caractères minimum");
      if (!confirm("Remplacer le mot de passe par : " + pw + " ?\n\nNotez-le pour le donner au conseiller.")) return;
      ev.target.disabled = true;
      try { await teamCall({ action: "password", id: btn.dataset.pw, password: pw }); toast("Mot de passe changé"); box.hidden = true; }
      catch (err) { toast(err.message); ev.target.disabled = false; }
    };
  });
  pane.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => {
    const p = people.find(x => x.id === btn.dataset.del);
    if (!confirm(`Supprimer définitivement le compte de ${p.first_name} ${p.last_name || ""} ?\n\n• Il ne pourra plus se connecter et son identifiant sera libéré.\n• Ses dossiers clients ne sont PAS effacés : ils repassent « sans responsable » et toute l'équipe les voit.\n• Ses messages restent, signés « Ancien collègue ». Ses conversations privées à deux sont effacées.\n\nCette action ne peut pas être annulée. (Pour une absence, préférez « Désactiver ».)`)) return;
    btn.disabled = true;
    try { await teamCall({ action: "delete", id: p.id }); toast("Compte de " + p.first_name + " supprimé"); reload(); }
    catch (err) { toast(err.message); btn.disabled = false; }
  });
  pane.querySelectorAll("[data-on]").forEach(btn => btn.onclick = async () => {
    const p = people.find(x => x.id === btn.dataset.on), off = btn.dataset.v === "disable";
    if (!confirm(off ? `Désactiver le compte de ${p.first_name} ? Il ne pourra plus se connecter. Ses dossiers restent visibles par l'équipe.` : `Réactiver le compte de ${p.first_name} ?`)) return;
    btn.disabled = true;
    try { await teamCall({ action: btn.dataset.v, id: p.id }); toast(off ? "Compte désactivé" : "Compte réactivé"); reload(); }
    catch (err) { toast(err.message); btn.disabled = false; }
  });  // Administrateur seulement : nommer un gérant (prix, suppressions, tous les dossiers) ou le remettre conseiller
  pane.querySelectorAll("[data-role]").forEach(btn => btn.onclick = async () => {
    const p = people.find(x => x.id === btn.dataset.role), up = btn.dataset.v === "gerant";
    if (!confirm(up ? `Nommer ${p.first_name} gérant ?\n\nIl pourra changer les prix, supprimer des dossiers et voir tous les dossiers de l'équipe.` : `Retirer le rôle de gérant à ${p.first_name} ? Il redevient conseiller.`)) return;
    btn.disabled = true;
    try { await teamCall({ action: "role", id: p.id, role: btn.dataset.v }); toast(up ? p.first_name + " est maintenant gérant" : p.first_name + " redevient conseiller"); reload(); }
    catch (err) { toast(err.message); btn.disabled = false; }
  });
}
