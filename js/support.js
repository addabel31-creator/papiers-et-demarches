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
  // Côté gérant, « reçu » se lit « Envoyée, en attente » : il sait que c'est parti et que rien n'est encore traité
  const badgeEtat = (s, auteur) => auteur && s === "reçu" ? `<span class="badge warn">Envoyée, en attente</span>` : `<span class="badge ${etatDe(s).cls}">${esc(etatDe(s).label)}</span>`;

  // Seuls le vrai gérant (pas l'administrateur) écrit ; l'administrateur répond
  const estAdmin = () => Store.isAdmin();
  const peut = () => Store.isGerant();

  async function noms() {
    const { data } = await sb.rpc("staff_directory");
    return Object.fromEntries((data || []).map(p => [p.id, p.first_name || "Gérant"]));
  }

  /* « Montrer à l'administrateur » : le gérant dit ce qui ne va pas ; le dossier, l'écran,
     l'appareil et les dernières erreurs partent avec, plus une capture d'écran s'il en joint une. */
  const ECRANS = { chat: "Demandes", clients: "Clients", notifications: "Alertes", depots: "Boutique", outils: "Outils", messages: "Équipe : messages",
    equipe: "Équipe : membres", tarifs: "Tarifs", ouverture: "Ouverture", support: "Écrire à l'administrateur", aide: "Mode d'emploi" };
  const ecranDe = (page) => { const m = String(page || "").match(/^#\/admin\/?([\w-]*)/); return m ? (ECRANS[m[1] || "chat"] || m[1]) : "Accueil"; };
  const dossierDe = (page) => (String(page || "").match(/^#\/admin\/chat\/([0-9a-f-]{36})/i) || [])[1] || null;
  const appareil = () => {
    const u = navigator.userAgent;
    const quoi = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Téléphone Android" : /Windows/.test(u) ? "Ordinateur Windows" : /Mac/.test(u) ? "Mac" : "Ordinateur";
    const nav = /Edg\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung Internet" : /Firefox\//.test(u) ? "Firefox" : /Chrome\/|CriOS/.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "autre navigateur";
    const appli = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    return `${quoi}, ${nav}${appli ? " (appli installée)" : ""}, écran ${innerWidth} × ${innerHeight}${navigator.onLine ? "" : ", hors connexion"}`;
  };

  function montrer() {
    if (!Store.isGerant() || estAdmin() || document.querySelector("dialog.montrer")) return;
    const page = location.hash, chat = dossierDe(page);
    const infos = { page, appareil: appareil(), version: document.querySelector('meta[name="version"]')?.content || "", erreurs: typeof Journal !== "undefined" ? Journal.texte() : "" };
    const d = document.createElement("dialog"); d.className = "pay-dialog montrer"; d.setAttribute("aria-labelledby", "moT");
    d.innerHTML = `<form class="stack" novalidate>
        <h3 id="moT" style="margin:0">${ico("hand-helping")} Demander à l'administrateur</h3>
        <p class="small muted" style="margin:0">${chat ? "Le lien de ce dossier part avec votre message : l'administrateur pourra l'ouvrir et regarder." : "L'écran où vous êtes part avec votre message."} Le client n'est pas prévenu.</p>
        <div data-mo-deja></div>
        <div class="field"><label for="moX">Qu'est-ce qui ne va pas ?</label><textarea id="moX" rows="3" maxlength="3500" placeholder="Ex. : je touche le dossier et la page reste blanche"></textarea></div>
        <div class="field"><span class="small"><strong>Capture d'écran (facultatif)</strong></span>
          <label class="btn btn-ghost btn-sm montrer-choix">${ico("image-plus")} <span id="moN">Choisir l'image</span><input type="file" accept="image/*" id="moF" class="sr-only"></label>
          <img id="moV" class="montrer-apercu" alt="Aperçu de la capture" hidden></div>
        <details class="small"><summary>Ce qui est joint automatiquement</summary><p class="muted" style="margin:6px 0 0">Écran : ${esc(ecranDe(page))}<br>Appareil : ${esc(infos.appareil)}<br>Dernières erreurs : ${infos.erreurs ? infos.erreurs.split("\n").length : "aucune"}</p></details>
        <div class="btn-row"><button class="btn btn-primary">${ico("send")} Envoyer</button><button type="button" class="btn btn-ghost" data-non>Annuler</button></div></form>`;
    document.body.appendChild(d); icones();
    // Déjà une demande ouverte sur ce dossier : on la montre plutôt que d'en laisser partir une deuxième sans le savoir
    if (chat) sb.from("admin_sujets").select("id,titre,statut,created_at").eq("auteur", Store.s.user).eq("chat_id", chat).in("statut", ["reçu", "en cours"]).order("created_at", { ascending: false }).limit(1).then(({ data }) => {
      const x = data?.[0], z = d.querySelector("[data-mo-deja]"); if (!x || !z) return;
      z.innerHTML = `<p class="deja">${ico("hourglass")} <span><strong>Déjà envoyée, ${x.statut === "reçu" ? "en attente de l'administrateur" : "l'administrateur s'en occupe"}</strong><br>« ${esc(x.titre)} », le ${esc(quand(x.created_at))}. <a href="#/admin/support/${esc(x.id)}">Voir ma demande</a></span></p>`;
      z.querySelector("a").onclick = () => d.close(); icones();
    }, () => {});
    let image = null, url = "", envoye = false;
    const fermer = () => { if (url) URL.revokeObjectURL(url); d.remove(); };
    d.addEventListener("close", fermer);
    d.querySelector("[data-non]").onclick = () => d.close();
    d.querySelector("#moF").onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      const b = f.type.startsWith("image/") ? await Chat.files.prepFile(f) : null;
      if (!b || !["image/jpeg", "image/png"].includes(b.type)) return toast("Choisissez une image (photo ou capture d'écran)");
      if (b.size > 10 * 1024 * 1024) return toast("Image trop lourde : 10 Mo maximum");
      image = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b);
      const v = d.querySelector("#moV"); v.src = url; v.hidden = false; d.querySelector("#moN").textContent = "Changer l'image";
    };
    d.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      const texte = d.querySelector("#moX").value.trim();
      if (texte.length < 3) { toast("Dites en quelques mots ce qui ne va pas"); return d.querySelector("#moX").focus(); }
      if (envoye) return; envoye = true;
      const b = d.querySelector("button.btn-primary"); b.disabled = true;
      b.textContent = "Envoi en cours…";
      const rate = (m) => { envoye = false; b.disabled = false; b.innerHTML = ico("send") + " Envoyer"; icones(); toast(m); };
      let capture = null, id = null;
      try {
        if (image) {
          capture = `${Store.s.user}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${image.type === "image/png" ? "png" : "jpg"}`;
          const { error } = await sb.storage.from("support").upload(capture, image, { contentType: image.type });
          if (error) return rate("L'image n'a pas pu partir. Réessayez, ou envoyez sans image.");
        }
        const titre = texte.split("\n")[0].slice(0, 100);
        const { data: sid, error } = await sb.rpc("sujet_creer", { p_type: "problème", p_titre: titre, p_texte: texte, p_chat: chat, p_contexte: infos, p_capture: capture });
        if (error) { if (capture) sb.storage.from("support").remove([capture]).then(() => {}, () => {}); return rate("Envoi impossible : " + error.message); }
        id = sid;
      } catch { return rate("Envoi impossible : vérifiez votre connexion"); }
      Retour.confirmer(d, "Demande envoyée", "En attente de la réponse de l'administrateur", "Il est prévenu. Sa réponse arrivera dans vos alertes. Inutile de renvoyer la demande.", id ? { href: "#/admin/support/" + id, label: "Voir ma demande" } : null);
    };
    d.showModal(); d.querySelector("#moX").focus();
  }

  /* Ce que le gérant a montré : dossier, écran, appareil, erreurs, capture */
  async function montre(s, admin, nom) {
    const c = s.contexte || {};
    if (!s.contexte && !s.capture && !s.chat_id) return "";
    let dossier = "", img = "";
    const id = s.chat_id || dossierDe(c.page);
    if (id) {
      const { data: x, error } = await sb.from("chats").select("id,client,topic,status,owner").eq("id", id).maybeSingle();
      const qui = x && Store.s.users.find(u => u.id === x.client)?.name || "Client";
      dossier = x ? `<p class="montre-dos"><strong>${esc(qui)}</strong> · ${esc(x.topic)}<br><span class="small muted">${{ demande: "Nouvelle demande", ouvert: "En cours", "fermé": "Clôturé" }[x.status] || esc(x.status)}, ${x.owner ? "suivi par " + esc(nom[x.owner] || "un membre de l'équipe") : "sans responsable"}</span></p>
          <a class="btn btn-primary btn-sm" href="#/admin/chat/${esc(x.id)}">${ico("folder-open")} Ouvrir ce dossier</a>
          ${admin ? `<p class="small muted" style="margin:8px 0 0">Vous pouvez y écrire ou le corriger sans en devenir responsable : le client reste suivi par la même personne.</p>` : ""}`
        : `<p class="montre-dos">${error ? "Le dossier n'a pas pu être vérifié : réessayez." : admin ? "<strong>Ce dossier n'existe pas ou plus.</strong> Il a sans doute été supprimé : c'est probablement pour cela qu'il ne s'ouvre pas." : "Ce dossier n'est plus accessible."}</p>`;
    }
    // Ses droits réels, vérifiés par la base, et l'application ouverte à sa place
    if (admin) {
      const p = nom[s.auteur] || "ce gérant";
      let droits = "";
      if (id) {
        const { data: d } = await sb.rpc("place_verifier", { p_membre: s.auteur, p_chat: id });
        if (d) droits = !d.existe ? "" : !d.actif ? `Le compte de ${p} est désactivé.` : d.lire && d.ecrire ? `${p} a bien le droit d'ouvrir ce dossier et d'y écrire : le blocage ne vient pas de ses droits.`
          : d.lire ? `${p} peut lire ce dossier, mais pas y écrire.` : `${p} n'a pas le droit d'ouvrir ce dossier : le blocage vient de là.`;
      }
      dossier += `${droits ? `<p class="small" style="margin:10px 0 0">${ico("shield-check")} ${esc(droits)}</p>` : ""}
        <p style="margin:10px 0 0"><button type="button" class="btn btn-ghost btn-sm" data-a-sa-place>${ico("eye")} Ouvrir à la place de ${esc(p)}</button></p>`;
    }
    if (s.capture) {
      const { data } = await sb.storage.from("support").createSignedUrl(s.capture, 3600);
      img = data?.signedUrl ? `<a href="${esc(data.signedUrl)}" target="_blank" rel="noopener"><img class="montrer-apercu" src="${esc(data.signedUrl)}" alt="Capture d'écran envoyée, toucher pour agrandir"></a>` : `<p class="small muted">La capture n'a pas pu être chargée.</p>`;
    }
    return `<section class="montre" aria-label="Ce qui est montré">${dossier}${img}
        <p class="small muted" style="margin:10px 0 0">${c.page !== undefined ? `Écran : ${esc(ecranDe(c.page))}` : ""}${c.appareil ? `<br>Appareil : ${esc(c.appareil)}` : ""}</p>
        ${admin ? c.erreurs ? `<details class="small"><summary>Erreurs relevées (${c.erreurs.split("\n").length})</summary><pre>${esc(c.erreurs)}</pre></details>` : `<p class="small muted" style="margin:0">Aucune erreur relevée automatiquement.</p>` : ""}</section>`;
  }

  async function mount(pane, id) {
    if (!peut()) { location.replace("#/admin/chat"); return; }
    pane.innerHTML = `<div class="card"><p class="muted">Chargement…</p></div>`;
    if (id) return detail(pane, id);
    const admin = estAdmin();
    const [{ data, error }, nom] = await Promise.all([sb.from("admin_sujets").select("*").order("updated_at", { ascending: false }), noms()]);
    if (error) { pane.innerHTML = `<div class="notice">${ico("triangle-alert")}<p>La liste n'a pas pu être chargée.</p></div>`; return; }
    const xs = (data || []).filter(s => admin || s.auteur === Store.s.user);
    const ouverts = xs.filter(s => s.statut === "reçu" || s.statut === "en cours");
    const fermes = xs.filter(s => !(s.statut === "reçu" || s.statut === "en cours"));
    const ligne = (s) => `<li><a class="inbox-item sup-item" href="#/admin/support/${esc(s.id)}">
        <span class="avatar" aria-hidden="true">${ico(typeDe(s.type).icon)}</span>
        <span class="inbox-text"><span class="inbox-top"><strong>${esc(s.titre)}</strong><span class="small muted">${esc(quand(s.updated_at))}</span></span>
          <span class="small">${esc(typeDe(s.type).label)}${admin ? ` · de ${esc(nom[s.auteur] || "un gérant")}` : ""} · ${badgeEtat(s.statut, !admin)}</span></span></a></li>`;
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
    const bloc = await montre(s, admin, nom);
    const qui = (uid) => uid === me ? "Vous" : uid === s.auteur ? (nom[uid] || "Le gérant") : "L'administrateur";
    pane.innerHTML = `<a class="btn btn-ghost btn-sm chat-back" href="#/admin/support">${ico("arrow-left")} Toutes les demandes</a>
      <div class="card sup-detail">
        <span class="small muted">${ico(typeDe(s.type).icon)} ${esc(typeDe(s.type).label)}${admin ? ` · de ${esc(nom[s.auteur] || "un gérant")}` : ""} · ouverte le ${esc(quand(s.created_at))}</span>
        <h3 style="margin:6px 0 8px">${esc(s.titre)}</h3>
        ${admin ? `<label class="sup-etat small"><strong>État</strong> <select id="supEtat">${ETATS.map(e => `<option value="${e.v}" ${e.v === s.statut ? "selected" : ""}>${e.label}</option>`).join("")}</select></label>`
          : `<p class="small" style="margin:0">État : ${badgeEtat(s.statut, !(ms || []).some(m => m.author !== s.auteur))}</p>`}
        ${bloc}
        <ul class="sup-fil">${(ms || []).map(m => `<li class="${m.author === me ? "moi" : ""}"><span class="small muted"><strong>${esc(qui(m.author))}</strong> · ${esc(quand(m.created_at))}${m.author === me ? Retour.etat() : ""}</span><p>${esc(m.body).replace(/\n/g, "<br>")}</p></li>`).join("")}</ul>
        <form id="supRep" class="stack" style="gap:8px"><label for="supRepT" class="small"><strong>${admin ? "Votre réponse" : "Ajouter un message"}</strong></label>
          <textarea id="supRepT" rows="3" maxlength="4000"></textarea>
          <button class="btn btn-primary btn-sm" style="justify-self:start">${ico("send")} Envoyer</button></form></div>`;
    icones();
    const pl = pane.querySelector("[data-a-sa-place]");
    if (pl) pl.onclick = () => Place.entrer(s.auteur, nom[s.auteur] || "ce gérant", s.contexte?.page || (s.chat_id ? "#/admin/chat/" + s.chat_id : ""));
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

  return { mount, montrer };
})();
