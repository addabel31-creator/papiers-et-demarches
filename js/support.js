/* =========================================================
   Demandes des gérants à l'administrateur
   - Seuls les gérants en ouvrent : problème du site, question, demande, idée.
   - L'administrateur répond et donne un état (reçu, en cours, fait, refusé).
   - Chaque gérant ne voit que les siennes ; les conseillers n'ont pas cet onglet.
   Route : #/admin/support[/<sujet>]
   ========================================================= */
const Support = (() => {
  const TYPES = [
    { v: "problème", label: "Problème sur le site", icon: "bug" },
    { v: "question", label: "Question", icon: "circle-help" },
    { v: "demande", label: "Demande", icon: "hand" },
    { v: "idée", label: "Idée", icon: "lightbulb" },
  ];
  const ETATS = [
    { v: "reçu", label: "Reçu", cls: "" },
    { v: "en cours", label: "En cours", cls: "warn" },
    { v: "fait", label: "Fait", cls: "ok" },
    { v: "refusé", label: "Refusé", cls: "muted" },
  ];
  const typeDe = (v) => TYPES.find(t => t.v === v) || TYPES[1];
  const etatDe = (v) => ETATS.find(e => e.v === v) || ETATS[0];
  const quand = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const icones = () => window.lucide && lucide.createIcons();
  const badgeEtat = (s) => `<span class="badge ${etatDe(s).cls}">${esc(etatDe(s).label)}</span>`;

  // Seuls le vrai gérant (pas l'administrateur) écrit ; l'administrateur répond
  const estAdmin = () => Store.isAdmin();
  const peut = () => Store.isGerant();

  async function noms() {
    const { data } = await sb.rpc("staff_directory");
    return Object.fromEntries((data || []).map(p => [p.id, p.first_name || "Gérant"]));
  }

  async function mount(pane, id) {
    if (!peut()) { location.replace("#/admin/chat"); return; }
    pane.innerHTML = `<div class="card"><p class="muted">Chargement…</p></div>`;
    if (id) return detail(pane, id);
    const admin = estAdmin();
    const [{ data, error }, nom] = await Promise.all([sb.from("admin_sujets").select("*").order("updated_at", { ascending: false }), noms()]);
    if (error) { pane.innerHTML = `<div class="notice">${ico("triangle-alert")}<p>La liste n'a pas pu être chargée.</p></div>`; return; }
    const xs = data || [];
    const ouverts = xs.filter(s => s.statut === "reçu" || s.statut === "en cours");
    const fermes = xs.filter(s => !(s.statut === "reçu" || s.statut === "en cours"));
    const ligne = (s) => `<li><a class="inbox-item sup-item" href="#/admin/support/${esc(s.id)}">
        <span class="avatar" aria-hidden="true">${ico(typeDe(s.type).icon)}</span>
        <span class="inbox-text"><span class="inbox-top"><strong>${esc(s.titre)}</strong><span class="small muted">${esc(quand(s.updated_at))}</span></span>
          <span class="small">${esc(typeDe(s.type).label)}${admin ? ` · de ${esc(nom[s.auteur] || "un gérant")}` : ""} · ${badgeEtat(s.statut)}</span></span></a></li>`;
    const liste = (titre, ys, vide) => `<div class="card"><h3 style="margin-top:0">${titre} (${ys.length})</h3>${ys.length ? `<ul class="inbox-list sup-list">${ys.map(ligne).join("")}</ul>` : `<p class="small muted" style="margin:0">${vide}</p>`}</div>`;

    pane.innerHTML = `${admin ? `<div class="card"><h3 style="margin-top:0">${ico("inbox")} Demandes des gérants</h3>
        <p class="small muted" style="margin:0">Les gérants vous écrivent ici : problèmes du site, questions, demandes, idées. Les conseillers ne peuvent pas vous écrire : ils passent par leur gérant. Répondez et donnez un état à chaque demande ; le gérant est prévenu.</p></div>`
      : `<form class="card stack sup-new" id="supNew" novalidate>
        <h3 style="margin:0">${ico("send")} Écrire à l'administrateur</h3>
        <p class="small muted" style="margin:0">Un problème sur le site, une question, une demande ou une idée ? L'administrateur vous répond ici et vous dit où il en est. Seuls les gérants peuvent lui écrire.</p>
        <fieldset class="sup-types"><legend class="small"><strong>C'est…</strong></legend>
          ${TYPES.map((t, i) => `<label class="sup-type"><input type="radio" name="supType" value="${t.v}" ${i === 0 ? "checked" : ""}><span>${ico(t.icon)} ${t.label}</span></label>`).join("")}</fieldset>
        <div class="field"><label for="supTitre">En quelques mots</label><input id="supTitre" maxlength="120" placeholder="Ex. : le bouton Payer ne marche pas sur téléphone" required></div>
        <div class="field"><label for="supTexte">Votre message</label><textarea id="supTexte" rows="4" maxlength="4000" required placeholder="Expliquez ce qui se passe, sur quelle page, à quel moment…"></textarea></div>
        <button class="btn btn-primary">${ico("send")} Envoyer à l'administrateur</button></form>`}
      ${liste(admin ? "À traiter" : "En attente ou en cours", ouverts, admin ? "Rien à traiter pour le moment." : "Aucune demande en cours.")}
      ${fermes.length ? liste("Terminées", fermes, "") : ""}`;
    icones();
    const f = pane.querySelector("#supNew");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const titre = f.querySelector("#supTitre").value.trim(), texte = f.querySelector("#supTexte").value.trim();
      if (titre.length < 3) return toast("Indiquez le sujet en quelques mots");
      if (!texte) return toast("Écrivez votre message");
      const b = f.querySelector("button.btn-primary"); b.disabled = true;
      const { data: sid, error: err } = await sb.rpc("sujet_creer", { p_type: f.querySelector("input[name=supType]:checked").value, p_titre: titre, p_texte: texte });
      if (err) { b.disabled = false; return toast("Envoi impossible : " + err.message); }
      toast("Envoyé : l'administrateur est prévenu");
      location.hash = "#/admin/support/" + sid;
    };
  }

  async function detail(pane, id) {
    const admin = estAdmin(), me = Store.me()?.id;
    const [{ data: s }, { data: ms }, nom] = await Promise.all([
      sb.from("admin_sujets").select("*").eq("id", id).maybeSingle(),
      sb.from("admin_sujet_messages").select("*").eq("sujet_id", id).order("created_at"),
      noms(),
    ]);
    if (!s) { pane.innerHTML = `<div class="notice">${ico("triangle-alert")}<p>Demande introuvable.</p></div><a class="btn btn-ghost btn-sm" href="#/admin/support">${ico("arrow-left")} Retour</a>`; icones(); return; }
    const qui = (uid) => uid === me ? "Vous" : uid === s.auteur ? (nom[uid] || "Le gérant") : "L'administrateur";
    pane.innerHTML = `<a class="btn btn-ghost btn-sm chat-back" href="#/admin/support">${ico("arrow-left")} Toutes les demandes</a>
      <div class="card sup-detail">
        <span class="small muted">${ico(typeDe(s.type).icon)} ${esc(typeDe(s.type).label)}${admin ? ` · de ${esc(nom[s.auteur] || "un gérant")}` : ""} · ouverte le ${esc(quand(s.created_at))}</span>
        <h3 style="margin:6px 0 8px">${esc(s.titre)}</h3>
        ${admin ? `<label class="sup-etat small"><strong>État</strong> <select id="supEtat">${ETATS.map(e => `<option value="${e.v}" ${e.v === s.statut ? "selected" : ""}>${e.label}</option>`).join("")}</select></label>`
          : `<p class="small" style="margin:0">État : ${badgeEtat(s.statut)}</p>`}
        <ul class="sup-fil">${(ms || []).map(m => `<li class="${m.author === me ? "moi" : ""}"><span class="small muted"><strong>${esc(qui(m.author))}</strong> · ${esc(quand(m.created_at))}</span><p>${esc(m.body).replace(/\n/g, "<br>")}</p></li>`).join("")}</ul>
        <form id="supRep" class="stack" style="gap:8px"><label for="supRepT" class="small"><strong>${admin ? "Votre réponse" : "Ajouter un message"}</strong></label>
          <textarea id="supRepT" rows="3" maxlength="4000"></textarea>
          <button class="btn btn-primary btn-sm" style="justify-self:start">${ico("send")} Envoyer</button></form></div>`;
    icones();
    const etat = pane.querySelector("#supEtat");
    if (etat) etat.onchange = async () => {
      const { error } = await sb.rpc("sujet_statut", { p_id: id, p_statut: etat.value });
      if (error) return toast("Changement impossible : " + error.message);
      toast("État enregistré : le gérant est prévenu");
    };
    pane.querySelector("#supRep").onsubmit = async (e) => {
      e.preventDefault();
      const t = pane.querySelector("#supRepT").value.trim();
      if (!t) return toast("Écrivez votre message");
      const b = e.currentTarget.querySelector("button"); b.disabled = true;
      const { error } = await sb.rpc("sujet_ecrire", { p_id: id, p_texte: t });
      if (error) { b.disabled = false; return toast("Envoi impossible : " + error.message); }
      toast(admin ? "Réponse envoyée : le gérant est prévenu" : "Envoyé : l'administrateur est prévenu");
      detail(pane, id);
    };
  }

  return { mount };
})();
