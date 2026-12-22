/* =========================================================
   Mode d'emploi de l'équipe, dans l'espace conseiller.
   Chacun voit celui de son rôle ; l'administrateur peut lire les deux.
   Trois vues : ce que je peux faire, qui fait quoi (conseiller / gérant), questions.
   Route : #/admin/aide[/<vue>]
   À tenir à jour quand un droit ou un bouton change.
   ========================================================= */
const Guide = (() => {
  const C = "conseiller", G = "gerant";

  /* Ce que je peux faire : [titre, icône, rôles, étapes, écran, nom de l'écran] */
  const FICHES = [
    ["Les clients", [
      ["Prendre une nouvelle demande", "inbox", [C, G], ["Ouvrez « Demandes » : les nouvelles demandes y arrivent.", "Touchez la demande pour la lire.", "Touchez « Accepter la demande ».", "Vous devenez le responsable du dossier : le client peut vous écrire."], "chat", "Demandes"],
      ["Écrire au client", "message-circle", [C, G], ["Ouvrez son dossier.", "Écrivez dans la case du bas, puis touchez la flèche.", "« ✓ Envoyé » s'affiche sous votre message : il est bien parti.", "L'icône avec un petit texte propose des messages tout prêts."], "chat", "Demandes"],
      ["Voir et recadrer un document reçu", "crop", [C, G], ["Ouvrez le dossier, puis « Documents ».", "Touchez « Ouvrir » pour le voir en grand.", "« Recadrer » permet de refaire le cadrage. Si la photo d'origine a été gardée, vous repartez de la photo entière.", "« Refuser » demande au client d'en envoyer un nouveau."], "chat", "Demandes"],
      ["Envoyer un document au client", "paperclip", [C, G], ["Dans le dossier, touchez le trombone.", "Choisissez un PDF ou prenez une photo.", "Vérifiez l'aperçu, puis touchez « Envoyer »."], "chat", "Demandes"],
      ["Proposer un appel téléphonique", "phone", [C, G], ["Dans le dossier, touchez l'icône du téléphone.", "Indiquez vos disponibilités.", "Le client choisit l'heure et confirme son numéro."], "chat", "Demandes"],
      ["Remplir la fiche d'un client", "id-card", [C, G], ["Touchez les initiales du client, ou « Fiche client » dans son dossier.", "Notez ses numéros utiles et vos commentaires.", "Toute l'équipe peut lire cette fiche. Le client ne la voit jamais."], "clients", "Clients"],
      ["Passer un dossier à un collègue", "forward", [C, G], ["Ouvrez le dossier dont vous êtes responsable.", "Touchez « Transférer à… » et choisissez le collègue.", "Il devient le responsable à votre place."], "chat", "Demandes"],
      ["Clôturer un dossier", "lock", [C, G], ["Quand le travail est fini, touchez « Clôturer le dossier ».", "Le client peut relire la conversation, mais plus y écrire.", "Vous pouvez le rouvrir plus tard avec « Rouvrir le dossier »."], "chat", "Demandes"],
    ]],
    ["Les prix et les paiements", [
      ["Faire un devis", "file-text", [C, G], ["Dans le dossier, touchez l'icône du devis.", "Cochez les prestations : les prix sont déjà fixés.", "Touchez « Voir et envoyer », vérifiez, puis envoyez.", "Le devis reste « En attente de l'accord du client » jusqu'à sa réponse."], "chat", "Demandes"],
      ["Demander un prix qui manque", "tag", [C], ["Ouvrez « Faire un devis », puis descendez à « Une prestation manque ? ».", "Écrivez la prestation, puis touchez « Demander un tarif au gérant ».", "La demande s'affiche « en attente de la réponse du gérant » : ne la renvoyez pas.", "Sa réponse arrive dans le dossier. Rouvrez le devis : le prix accordé y est."], "chat", "Demandes"],
      ["Répondre à une demande de prix", "tag", [G], ["Ouvrez le dossier : la demande est au-dessus de la zone d'écriture.", "Écrivez le prix.", "Choisissez : pour tous les clients (ajouté à la liste) ou pour ce client seulement.", "Touchez « Accorder ce tarif » ou « Refuser ». Le conseiller est prévenu."], "chat", "Demandes"],
      ["Changer les prix", "badge-euro", [G], ["Ouvrez « Tarifs ».", "Modifiez un prix, ou ajoutez une prestation.", "Les conseillers voient le nouveau prix dans leurs prochains devis."], "tarifs", "Tarifs"],
      ["Demander un paiement", "credit-card", [C, G], ["Dans le dossier, touchez l'icône de la carte bancaire.", "Indiquez le montant et la démarche concernée.", "Le client voit un bouton « Payer ». Vous êtes prévenu quand il a payé."], "chat", "Demandes"],
    ]],
    ["L'équipe", [
      ["Demander de l'aide à mon gérant", "shield-question", [C], ["Ouvrez le dossier concerné.", "Touchez « Demander à mon gérant ».", "Choisissez « Un prix qui manque » ou « De l'aide ».", "Vous restez responsable du client."], "chat", "Demandes"],
      ["Écrire à un collègue", "users-round", [C, G], ["Ouvrez « Équipe ».", "Écrivez au groupe, ou touchez « Nouvelle conversation » pour parler à une seule personne.", "Les clients ne voient jamais ces messages."], "messages", "Équipe"],
      ["Demander l'avis d'un collègue", "message-circle-question", [C, G], ["Ouvrez le dossier.", "Touchez « Demander l'avis d'un collègue » et choisissez la personne.", "Elle reçoit le lien du dossier et peut le lire. Vous restez responsable du client."], "chat", "Demandes"],
      ["Demander à l'administrateur", "hand-helping", [G], ["Touchez « Demander à l'administrateur » dans le menu, sur l'écran qui pose problème.", "Expliquez ce qui ne va pas. Vous pouvez joindre une capture d'écran.", "Suivez sa réponse dans « Écrire à l'administrateur »."], "support", "Mes demandes"],
      ["Réattribuer ou reprendre un dossier", "users", [G], ["Ouvrez n'importe quel dossier de l'équipe.", "« Réattribuer à… » le donne à un autre conseiller.", "« Reprendre le dossier » vous en rend responsable."], "chat", "Demandes"],
      ["Gérer les comptes des conseillers", "user-plus", [G], ["Ouvrez « Équipe », puis « Membres ».", "Vous pouvez ajouter un conseiller, changer son mot de passe ou sa couleur, le désactiver ou le supprimer.", "Le compte d'un autre gérant ne peut être modifié que par l'administrateur."], "equipe", "Membres"],
    ]],
    ["L'agence", [
      ["Traiter les dépôts en boutique", "store", [C, G], ["Ouvrez « Boutique » : les documents envoyés avec le QR code y arrivent.", "Ouvrez, enregistrez ou imprimez les documents.", "Touchez « Marquer comme traité » quand c'est fini."], "depots", "Boutique"],
      ["Trouver un formulaire ou écrire un courrier", "wrench", [C, G], ["Ouvrez « Outils ».", "Vous y trouvez les pièces à fournir, les lettres types, l'annuaire, les formulaires CERFA et le générateur de CV."], "outils", "Outils"],
      ["Régler les horaires et les congés", "calendar-clock", [G], ["Ouvrez « Ouverture ».", "Indiquez les horaires de chaque jour et les périodes de congés.", "Les clients sont prévenus sur le site. Les alertes ne sonnent pas pendant la fermeture."], "ouverture", "Ouverture"],
      ["Sauvegarder les dossiers sur mon ordinateur", "hard-drive-download", [G], ["Sur un ordinateur, avec Chrome ou Edge, ouvrez « Équipe », puis « Membres ».", "Touchez « Choisir le dossier ».", "Les changements sont ensuite recopiés tout seuls, tant que l'espace est ouvert."], "equipe", "Membres"],
      ["Effacer un document, une demande ou un client", "trash-2", [G], ["Ouvrez le dossier, puis « Supprimer… », ou « Effacer » sous un document.", "Attention : l'effacement est définitif."], "chat", "Demandes"],
    ]],
  ];

  /* Qui fait quoi : [action, conseiller, gérant]. true = oui, false = non, texte = oui avec une limite */
  const DROITS = [
    ["Dossiers", [
      ["Accepter une nouvelle demande", true, true],
      ["Lire les dossiers", "Les siens et ceux sans responsable", "Tous"],
      ["Écrire au client", "Dans ses dossiers", "Dans tous"],
      ["Transférer un dossier", "Les siens", "Tous"],
      ["Reprendre le dossier d'un collègue", false, true],
      ["Clôturer ou rouvrir un dossier", "Les siens et ceux sans responsable", "Tous"],
      ["Effacer définitivement", "Seulement un document qu'il a envoyé", true],
    ]],
    ["Prix", [
      ["Faire un devis", "Dans ses dossiers", "Dans tous"],
      ["Demander un prix qui manque", true, "Il le fixe lui-même"],
      ["Fixer ou changer un prix", false, true],
    ]],
    ["Équipe et agence", [
      ["Écrire à un collègue", true, true],
      ["Écrire à l'administrateur", "Non, il passe par son gérant", true],
      ["Ajouter ou modifier un compte conseiller", false, true],
      ["Modifier le compte d'un gérant", false, "Non, seul l'administrateur le peut"],
      ["Changer les horaires et les congés", false, true],
      ["Sauvegarder les dossiers sur son ordinateur", false, true],
    ]],
  ];

  const ENTRE = {
    conseiller: { titre: "Vous et votre gérant", demande: ["Lui demander un prix qui manque.", "Lui demander de l'aide ou un avis sur un dossier.", "Lui transférer un dossier.", "Lui écrire à tout moment dans « Équipe »."],
      recoit: ["Il répond à vos demandes de prix.", "Il peut lire vos dossiers et écrire au client à votre place.", "Il peut vous confier un dossier, ou en reprendre un.", "Il gère votre compte : mot de passe, couleur, accès."], t1: "Ce que vous pouvez lui demander", t2: "Ce qu'il peut faire pour vous" },
    gerant: { titre: "Vous et vos conseillers", demande: ["Répondre à leurs demandes de prix et d'aide.", "Lire leurs dossiers et y écrire.", "Leur confier un dossier, le réattribuer ou le reprendre.", "Créer et gérer leur compte."],
      recoit: ["Ils peuvent vous demander un prix ou de l'aide.", "Ils peuvent vous transférer un dossier.", "Ils ne peuvent pas changer les prix ni effacer un dossier.", "Ils ne peuvent pas écrire à l'administrateur : c'est vous qui faites le lien."], t1: "Ce que vous pouvez faire", t2: "Ce qu'eux peuvent faire" },
  };

  const FAQ = [
    [[C, G], "Comment savoir si mon message est parti ?", "« ✓ Envoyé » s'affiche dessous. S'il n'est pas parti, un message rouge le dit et votre texte reste dans la case."],
    [[C, G], "J'ai déjà fait une demande. Dois-je la renvoyer ?", "Non. Elle reste affichée « en attente » jusqu'à la réponse."],
    [[C], "Pourquoi je ne vois pas tous les dossiers ?", "Vous voyez vos dossiers et ceux qui n'ont pas encore de responsable. Ceux de vos collègues restent chez eux. Le gérant voit tout."],
    [[C], "Le client veut une prestation sans prix. Que faire ?", "Ouvrez « Faire un devis », puis « Demander un tarif au gérant ». Vous ne pouvez pas inventer un prix dans un devis."],
    [[C], "Je serai absent. Que faire de mes dossiers ?", "Transférez-les à un collègue, ou prévenez votre gérant : il peut les réattribuer."],
    [[C], "Le site a un problème. À qui le dire ?", "À votre gérant. C'est lui qui prévient l'administrateur."],
    [[G], "Un conseiller est absent. Que devient son client ?", "Ouvrez le dossier, puis « Réattribuer à… » ou « Reprendre le dossier »."],
    [[G], "Où arrivent les demandes de prix ?", "Dans vos alertes et dans « Équipe ». La réponse se donne dans le dossier, au-dessus de la zone d'écriture."],
    [[G], "Pourquoi je ne peux pas modifier un autre gérant ?", "Seul l'administrateur nomme les gérants et gère leur compte."],
    [[C, G], "Un client a un badge « Prioritaire ». Pourquoi ?", "Il attend une réponse depuis plus de 24 heures. Le badge disparaît dès que l'équipe répond."],
    [[C, G], "Le client parle une autre langue. Que faire ?", "Écrivez en français. S'il a choisi une autre langue, vos messages sont traduits automatiquement."],
    [[C, G], "J'ai oublié mon mot de passe.", "Sur l'écran de connexion, touchez « Mot de passe oublié ? ». Si vous avez un identifiant court, sans adresse e-mail, demandez-en un nouveau à votre responsable."],
  ];

  const VUES = [["faire", "list-checks", "Ce que je peux faire"], ["qui", "users-round", "Qui fait quoi"], ["questions", "circle-help", "Questions"]];
  const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let lu = C; // administrateur : le guide qu'il lit

  function mount(pane, sub) {
    const admin = Store.isAdmin(), role = admin ? lu : Store.isGerant() ? G : C;
    const vue = VUES.some(v => v[0] === sub) ? sub : "faire";
    const nom = role === G ? "gérant" : "conseiller";
    const fiche = ([titre, icone, , etapes, ecran, lib]) => `<details class="gd-item" data-gd><summary>${ico(icone)}<span>${esc(titre)}</span>${ico("chevron-down")}</summary>
      <div class="gd-corps"><ol>${etapes.map(e => `<li>${esc(e)}</li>`).join("")}</ol>${admin ? "" : `<a class="btn btn-ghost btn-sm" href="#/admin/${ecran}">${ico("arrow-right")} Ouvrir « ${esc(lib)} »</a>`}</div></details>`;
    const cas = (v) => { const non = v === false || /^Non/.test(v); return `<span class="gd-cas ${non ? "non" : "oui"}">${ico(non ? "x" : "check")} <span>${v === true ? "Oui" : v === false ? "Non" : esc(v)}</span></span>`; };
    let corps;
    if (vue === "faire") corps = FICHES.map(([titre, xs]) => { const ys = xs.filter(x => x[2].includes(role)); return ys.length ? `<section data-gd-groupe><h3>${esc(titre)}</h3>${ys.map(fiche).join("")}</section>` : ""; }).join("");
    else if (vue === "questions") corps = `<section data-gd-groupe>${FAQ.filter(q => q[0].includes(role)).map(([, q, r]) => `<details class="gd-item" data-gd><summary><span>${esc(q)}</span>${ico("chevron-down")}</summary><div class="gd-corps"><p>${esc(r)}</p></div></details>`).join("")}</section>`;
    else {
      const e = ENTRE[role], liste = (t, xs) => `<div><h4>${esc(t)}</h4><ul>${xs.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
      corps = `<section><h3>${e.titre}</h3><div class="gd-entre">${liste(e.t1, e.demande)}${liste(e.t2, e.recoit)}</div>
          <p class="gd-chaine">${ico("arrow-right")} <span>Pour l'aide, l'ordre est toujours le même : <strong>conseiller, puis gérant, puis administrateur</strong>.</span></p></section>
        ${DROITS.map(([titre, xs]) => `<section data-gd-groupe><h3>${esc(titre)}</h3><table class="gd-table"><thead><tr><th scope="col">Action</th><th scope="col"${role === C ? ' class="moi"' : ""}>Conseiller</th><th scope="col"${role === G ? ' class="moi"' : ""}>Gérant</th></tr></thead>
          <tbody>${xs.map(([a, c, g]) => `<tr data-gd><th scope="row">${esc(a)}</th><td>${cas(c)}</td><td>${cas(g)}</td></tr>`).join("")}</tbody></table></section>`).join("")}`;
    }
    pane.innerHTML = `<div class="card guide">
      <div class="gd-tete"><h2>${ico("book-open")} Mode d'emploi du ${nom}</h2>
        ${admin ? `<div class="gd-role" role="group" aria-label="Quel mode d'emploi ?">${[[C, "Conseiller"], [G, "Gérant"]].map(([k, l]) => `<button type="button" class="btn btn-sm ${k === role ? "btn-primary" : "btn-ghost"}" data-gd-role="${k}" aria-pressed="${k === role}">${l}</button>`).join("")}</div>` : ""}</div>
      <nav class="segs gd-segs" aria-label="Mode d'emploi">${VUES.map(([k, i, l]) => `<a class="seg ${k === vue ? "on" : ""}" href="#/admin/aide/${k}"${k === vue ? ' aria-current="page"' : ""}>${ico(i)} ${l}</a>`).join("")}</nav>
      <div class="field gd-cherche"><label for="gdQ">Chercher</label><input id="gdQ" type="search" autocomplete="off" placeholder="Ex. : devis, transférer, mot de passe"></div>
      <div class="gd-liste">${corps}</div>
      <p class="muted" data-gd-rien hidden>Rien trouvé ici. Essayez un autre mot${role === C ? ", ou demandez à votre gérant" : ""}.</p></div>`;
    if (window.lucide) lucide.createIcons();
    pane.querySelectorAll("[data-gd-role]").forEach(b => b.onclick = () => { lu = b.dataset.gdRole; mount(pane, sub); });
    pane.querySelector("#gdQ").oninput = (ev) => {
      const q = norm(ev.target.value.trim()); let n = 0;
      pane.querySelectorAll("[data-gd]").forEach(x => { const ok = !q || norm(x.textContent).includes(q); x.hidden = !ok; if (ok) n++; });
      pane.querySelectorAll("[data-gd-groupe]").forEach(g => { g.hidden = !g.querySelector("[data-gd]:not([hidden])"); });
      pane.querySelector("[data-gd-rien]").hidden = n > 0;
    };
  }
  return { mount };
})();
