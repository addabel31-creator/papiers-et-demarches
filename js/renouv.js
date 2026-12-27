/* =========================================================
   Rappels de renouvellement : un document, sa date d'expiration, des dates de rappel.
   - Équipe : depuis un dossier arrivé trop tôt (il passe « En attente »), la fiche client,
     ou « Outils › Renouvellements à venir ».
   - Client : dans « Mon espace », il voit ses rappels, en ajoute, et reprend son dossier.
   Les e-mails et les alertes partent du serveur (fonction « rappels »).
   ========================================================= */
const Renouv = (() => {
  // Dates proposées avant l'expiration : m = mois, j = jours. Le conseiller peut toujours les changer.
  // Séjour : dépôt officiel entre 4 et 2 mois avant. Carte d'identité : dans l'année qui précède. Le reste est indicatif.
  const DOCS = [
    ["sejour", "Carte de séjour", ["m5", "m4", "m3"]],
    ["resident", "Carte de résident (10 ans)", ["m5", "m4", "m3"]],
    ["visa", "Visa long séjour", ["m5", "m4", "m3"]],
    ["recepisse", "Récépissé ou attestation de prolongation", ["j45", "j30", "j15"]],
    ["identite", "Carte d'identité", ["m6", "m3", "m1"]],
    ["passeport", "Passeport", ["m6", "m3", "m1"]],
    ["permis", "Permis de conduire", ["m6", "m3", "m1"]],
    ["sante", "Complémentaire santé ou AME", ["m4", "m3", "m2"]],
    ["mdph", "Décision MDPH (handicap)", ["m8", "m6", "m4"]],
    ["autre", "Autre document", ["m3", "m2", "m1"]],
  ];
  const equipe = () => ESPACE === "conseiller";
  const icones = () => { if (window.lucide) lucide.createIcons(); };
  const auj = () => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const nom = (r) => r.doc === "autre" ? `<span translate="no">${esc(r.nom)}</span>` : `<span>${esc(DOCS.find(d => d[0] === r.doc)?.[1] || "Document")}</span>`;
  const jour = (d) => `<strong translate="no" class="rn-date">${esc(fdate(d + "T12:00"))}</strong>`;
  const avant = (exp, quoi) => {
    const [y, m, d] = exp.split("-").map(Number), n = Number(quoi.slice(1));
    const x = quoi[0] === "j" ? new Date(Date.UTC(y, m - 1, d - n)) : new Date(Date.UTC(y, m - 1 - n, Math.min(d, new Date(Date.UTC(y, m - n, 0)).getUTCDate())));
    return x.toISOString().slice(0, 10);
  };
  const proposer = (doc, exp) => {
    const v = (DOCS.find(d => d[0] === doc)?.[2] || []).map(q => avant(exp, q)).filter(d => d >= auj());
    return v.length ? v : [auj()]; // tout est déjà passé : on prévient tout de suite
  };
  const du = (r) => r.statut === "actif" && r.rappels.some(d => d <= auj());
  const prochain = (r) => r.rappels.find(d => d > auj());
  const lire = async (filtre) => {
    const { data, error } = await filtre(sb.from("renouvellements").select("*")).order("expire");
    if (error) throw error;
    return data || [];
  };
  const appeler = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.code === "P0001" ? error.message : "Impossible pour le moment : réessayez");
    return data;
  };

  /* ---------- Fenêtre : programmer ou modifier ---------- */
  // Recherche d'un client : sans accents, mots dans n'importe quel ordre, téléphone avec ou sans espaces
  const plat = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const chiffres = (x) => String(x || "").trim().replace(/^(\+|00)\s*33[\s.]*(\(0\))?/, "0").replace(/\D/g, "").replace(/^33(?=\d{9}$)/, "0");
  const correspond = (u, q) => {
    const texte = plat(u.name + " " + u.email), n = chiffres(q);
    return plat(q).split(/\s+/).filter(Boolean).every(m => texte.includes(m)) || (/^[\d\s.+()-]+$/.test(q) && n.length >= 2 && chiffres(u.phone).includes(n));
  };
  // Branche la recherche ; rend une fonction qui donne le client choisi
  function chercheClient(f, tous) {
    const MAX = 6, I = f.$("#rnC"), L = f.$("[data-trouves]"), C = f.$("[data-choisi]"); let id = "";
    const detail = (u) => [u.phone, u.email].filter(Boolean).map(esc).join(" · ");
    const montrer = () => {
      const q = I.value.trim(), v = q ? tous.filter(u => correspond(u, q)) : [];
      L.innerHTML = !q ? `<span class="small muted">${tous.length ? `Tapez quelques lettres pour chercher parmi ${tous.length} client${tous.length > 1 ? "s" : ""}.` : "Vous ne suivez encore aucun client."}</span>`
        : !v.length ? `<span class="small muted">Aucun client trouvé. Vérifiez l'écriture du nom.</span>`
        : `<ul class="rn-trouves">${v.slice(0, MAX).map(u => `<li><button type="button" data-c="${esc(u.id)}"><strong>${esc(u.name)}${u.test ? " (test)" : ""}</strong><span class="small muted">${detail(u)}</span></button></li>`).join("")}</ul>${v.length > MAX ? `<span class="small muted">Et ${v.length - MAX} autre${v.length - MAX > 1 ? "s" : ""} : ajoutez des lettres pour préciser.</span>` : ""}`;
      L.querySelectorAll("[data-c]").forEach(b => b.onclick = () => prendre(b.dataset.c));
    };
    const prendre = (x) => {
      const u = tous.find(t => t.id === x); id = x; f.dire("");
      I.hidden = L.hidden = true; C.hidden = false;
      C.innerHTML = `<span><strong>${esc(u.name)}${u.test ? " (test)" : ""}</strong><span class="small muted">${detail(u)}</span></span><button type="button" class="btn btn-ghost btn-sm">Changer</button>`;
      const b = C.querySelector("button"); b.focus();
      b.onclick = () => { id = ""; C.hidden = true; I.hidden = L.hidden = false; I.focus(); I.select(); };
    };
    I.oninput = montrer;
    I.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); const b = L.querySelectorAll("[data-c]"); if (b.length === 1) b[0].click(); } };
    montrer(); I.focus();
    return () => id;
  }
  // { client, chat (dossier mis en attente), r (rappel à modifier), choix (clients proposés), fini }
  function ouvrir({ client, chat, r, choix, fini }) {
    const { fenetre, ERR } = Traduction.outils, eq = equipe();
    const f = fenetre(`<form class="stack rn-form" novalidate><h3>${r ? "Modifier le rappel" : chat ? "Trop tôt : programmer un rappel" : "Ajouter un rappel"}</h3>
      ${chat ? `<p class="small muted" style="margin:0">Le dossier passe « En attente » et ses documents restent dedans. Le client reçoit un message qui lui explique, puis il est prévenu aux dates choisies.</p>` : ""}
      ${choix ? `<div class="field rn-client"><label for="rnC">Client</label>
        <input id="rnC" type="search" autocomplete="off" placeholder="Nom, téléphone ou e-mail"><div data-trouves aria-live="polite"></div>
        <div class="rn-choisi" data-choisi hidden></div></div>` : ""}
      <div class="field"><label for="rnD">Quel document ?</label><select id="rnD"><option value="">Choisir…</option>${DOCS.map(d => `<option value="${d[0]}" ${r?.doc === d[0] ? "selected" : ""}>${esc(d[1])}</option>`).join("")}</select></div>
      <div class="field" data-nom ${r?.doc === "autre" ? "" : "hidden"}><label for="rnN">Nom du document</label><input id="rnN" maxlength="80" autocomplete="off" value="${esc(r?.nom || "")}"></div>
      <div class="field"><label for="rnE">Date d'expiration</label><input type="date" id="rnE" min="${auj()}" value="${esc(r?.expire || "")}"><span class="small muted">Elle est écrite sur le document.</span></div>
      <fieldset class="rn-dates" data-dates hidden><legend>${eq ? "Prévenir le client à partir du" : "Me prévenir à partir du"}</legend>
        ${[1, 2, 3].map(i => `<div class="rn-ligne"><label for="rnR${i}">${i === 1 ? "1er rappel" : i + "e rappel"}</label><input type="date" id="rnR${i}" data-r></div>`).join("")}
        <span class="small muted">${eq ? "Dates proposées : vous pouvez les changer, ou en vider une pour la retirer." : "Vous pouvez changer ces dates."}</span></fieldset>
      ${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico("alarm-clock")} <span>${r ? "Enregistrer" : chat ? "Mettre en attente" : "Enregistrer le rappel"}</span></button></div></form>`);
    const choisi = choix ? chercheClient(f, choix) : null;
    const D = f.$("#rnD"), E = f.$("#rnE"), R = [...f.d.querySelectorAll("[data-r]")];
    const poser = (v) => { R.forEach((i, k) => { i.value = v[k] || ""; i.min = auj(); i.max = E.value; }); f.$("[data-dates]").hidden = false; };
    const maj = () => {
      f.$("[data-nom]").hidden = D.value !== "autre"; f.dire("");
      if (D.value && /^20\d\d-/.test(E.value) && E.value > auj()) poser(proposer(D.value, E.value)); else f.$("[data-dates]").hidden = true;
    };
    D.onchange = maj; E.onchange = maj;
    if (r) { const v = r.rappels.filter(d => d >= auj()); poser(v.length ? v : proposer(r.doc, r.expire)); }
    f.$("form").onsubmit = async (e) => {
      e.preventDefault(); f.dire("");
      const cl = choix ? choisi() : client, b = f.$("form .btn-primary");
      if (choix && !cl) return f.dire("Cherchez le client, puis touchez son nom");
      if (!D.value) return f.dire("Choisissez le document");
      if (D.value === "autre" && f.$("#rnN").value.trim().length < 2) return f.dire("Écrivez le nom du document");
      if (!E.value) return f.dire("Indiquez la date d'expiration");
      if (E.value <= auj()) return f.dire("Cette date est déjà passée : vérifiez la date d'expiration");
      const v = R.map(i => i.value).filter(Boolean);
      if (!v.length) return f.dire("Choisissez au moins une date de rappel");
      if (v.some(d => d < auj())) return f.dire("Un rappel ne peut pas être dans le passé");
      if (v.some(d => d > E.value)) return f.dire("Un rappel doit être avant la date d'expiration");
      b.disabled = true;
      try { await appeler("renouvellement_enregistrer", { p_id: r?.id || null, p_client: cl || null, p_chat: chat || null, p_doc: D.value, p_nom: D.value === "autre" ? f.$("#rnN").value.trim() : null, p_expire: E.value, p_rappels: v }); }
      catch (err) { b.disabled = false; return f.dire(err.message); }
      f.fermer(); toast(chat ? "Dossier en attente : le client est prévenu" : "Rappel enregistré"); fini?.();
    };
  }
  async function effacer(id, fini) {
    if (!confirm(equipe() ? "Effacer ce rappel ? Le client ne sera plus prévenu pour ce document." : (typeof I18n !== "undefined" ? I18n.t : (x) => x)("Effacer ce rappel ? Vous ne serez plus prévenu pour ce document."))) return;
    try { await appeler("renouvellement_effacer", { p_id: id }); toast("Rappel effacé"); fini?.(); } catch (e) { toast(e.message); }
  }
  async function reprendre(b, r) {
    b.disabled = true;
    const t = typeof I18n !== "undefined" ? I18n.t : (x) => x;
    const d = r.doc === "autre" ? r.nom : t(DOCS.find(x => x[0] === r.doc)[1]);
    try { location.hash = "#/chat/" + await appeler("renouvellement_reprendre", { p_id: r.id, p_texte: `${t("Bonjour, je souhaite m'occuper de mon renouvellement :")} ${d} (${fdate(r.expire + "T12:00")}).` }); }
    catch (e) { toast(e.message); b.disabled = false; }
  }

  /* ---------- Une ligne de rappel ---------- */
  const etat = (r, eq) => r.statut === "repris" ? `<span class="badge ok">${eq ? "Renouvellement repris" : "Demande envoyée"}</span>`
    : r.expire < auj() ? `<span class="badge late">Expiré</span>`
    : du(r) ? `<span class="badge warn">C'est le moment</span>` : `<span class="badge">À venir</span>`;
  const ligne = (r, eq, qui) => `<li class="rn-item${du(r) ? " rn-du" : ""}" data-rn="${esc(r.id)}">
      <div class="rn-txt">${qui ? `<strong class="rn-qui">${esc(qui)}</strong>` : ""}<span class="rn-nom">${nom(r)}</span> ${etat(r, eq)}
        <span class="small"><span>Expire le</span> ${jour(r.expire)}</span>
        ${r.statut === "actif" ? `<span class="small muted">${prochain(r) ? `<span>${du(r) ? "Rappel suivant à partir du" : "Rappel à partir du"}</span> ${jour(prochain(r))}` : `<span>Dernier rappel envoyé</span>`}</span>` : ""}
        ${eq && r.par_client ? `<span class="small muted">Ajouté par le client</span>` : ""}</div>
      <div class="btn-row rn-acts">${eq ? (r.chat_id ? `<a class="btn btn-ghost btn-sm" href="#/admin/chat/${esc(r.chat_id)}">${ico("folder-open")} Dossier</a>` : "")
        : r.statut === "actif" ? `<button type="button" class="btn ${du(r) ? "btn-primary" : "btn-ghost"} btn-sm" data-rn-go>${ico("message-circle")} <span>${r.chat_id ? "Reprendre mon dossier" : "Demander de l'aide"}</span></button>`
        : r.chat_id ? `<a class="btn btn-ghost btn-sm" href="#/chat/${esc(r.chat_id)}">${ico("message-circle")} <span>Voir ma demande</span></a>` : ""}
        <button type="button" class="btn btn-ghost btn-sm" data-rn-mod>${ico("pencil")} <span>${r.statut === "repris" ? "Nouvelle date" : "Modifier"}</span></button>
        <button type="button" class="btn btn-ghost btn-sm" data-rn-del>${ico("trash-2")} <span>Effacer</span></button></div></li>`;
  function brancher(box, rs, fini) {
    box.querySelectorAll("[data-rn]").forEach(li => {
      const r = rs.find(x => x.id === li.dataset.rn), sur = (s, fn) => { const b = li.querySelector(s); if (b) b.onclick = () => fn(b); };
      sur("[data-rn-mod]", () => ouvrir({ r, fini })); sur("[data-rn-del]", () => effacer(r.id, fini)); sur("[data-rn-go]", (b) => reprendre(b, r));
    });
    icones();
  }
  const rate = `<p class="notice">${ico("triangle-alert")}<span>Les rappels n'ont pas pu être chargés. Réessayez dans un instant.</span></p>`;

  /* ---------- Équipe et client : bandeau dans un dossier en attente ---------- */
  async function bande(racine, c, fini) {
    const box = racine.querySelector("[data-rn-bande]"); if (!box || !c) return;
    let r; try { r = (await lire(q => q.eq("chat_id", c.id).eq("statut", "actif")))[0]; } catch { return; }
    if (!box.isConnected || !r) return;
    const eq = equipe();
    racine.querySelectorAll(".dem-sel-titre .chat-badge, .dem-card.on .chat-badge, .chat-head > .chat-badge").forEach(b => { b.textContent = "En attente"; });
    // Un dossier en attente n'est pas un dossier clôturé : aucun texte ne doit dire le contraire
    racine.querySelectorAll(".chat-closed").forEach(x => x.remove());
    const clos = racine.querySelector("[data-clos]");
    if (clos && eq) clos.textContent = "Dossier en attente : il se rouvre quand le client touche « Reprendre mon dossier », ou avec le bouton « Rouvrir le dossier ».";
    else clos?.remove();
    box.innerHTML = `<div class="notice rn-bande">${ico("alarm-clock")}<div><strong>${du(r) ? "C'est le moment de renouveler" : "Dossier en attente"}</strong>
      <span><span>${nom(r)}</span> · <span>Expire le</span> ${jour(r.expire)}</span>
      ${prochain(r) ? `<span class="small"><span>${eq ? "Le client est prévenu à partir du" : "Nous vous préviendrons à partir du"}</span> ${jour(prochain(r))}</span>` : ""}
      <span class="btn-row">${eq ? `<button type="button" class="btn btn-ghost btn-sm" data-m>${ico("pencil")} Changer les dates</button>` : `<button type="button" class="btn ${du(r) ? "btn-primary" : "btn-ghost"} btn-sm" data-g>${ico("folder-open")} <span>Reprendre mon dossier</span></button>`}</span></div></div>`;
    if (eq) box.querySelector("[data-m]").onclick = () => ouvrir({ r, fini });
    else box.querySelector("[data-g]").onclick = async (e) => { const ici = location.hash; await reprendre(e.currentTarget, r); if (location.hash === ici) fini?.(); };
    icones();
  }

  // Liste des conversations du client : « En attente » au lieu de « Dossier clôturé »
  async function badges(racine) {
    let rs; try { rs = await lire(q => q.eq("statut", "actif")); } catch { return; }
    rs.filter(r => r.chat_id).forEach(r => racine.querySelectorAll(`a[href$="/chat/${r.chat_id}"] .chat-badge`).forEach(b => { b.textContent = "En attente"; }));
  }

  /* ---------- Équipe : liste complète (Outils) et fiche client ---------- */
  async function liste(box, query) {
    let q = "", rs = [];
    const S = Store.s, qui = (r) => S.users.find(u => u.id === r.client)?.name || "Client";
    box.innerHTML = `<p class="muted" style="margin-top:0">Chaque client est prévenu tout seul, sur son compte et par e-mail. Le conseiller qui le suit reçoit une alerte en même temps.</p>
      <div class="btn-row rn-tete"><button type="button" class="btn btn-primary btn-sm" data-plus>${ico("plus")} Ajouter un rappel</button></div>
      <div class="search-box" style="margin:12px 0">${ico("search")}<label for="rnQ" class="sr-only">Rechercher un client ou un document</label><input id="rnQ" placeholder="Rechercher un client ou un document" autocomplete="off"></div>
      <div data-l><p class="muted">Chargement…</p></div>
      <details class="rn-calc"><summary>Calculer seulement les dates d'un titre de séjour</summary><div data-calc></div></details>`;
    toolDelais(box.querySelector("[data-calc]"));
    const L = box.querySelector("[data-l]"), vise = query?.get("r");
    const dessiner = () => {
      const v = rs.filter(r => !q || plat(qui(r) + " " + (r.nom || DOCS.find(d => d[0] === r.doc)?.[1] || "")).includes(plat(q)));
      const bloc = (t, l) => l.length ? `<h3 class="rn-titre">${t} (${l.length})</h3><ul class="rn-liste">${l.map(r => ligne(r, true, qui(r))).join("")}</ul>` : "";
      L.innerHTML = bloc("C'est le moment", v.filter(du)) + bloc("À venir", v.filter(r => r.statut === "actif" && !du(r))) + bloc("Repris", v.filter(r => r.statut === "repris"))
        || `<div class="card empty">${q ? "Aucun rappel ne correspond." : "Aucun rappel pour l'instant. Dans un dossier arrivé trop tôt, touchez « Trop tôt : programmer un rappel »."}</div>`;
      brancher(L, rs, relire);
    };
    const relire = async () => { try { rs = await lire(x => x); } catch { L.innerHTML = rate; icones(); return; } if (box.isConnected) dessiner(); };
    box.querySelector("#rnQ").oninput = (e) => { q = e.target.value.trim(); dessiner(); };
    box.querySelector("[data-plus]").onclick = async () => {
      // Seulement les clients que cette personne suit (les gérants : tous)
      const { data } = await (Store.isGerant() || Store.isAdmin() ? sb.from("chats").select("client") : sb.from("chats").select("client").eq("owner", Store.me().id));
      const ids = new Set((data || []).map(c => c.client));
      ouvrir({ choix: S.users.filter(u => (!u.role || u.role === "client") && ids.has(u.id)).sort((a, b) => a.name.localeCompare(b.name)), fini: relire });
    };
    await relire();
    const li = vise && [...L.querySelectorAll("[data-rn]")].find(x => x.dataset.rn === vise);
    if (li) { li.classList.add("rn-vise"); li.scrollIntoView({ block: "center" }); }
  }
  async function fiche(box, client) {
    const relire = async () => {
      let rs; try { rs = await lire(q => q.eq("client", client)); } catch { box.innerHTML = rate; icones(); return; }
      if (!box.isConnected) return;
      box.innerHTML = `${rs.length ? `<ul class="rn-liste">${rs.map(r => ligne(r, true)).join("")}</ul>` : `<p class="small muted" style="margin:0 0 10px">Aucun rappel pour ce client.</p>`}
        <button type="button" class="btn btn-ghost btn-sm" data-plus>${ico("plus")} Ajouter un rappel</button>`;
      box.querySelector("[data-plus]").onclick = () => ouvrir({ client, fini: relire });
      brancher(box, rs, relire);
    };
    await relire();
  }

  /* ---------- Client : « Mon espace » ---------- */
  async function compte(box) {
    const relire = async () => {
      let rs; try { rs = await lire(q => q); } catch { box.innerHTML = rate; icones(); return; }
      if (!box.isConnected) return;
      rs.sort((a, b) => (a.statut === "repris") - (b.statut === "repris") || a.expire.localeCompare(b.expire));
      box.innerHTML = `<div class="card rn-compte"><h2>${ico("alarm-clock")} <span>Mes documents à renouveler</span></h2>
        <p class="muted">Carte de séjour, passeport, permis… Indiquez la date d'expiration : nous vous prévenons ici et par e-mail.</p>
        ${rs.length ? `<ul class="rn-liste">${rs.map(r => ligne(r, false)).join("")}</ul>` : ""}
        <button type="button" class="btn ${rs.length ? "btn-ghost" : "btn-primary"}" data-plus>${ico("plus")} <span>Ajouter un document</span></button></div>`;
      box.querySelector("[data-plus]").onclick = () => ouvrir({ fini: relire });
      brancher(box, rs, relire);
    };
    await relire();
  }
  // En haut de « Mon espace », quand un rappel est arrivé
  async function alerte(box) {
    let r; try { r = (await lire(q => q.eq("statut", "actif"))).find(du); } catch { return; }
    if (!box.isConnected || !r) return;
    box.innerHTML = `<a class="notice rn-alerte" href="#/compte/documents">${ico("alarm-clock")}<span><strong>C'est le moment de renouveler</strong><span>${nom(r)} · <span>Expire le</span> ${jour(r.expire)}</span></span>${ico("chevron-right")}</a>`;
    icones();
  }
  return { DOCS, ouvrir, bande, badges, liste, fiche, compte, alerte, avant, proposer };
})();
