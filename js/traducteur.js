/* Espace des traducteurs partenaires : invitation, connexion, demandes, dépôt.
   Aucune lecture directe de la base : tout passe par la fonction « traducteur »,
   qui ne rend que les demandes de la personne connectée (jamais le prix du client). */
(() => {
  const box = document.querySelector("#tr"), MAX = 10 * 1024 * 1024;
  // ?test=1 : traducteur de test de l'administrateur, connexion gardée dans cet onglet seulement
  const TEST = new URLSearchParams(location.search).has("test");
  let essai = TEST; // vrai aussi quand le compte de test entre par le lien d'un e-mail
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: TEST ? { storageKey: "pd-auth-traducteur-test", storage: sessionStorage } : { storageKey: "pd-auth-traducteur" } });
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ico = (n) => `<i data-lucide="${n}" aria-hidden="true"></i>`;
  const euros = (c) => (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const quand = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const $ = (s, r = box) => r.querySelector(s), $$ = (s, r = box) => [...r.querySelectorAll(s)];
  const mettre = (html) => { box.innerHTML = html; if (window.lucide) lucide.createIcons(); };
  const ERR = `<p class="dv-msg err" role="alert" data-err hidden></p>`;
  const dire = (r, t) => { const e = $("[data-err]", r); if (!e) return; e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: "nearest" }); };

  async function appel(action, plus = {}) {
    let r;
    try { r = await sb.functions.invoke("traducteur", { body: { action, ...plus } }); }
    catch { throw new Error("Connexion impossible : vérifiez votre réseau, puis réessayez."); }
    if (r.error) {
      const ctx = r.error.context, j = await ctx?.json?.().catch(() => null);
      throw Object.assign(new Error(j?.erreur || "Connexion impossible : vérifiez votre réseau, puis réessayez."), { code: ctx?.status });
    }
    return r.data;
  }
  // Un formulaire = un seul envoi à la fois, l'erreur s'écrit juste à côté
  const envoi = (r, f) => async (e) => {
    e?.preventDefault?.();
    const bs = $$("button", r); if (bs.some(b => b.disabled)) return;
    dire(r, ""); bs.forEach(b => b.disabled = true);
    try { await f(); } catch (x) { dire(r, x.message); } finally { bs.forEach(b => b.disabled = false); }
  };
  const motDePasse = (nouveau) => `<div class="field"><label for="mot">${nouveau ? "Choisissez un mot de passe" : "Mot de passe"}</label><input id="mot" type="password" autocomplete="${nouveau ? "new-password" : "current-password"}" maxlength="72" ${nouveau ? `aria-describedby="motA"` : ""}>${nouveau ? `<p class="small muted" id="motA" style="margin:4px 0 0">10 caractères au moins.</p>` : ""}</div>
    <label class="check small"><input type="checkbox" data-voir> <span>Afficher le mot de passe</span></label>`;
  const voir = (r) => { $("[data-voir]", r).onchange = (e) => { $("#mot", r).type = e.target.checked ? "text" : "password"; }; };

  /* ---------- Qui nous sommes, comment ça marche ---------- */
  const qui = (langue) => `<p>Papiers &amp; Démarches est une agence toulousaine. Nous accompagnons les particuliers dans leurs démarches administratives : titre de séjour, état civil, permis de conduire, dossiers CAF et préfecture.</p>
    <p>Ces démarches demandent souvent une traduction assermentée. Nous recherchons des traducteurs français-${esc(langue.toLowerCase())} vers qui orienter nos clients.</p>`;
  const ETAPES = [
    ["Vous recevez une demande", "Un e-mail vous prévient. Vous consultez le document dans votre espace."],
    ["Vous confirmez votre tarif et votre délai", "Votre tarif s'affiche selon le type de document. Vous vérifiez, puis vous envoyez votre devis."],
    ["Le client reçoit le devis", "Nous le lui transmettons et nous vous tenons informé de sa réponse."],
    ["Vous traduisez après le paiement du client", "Votre espace affiche « Payée : vous pouvez commencer »."],
    ["Vous déposez la traduction en PDF", "Nous la vérifions, puis nous l'envoyons au client."],
    ["Vous facturez en un clic", "Votre facture est déjà remplie dans votre espace. Vous nous l'envoyez, vous la téléchargez pour vos dossiers et nous vous payons par virement."],
  ];
  const etapes = () => `<ol class="tr-cond">${ETAPES.map(([t, d]) => `<li><strong>${esc(t)}.</strong> ${esc(d)}</li>`).join("")}</ol>`;

  /* ---------- Lien reçu par e-mail ---------- */
  const CONDITIONS = [
    "Vous êtes traducteur ou traductrice assermenté(e), inscrit(e) sur la liste d'une cour d'appel. Vous nous prévenez si votre situation change.",
    "Vous fixez librement vos tarifs et vos délais. Une fois votre devis envoyé, le prix et le délai ne changent plus pour cette demande.",
    "Vous commencez la traduction après le paiement du client.",
    "Nous vous payons par virement, sur votre facture, une fois la traduction rendue et vérifiée.",
    "Les documents sont confidentiels. Vous les utilisez uniquement pour la traduction, vous ne les transmettez à personne et vous supprimez vos copies une fois le travail terminé, sauf obligation légale de les conserver.",
    "Tous les échanges passent par l'agence. Vous n'avez pas à contacter le client.",
    "Si l'original tamponné est demandé, l'adresse complète est écrite dans la demande, sous « Original tamponné à envoyer à ».",
    "Notre collaboration est sans engagement de durée : vous comme nous pouvons y mettre fin à tout moment. Si une traduction est déjà payée par le client, vous la terminez et nous vous la réglons.",
  ];
  async function lien(jeton) {
    let p;
    try { p = await appel("invitation", { jeton }); }
    catch (e) {
      mettre(`<div class="depot-card stack"><h1>${e.code === 410 ? "Lien expiré" : "Connexion impossible"}</h1><p>${esc(e.message)}</p><button type="button" class="btn btn-ghost">${e.code === 410 ? "J'ai déjà un compte" : "Réessayer"}</button></div>`);
      $("button").onclick = () => { if (e.code === 410) { history.replaceState(null, "", location.pathname); connexion(); } else lien(jeton); };
      return;
    }
    mettre(`<form class="depot-card stack" novalidate><h1>${p.nouveau ? "Devenir partenaire" : "Nouveau mot de passe"}</h1>
      <p>Bonjour <strong>${esc(p.nom)}</strong>.${p.nouveau ? ` Voulez-vous devenir notre partenaire pour les traductions français – ${esc(p.langue.toLowerCase())} ?` : ""}</p>
      ${p.nouveau ? `<h2>Qui sommes-nous ?</h2>${qui(p.langue)}<h2>Comment ça se passe ?</h2>${etapes()}
      <h2>Vos tarifs</h2><p>Une fois votre espace créé, vous indiquerez vos tarifs pour les documents les plus courants : acte de naissance, acte de mariage, jugement de divorce, permis… Ils serviront ensuite à remplir vos devis automatiquement.</p>
      <h2>Les conditions</h2><ul class="tr-cond">${CONDITIONS.map(c => `<li>${esc(c)}</li>`).join("")}</ul>
      <label class="check"><input type="checkbox" id="ok"> <span>J'ai lu ces conditions et je les accepte</span></label>` : ""}
      <p>Votre identifiant : <strong>${esc(p.email)}</strong></p>${motDePasse(true)}${ERR}
      <button class="btn btn-primary depot-send">${ico("check")} ${p.nouveau ? "Accepter et créer mon espace" : "Enregistrer"}</button></form>`);
    const f = $("form"); voir(f);
    f.onsubmit = envoi(f, async () => {
      const mot = $("#mot").value;
      if (p.nouveau && !$("#ok").checked) throw new Error("Cochez la case pour accepter les conditions.");
      if (mot.length < 10) throw new Error("Le mot de passe doit faire au moins 10 caractères.");
      const r = await appel("accepter", { jeton, mot, conditions: !!$("#ok")?.checked });
      history.replaceState(null, "", location.pathname);
      const { error } = await sb.auth.signInWithPassword({ email: r.email, password: mot });
      if (error) return connexion("Votre espace est prêt : connectez-vous.");
      await espace();
    });
  }

  /* ---------- Connexion ---------- */
  function connexion(info = "") {
    mettre(`<form class="depot-card stack" novalidate><h1>Espace traducteur</h1>${info ? `<p class="dv-msg ok" role="status">${esc(info)}</p>` : ""}
      <div class="field"><label for="mail">E-mail</label><input id="mail" type="email" inputmode="email" autocapitalize="none" autocomplete="username"></div>${motDePasse(false)}${ERR}
      <button class="btn btn-primary depot-send">${ico("log-in")} Se connecter</button>
      <button type="button" class="btn btn-ghost depot-send" data-oubli>Mot de passe oublié</button></form>`);
    const f = $("form"); voir(f);
    const mail = () => { const m = $("#mail").value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) throw new Error("Écrivez votre adresse e-mail."); return m; };
    f.onsubmit = envoi(f, async () => {
      const { error } = await sb.auth.signInWithPassword({ email: mail(), password: $("#mot").value });
      if (error) throw new Error(/invalid/i.test(error.message) ? "E-mail ou mot de passe incorrect." : "Connexion impossible : réessayez dans un instant.");
      await espace();
    });
    $("[data-oubli]").onclick = envoi(f, async () => { await appel("oubli", { email: mail() }); connexion("Si cette adresse est celle d'un partenaire, un e-mail vient de partir. Pensez à regarder les indésirables."); });
  }

  /* ---------- Les demandes ---------- */
  const ETATS = {
    "à chiffrer": ["warn", "tag", "Devis à confirmer"], "chiffrée": ["warn", "hourglass", "Devis envoyé, en attente de la réponse du client"],
    "commandée": ["ok", "circle-check", "Payée : vous pouvez commencer"], "en cours": ["ok", "pen-line", "En cours"],
    "faite": ["ok", "file-check", "Déposée, en cours de vérification"], "terminée": ["ok", "circle-check", "Terminée"],
    "annulée": ["muted", "circle-x", "Sans suite"], "refusée": ["muted", "circle-x", "Sans suite"],
  };
  // État affiché : une fois la traduction rendue, c'est la facture qui compte
  const etat = (t) => t.statut !== "terminée" ? ETATS[t.statut] || ["muted", "info", t.statut] : t.paye_at ? ["ok", "circle-check", "Réglée"] : t.facture ? ["ok", "file-check", "Facture envoyée"] : ["warn", "receipt-text", "Facture à envoyer"];
  const ouverts = new Set();
  let compte = {}; // tarifs, délai habituel et coordonnées de facturation de la personne connectée
  // Type de document et nombre de pages : le tarif de la personne se remplit tout seul
  const ligne = (id, l, n) => { const u = TARIFS_TRAD.find(x => x.id === l.type); return `<div class="tr-ligne"><div class="field"><label for="y-${id}-${n}">Type de document</label><select id="y-${id}-${n}" data-type><option value="">Choisir…</option>${TARIFS_TRAD.map(x => `<option value="${x.id}" ${x.id === l.type ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></div>
    <div class="field tr-qte" ${u?.unite === "la page" ? "" : "hidden"}><label for="q-${id}-${n}">Pages</label><input id="q-${id}-${n}" data-qte inputmode="numeric" maxlength="3" autocomplete="off" value="${esc(l.qte || 1)}"></div></div>`; };
  const total = (ls) => ls.length && ls.every(l => compte.tarifs?.[l.type]) ? ls.reduce((s, l) => s + compte.tarifs[l.type] * l.qte, 0) : 0;
  const devis = (t, id) => { const ls = t.lignes?.length ? t.lignes : [{ type: "", qte: 1 }], v = total(ls); return `<form class="tr-form" data-prix novalidate>${ls.map((l, n) => ligne(id, l, n)).join("")}
        <div class="field"><label for="p-${id}">Votre tarif en euros, taxes comprises</label><input id="p-${id}" inputmode="decimal" autocomplete="off" value="${v ? montant(v) : ""}" placeholder="Ex. : 40"><p class="small muted" data-dapres style="margin:4px 0 0">${v ? "D'après vos tarifs." : ""}</p></div>
        <div class="field"><label for="l-${id}">Votre délai après le paiement</label><input id="l-${id}" maxlength="120" autocomplete="off" placeholder="Ex. : 3 jours ouvrés" value="${esc(compte.delai_habituel || "")}"></div>
        <button class="btn btn-primary">${ico("send")} Envoyer mon devis</button></form>`; };
  // Facture à envoyer : tout est sous les yeux, un seul appui suffit
  const coord = () => compte.facturation?.iban ? compte.facturation : essai ? EXEMPLE : null;
  function aFacturer(t) {
    const f = coord();
    if (!f) return `<section class="tr-fac"><h4>Votre facture : ${euros(t.prix_cents)}</h4><p>Pour envoyer votre facture, complétez d'abord vos coordonnées. C'est à faire une seule fois.</p><button type="button" class="btn btn-primary" data-coord>${ico("pen-line")} Compléter mes coordonnées</button></section>`;
    const l = (k, v) => `<div><dt>${k}</dt><dd>${esc(v).replace(/\n/g, "<br>")}</dd></div>`;
    return `<section class="tr-fac"><h4>Votre facture : ${euros(t.prix_cents)}</h4><p>Veuillez vérifier que vos coordonnées sont correctes avant d'envoyer. La facture ne pourra plus être modifiée ensuite.</p>
      <dl>${l("Nom", f.nom)}${l("Adresse", f.adresse)}${l("SIRET", f.siret)}${l("TVA", f.tva ? "20 %, n° " + f.num_tva : "Non applicable")}${l("Titulaire du compte", f.titulaire)}${l("IBAN", FactureTrad.iban(f.iban))}</dl>
      <button type="button" class="btn btn-primary" data-facturer>${ico("send")} Envoyer ma facture</button><button type="button" class="btn btn-ghost" data-coord>${ico("pen-line")} Modifier mes coordonnées</button></section>`;
  }
  function fiche(t) {
    const [cls, icone, texte] = etat(t), id = esc(t.id);
    const travail = ["commandée", "en cours"].includes(t.statut), ferme = ["annulée", "refusée"].includes(t.statut);
    return `<article class="card tr-dem" id="d-${id}" data-id="${id}">
      <div><h3>Demande n° ${esc(t.numero)}</h3><span class="small muted">Français – ${esc(t.langue.toLowerCase())} · reçue le ${esc(quand(t.created_at))} · suivie par ${esc(t.contact)}</span></div>
      <span class="pay-state ${cls}">${ico(icone)} ${esc(texte)}</span>
      ${t.precisions ? `<p style="margin:0"><strong>Précisions :</strong> ${esc(t.precisions)}</p>` : ""}
      ${t.prix_cents ? `<p style="margin:0">Votre tarif : <strong>${euros(t.prix_cents)}</strong> · délai : ${esc(t.delai)}${t.paye_at ? ` · <strong>réglé le ${esc(quand(t.paye_at))}</strong>` : ""}</p>` : ""}
      ${t.documents.length ? `<ul class="tr-docs">${t.documents.map((d, n) => `<li><span>${ico("file-text")} ${esc(d.name)}${d.pages ? ` <span class="small muted">(${esc(d.pages)} page${d.pages > 1 ? "s" : ""})</span>` : ""}</span><span class="btn-row"><button type="button" class="btn btn-ghost btn-sm" data-doc="${n}">${ico("eye")} Voir</button>${travail || t.statut === "faite" ? `<button type="button" class="btn btn-ghost btn-sm" data-tel="${n}">${ico("download")} Télécharger</button>` : ""}</span></li>`).join("")}</ul>` : ""}
      ${t.adresse_envoi ? `<p class="tr-adresse"><strong>${ico("mail")} Original tamponné à envoyer à&nbsp;:</strong><br>${esc(t.adresse_envoi).replace(/\n/g, "<br>")}</p>` : ""}
      ${t.statut === "à chiffrer" ? devis(t, id) : ""}
      ${t.facture ? `<button type="button" class="btn btn-ghost" data-facture>${ico("file-text")} Voir ma facture ${esc(t.facture.numero)}</button><button type="button" class="btn btn-primary" data-facpdf>${ico("download")} Télécharger ma facture (PDF)</button>${t.paye_at ? `<button type="button" class="btn btn-ghost" data-recu>${ico("receipt-text")} Voir le reçu de paiement</button>` : ""}` : t.statut === "terminée" ? aFacturer(t) : ""}
      ${t.statut === "commandée" ? `<button type="button" class="btn btn-ghost" data-commencer>${ico("pen-line")} Je commence</button>` : ""}
      ${travail ? `<label class="btn btn-primary" for="f-${id}">${ico("upload")} Déposer la traduction (PDF)</label><input type="file" id="f-${id}" accept="application/pdf,.pdf" data-fichier hidden>` : ""}
      ${ERR}
      ${ferme && !t.messages.length ? "" : `<details class="trad-disc" ${ouverts.has(t.id) ? "open" : ""}><summary>${ico("messages-square")} Discussion avec l'agence${t.messages.length ? ` (${t.messages.length})` : ""}</summary>
        <ul class="trad-msgs">${t.messages.map(m => `<li class="${m.moi ? "moi" : ""}"><span class="small muted">${esc(m.qui)} · ${esc(quand(m.at))}</span><span dir="auto">${FactureTrad.message(m.body, t.adresse_envoi)}</span></li>`).join("") || `<li class="small muted">Aucun message.</li>`}</ul>
        ${ferme ? "" : `<form class="trad-ecrire" data-ecrire novalidate><label class="sr-only" for="m-${id}">Votre message</label><textarea id="m-${id}" rows="2" maxlength="2000" placeholder="Écrire à l'agence…"></textarea><button class="btn btn-ghost btn-sm">${ico("send")} Envoyer</button></form>`}</details>`}</article>`;
  }
  /* ---------- Discussion, tarifs, mode d'emploi ---------- */
  let pourQui = ""; // personne choisie, gardée quand la page se redessine
  function discussion(ms, a = []) {
    return `<details class="card tr-plus" id="discussion" data-cle="discussion" ${ouverts.has("discussion") ? "open" : ""}><summary>${ico("messages-square")} Discussion avec l'agence${ms.length ? ` (${ms.length})` : ""}</summary><div class="stack">
      <ul class="trad-msgs">${ms.map(m => `<li class="${m.moi ? "moi" : ""}"><span class="small muted">${esc(m.qui)}${m.pour ? " à " + esc(m.pour) : ""} · ${esc(quand(m.at))}</span>${m.body ? `<span dir="auto">${esc(m.body).replace(/\n/g, "<br>")}</span>` : ""}
        ${m.fichier ? `<span class="part-doc">${ico("file-text")} ${esc(m.fichier.name)}${m.fichier.apercu ? " (aperçu)" : ""}</span><span class="btn-row"><button type="button" class="btn btn-ghost btn-sm" data-piece="${esc(m.id)}">${ico("eye")} Voir</button><button type="button" class="btn btn-ghost btn-sm" data-piecetel="${esc(m.id)}">${ico("download")} Télécharger</button></span>` : ""}</li>`).join("") || `<li class="small muted">Aucun message. Une question ? Écrivez-nous ici.</li>`}</ul>
      <form class="trad-ecrire" novalidate>${a.length > 1 ? `<div class="field" style="margin:0"><label for="da">Pour</label><select id="da"><option value="">Choisir la personne…</option>${a.map(x => `<option value="${esc(x.id)}" ${x.id === pourQui ? "selected" : ""}>${esc(x.nom)}</option>`).join("")}</select></div>` : ""}<label class="sr-only" for="dm">Votre message</label><textarea id="dm" rows="2" maxlength="2000" placeholder="Écrire à l'agence…"></textarea>${ERR}
        <div class="btn-row"><button class="btn btn-primary btn-sm">${ico("send")} Envoyer</button><label class="btn btn-ghost btn-sm" for="df">${ico("paperclip")} Joindre un fichier</label></div><input type="file" id="df" accept="application/pdf,image/jpeg,image/png" hidden></form></div></details>`;
  }
  const montant = (c) => (c / 100).toFixed(2).replace(".", ",").replace(/,00$/, "");
  function tarifs(d) {
    const n = Object.keys(d.tarifs || {}).length;
    return `<details class="card tr-plus" id="tarifs" data-cle="tarifs" ${ouverts.has("tarifs") ? "open" : ""}><summary>${ico("tag")} Mes tarifs habituels${n ? ` (${n})` : ""}</summary>
      <form class="stack" novalidate><p class="small muted">En euros, taxes comprises. Laissez vide ce que vous ne faites pas. Ces tarifs remplissent vos devis automatiquement.</p>
      <ul class="tr-tarifs">${TARIFS_TRAD.map(t => `<li><label for="t-${t.id}">${esc(t.label)} <span class="small muted">${esc(t.unite)}</span></label><span class="tr-euro"><input id="t-${t.id}" data-t="${t.id}" inputmode="decimal" autocomplete="off" maxlength="8" value="${d.tarifs?.[t.id] ? montant(d.tarifs[t.id]) : ""}"> €</span></li>`).join("")}</ul>
      <div class="field"><label for="tdelai">Votre délai habituel</label><input id="tdelai" maxlength="120" autocomplete="off" placeholder="Ex. : 3 jours ouvrés" value="${esc(d.delai_habituel || "")}"></div>${ERR}
      <button class="btn btn-primary">${ico("save")} Enregistrer mes tarifs</button></form></details>`;
  }
  // Test : coordonnées inventées déjà remplies (l'IBAN d'exemple passe le contrôle, comme un vrai)
  const EXEMPLE = { nom: "Traducteur TEST", adresse: "1 rue de l'Essai\n31000 Toulouse", siret: "12345678901234", titulaire: "Traducteur TEST", iban: "FR7630006000011234567890189" };
  function facturation(f = {}) {
    const rempli = essai && !f.iban, manque = !f.iban; if (rempli) f = EXEMPLE;
    const c = (id, label, v, plus = "") => `<div class="field"><label for="${id}">${label}</label><input id="${id}" autocomplete="off" value="${esc(v || "")}" ${plus}></div>`;
    return `<details class="card tr-plus" id="facturation" data-cle="facturation" ${ouverts.has("facturation") ? "open" : ""}><summary>${ico("receipt-text")} Mes coordonnées de facturation${manque ? " (à compléter)" : ""}</summary>
      <form class="stack" novalidate><p class="small muted">À remplir une seule fois. Elles apparaissent sur vos factures et servent à vous payer.</p>
      ${rempli ? `<p class="notice" style="margin:0">${ico("flask-conical")}<span>Pour le test, tout est déjà rempli avec des coordonnées inventées. Touchez « Enregistrer ».</span></p>` : ""}
      ${c("fn", "Nom ou entreprise", f.nom, `maxlength="120"`)}
      <div class="field"><label for="fa">Adresse complète</label><textarea id="fa" rows="3" maxlength="300">${esc(f.adresse || "")}</textarea></div>
      ${c("fs", "SIRET (14 chiffres)", f.siret, `inputmode="numeric" maxlength="20"`)}
      <fieldset class="trad-choix"><legend>TVA</legend><label class="check"><input type="radio" name="tva" value="non" ${f.tva ? "" : "checked"}> <span>Je ne facture pas la TVA (article 293 B)</span></label><label class="check"><input type="radio" name="tva" value="oui" ${f.tva ? "checked" : ""}> <span>Je facture la TVA à 20 %, comprise dans mes tarifs</span></label></fieldset>
      <div data-numtva ${f.tva ? "" : "hidden"}>${c("ft", "Numéro de TVA", f.num_tva, `maxlength="20" autocapitalize="characters"`)}</div>
      ${c("fc", "Titulaire du compte bancaire", f.titulaire, `maxlength="120"`)}${c("fi", "IBAN", f.iban ? FactureTrad.iban(f.iban) : "", `maxlength="42" autocapitalize="characters"`)}${ERR}
      <button class="btn btn-primary">${ico("save")} Enregistrer</button></form></details>`;
  }
  const vu = () => { try { return localStorage.getItem("pd-trad-aide") === "1"; } catch { return true; } };
  // Ouvert à la première visite, replié ensuite
  const aide = () => `<details class="card tr-plus" data-cle="aide" ${ouverts.has("aide") ? "open" : ""}><summary>${ico("circle-help")} Comment ça marche ?</summary><div class="stack">${etapes()}</div></details>`;
  function brancherPlus() {
    $$(".tr-plus, .tr-client, .tr-finis").forEach(r => r.addEventListener("toggle", () => { if (r.id === "discussion" && r.open) { const u = $(".trad-msgs", r); u.scrollTop = u.scrollHeight; } r.open ? ouverts.add(r.dataset.cle) : ouverts.delete(r.dataset.cle); if (r.dataset.cle === "aide" && !r.open) try { localStorage.setItem("pd-trad-aide", "1"); } catch { /* navigation privée */ } }));
    $("[data-vers-tarifs]")?.addEventListener("click", () => { const t = $("#tarifs"); t.open = true; t.scrollIntoView(); });
    const ft = $("#tarifs form");
    ft.onsubmit = envoi(ft, async () => {
      const t = {};
      for (const i of $$("[data-t]", ft)) {
        const v = i.value.replace(/\s|€/g, "").replace(",", "."); if (!v) continue;
        const c = Math.round(parseFloat(v) * 100);
        if (!/^\d+(\.\d{1,2})?$/.test(v) || c < 100 || c > 500000) { i.focus(); throw new Error("Chaque prix doit être entre 1 € et 5 000 €. Vérifiez : " + TARIFS_TRAD.find(x => x.id === i.dataset.t).label + "."); }
        t[i.dataset.t] = c;
      }
      if (!Object.keys(t).length) throw new Error("Indiquez au moins un prix.");
      await appel("tarifs", { tarifs: t, delai: $("#tdelai", ft).value.trim() });
      ouverts.delete("tarifs"); await espace(true); annoncer("Vos tarifs sont enregistrés.");
    });
    const ff = $("#facturation form");
    $$("[name=tva]", ff).forEach(x => x.onchange = () => { $("[data-numtva]", ff).hidden = $("[name=tva]:checked", ff).value !== "oui"; ff.dataset.modifie = "1"; });
    ff.onsubmit = envoi(ff, async () => {
      const v = (s) => $("#" + s, ff).value.trim();
      await appel("facturation", { facturation: { nom: v("fn"), adresse: v("fa"), siret: v("fs"), tva: $("[name=tva]:checked", ff).value === "oui", num_tva: v("ft"), titulaire: v("fc"), iban: v("fi") } });
      ouverts.delete("facturation"); await espace(true); annoncer("Vos coordonnées de facturation sont enregistrées.");
    });
    const r = $("#discussion"), fd = $("form", r), fi = $("#df", r), ul = $(".trad-msgs", r); ul.scrollTop = ul.scrollHeight;
    const da = $("#da", fd); if (da) da.onchange = () => { pourQui = da.value; };
    const dest = () => { if (da && !da.value) { da.focus(); throw new Error("Choisissez à qui vous écrivez."); } return da?.value || charge && JSON.parse(charge).a_qui?.[0]?.id || null; };
    fd.onsubmit = envoi(fd, async () => { const body = $("#dm", fd).value.trim(); if (!body) throw new Error("Écrivez votre message."); await appel("discuter", { body, a: dest() }); await espace(true); });
    fi.onchange = envoi(fd, async () => {
      const f = fi.files[0]; fi.value = ""; if (!f) return;
      const ext = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" }[f.type];
      if (!ext) throw new Error("Choisissez un PDF ou une image (JPG, PNG).");
      if (f.size > MAX) throw new Error("Ce fichier est trop lourd : 10 Mo au maximum.");
      const a = dest();
      if (!confirm(`Envoyer « ${f.name} » à l'agence ?`)) return;
      const u = await appel("place_piece", { ext });
      const { error } = await sb.storage.from("partenaires").uploadToSignedUrl(u.path, u.token, f, { contentType: f.type });
      if (error) throw new Error("Le fichier n'est pas parti : vérifiez votre réseau, puis réessayez.");
      const garde = $("#dm", fd).value; await appel("joindre", { path: u.path, name: f.name, a }); await espace(true);
      if (garde) $("#dm").value = garde; // le message commencé n'est pas perdu
    });
    $$("[data-piece]", r).forEach(b => b.onclick = () => voirDoc(fd, () => appel("piece", { id: b.dataset.piece })));
    $$("[data-piecetel]", r).forEach(b => b.onclick = envoi(fd, async () => { const { url } = await appel("piece", { id: b.dataset.piecetel, telecharger: true }); location.href = url; }));
  }
  const annoncer = (t) => { const p = $("[data-info]"); p.textContent = t; p.hidden = false; p.scrollIntoView({ block: "center" }); };

  const RANG = { "commandée": 0, "en cours": 0, "à chiffrer": 0, "chiffrée": 1, "faite": 1 };
  const rang = (t) => t.statut === "terminée" && !t.facture && !t.paye_at ? 0 : RANG[t.statut] ?? 2; // une facture reste à faire
  // Un client = une ligne à ouvrir. Le traducteur voit un repère, jamais le nom
  function clients(ds) {
    const m = new Map();
    ds.forEach(t => { const k = t.client || t.id; if (!m.has(k)) m.set(k, []); m.get(k).push(t); });
    return [...m].map(([k, ts]) => { ts.sort((a, b) => rang(a) - rang(b)); return { cle: "c-" + k, nom: ts[0].client ? "Client " + k.slice(0, 4) : "Demande n° " + ts[0].numero, ts, rang: rang(ts[0]) }; });
  }
  const objet = (t) => FactureTrad.detail(t.lignes) || t.documents[0]?.name || "Traduction";
  function client(c) {
    const [cls, icone, texte] = etat(c.ts[0]), n = c.ts.length, actives = c.ts.filter(t => rang(t) < 2), finies = c.ts.filter(t => rang(t) === 2), cle = esc(c.cle) + "-f";
    return `<details class="card tr-client" data-cle="${esc(c.cle)}" ${ouverts.has(c.cle) ? "open" : ""}><summary><span class="tr-cl-nom"><strong>${esc(c.nom)}</strong><span class="small muted">${n > 1 ? n + " demandes" : esc(objet(c.ts[0]))} · ${esc(quand(c.ts[0].created_at))}</span></span><span class="pay-state ${cls}">${ico(icone)} ${esc(texte)}</span></summary>
      <div class="tr-liste">${(actives.length ? actives : finies).map(fiche).join("")}${actives.length && finies.length ? `<details class="tr-finis" data-cle="${cle}" ${ouverts.has(c.cle + "-f") ? "open" : ""}><summary>Ses demandes terminées (${finies.length})</summary><div class="tr-liste">${finies.map(fiche).join("")}</div></details>` : ""}</div></details>`;
  }
  let dernier = null; // dernier message vu de la discussion
  let charge = null; // dernière liste reçue, pour ne redessiner que si quelque chose a changé
  function dessiner(d, premier) {
    compte = d;
    const cs = clients(d.demandes), g = (n) => cs.filter(c => c.rang === n), dm = (d.discussion || []).at(-1);
    if (premier && g(0).length === 1) ouverts.add(g(0)[0].cle);
    if (dm && !dm.moi && dm.id !== dernier) ouverts.add("discussion"); // l'agence attend peut-être une réponse
    dernier = dm?.id;
    const partie = (titre, xs) => xs.length ? `<h2>${titre} (${xs.length})</h2><div class="tr-liste">${xs.map(client).join("")}</div>` : "";
    const finis = g(2).length ? `<details class="tr-finis" data-cle="finis" ${ouverts.has("finis") ? "open" : ""}><summary>Terminés (${g(2).length})</summary><div class="tr-liste">${g(2).map(client).join("")}</div></details>` : "";
    mettre(`<div class="tr-tete"><h1>Bonjour ${esc(d.nom)}</h1><button type="button" class="btn btn-ghost btn-sm" data-sortir>${ico("log-out")} Se déconnecter</button></div><p class="dv-msg ok" role="status" data-info hidden></p>
      ${Object.keys(d.tarifs || {}).length ? "" : `<div class="card tr-nudge"><p style="margin:0"><strong>Indiquez vos tarifs habituels.</strong> Vos devis se rempliront ensuite tout seuls.</p><button type="button" class="btn btn-primary btn-sm" data-vers-tarifs>${ico("tag")} Donner mes tarifs</button></div>`}
      ${d.demandes.length ? partie("À faire", g(0)) + partie("En attente", g(1)) + finis : `<div class="depot-card"><p style="margin:0"><strong>Aucune demande pour l'instant.</strong><br>Vous recevrez un e-mail dès qu'un document vous attend.</p></div>`}
      <h2>Messages et réglages</h2><div class="tr-liste">${discussion(d.discussion || [], d.a_qui)}${tarifs(d)}${facturation(d.facturation)}${aide()}</div>`);
    brancherPlus();
    $("[data-sortir]").onclick = async () => { await sb.auth.signOut({ scope: "local" }); charge = null; connexion(); };
    $$(".tr-dem[data-id]").forEach(brancher);
  }
  function voirDoc(r, demander) {
    const w = window.open("", "_blank");
    envoi(r, async () => { try { const { url } = await demander(); if (w) w.location.replace(url); else location.href = url; } catch (e) { w?.close(); throw e; } })();
  }
  function brancher(r) {
    const id = r.dataset.id, val = (p) => $(`#${p}-${CSS.escape(id)}`, r);
    const fait = (action, plus) => async () => { await appel(action, { id, ...(plus ? plus() : {}) }); await espace(true); };
    $("details", r)?.addEventListener("toggle", (e) => e.target.open ? ouverts.add(id) : ouverts.delete(id));
    // La fenêtre s'ouvre dès l'appui (sinon l'iPhone la bloque), puis reçoit l'adresse du document
    $$("[data-doc]", r).forEach(b => b.onclick = () => voirDoc(r, () => appel("doc", { id, n: +b.dataset.doc })));
    $$("[data-tel]", r).forEach(b => b.onclick = envoi(r, async () => { const { url } = await appel("doc", { id, n: +b.dataset.tel, telecharger: true }); location.href = url; }));
    const fp = $("[data-prix]", r);
    if (fp) {
      const lignes = () => $$(".tr-ligne", fp).map(x => ({ type: $("[data-type]", x).value, qte: $(".tr-qte", x).hidden ? 1 : parseInt($("[data-qte]", x).value, 10) || 0 }));
      const calcul = () => {
        fp.dataset.modifie = "1";
        $$(".tr-ligne", fp).forEach(x => { $(".tr-qte", x).hidden = TARIFS_TRAD.find(y => y.id === $("[data-type]", x).value)?.unite !== "la page"; });
        const v = total(lignes()); val("p").value = v ? montant(v) : ""; $("[data-dapres]", fp).textContent = v ? "D'après vos tarifs." : "";
      };
      $$("[data-type]", fp).forEach(x => x.onchange = calcul); $$("[data-qte]", fp).forEach(x => x.oninput = calcul);
      val("p").oninput = () => { $("[data-dapres]", fp).textContent = ""; };
      fp.onsubmit = envoi(r, async () => {
        const ls = lignes(), v = val("p").value.replace(/\s|€/g, "").replace(",", "."), cents = Math.round(parseFloat(v) * 100), delai = val("l").value.trim();
        if (ls.some(l => !l.type)) throw new Error("Choisissez le type de document.");
        if (ls.some(l => !(l.qte >= 1 && l.qte <= 200))) throw new Error("Indiquez le nombre de pages.");
        if (!/^\d+(\.\d{1,2})?$/.test(v) || cents < 100 || cents > 500000) throw new Error("Écrivez un tarif entre 1 € et 5 000 €.");
        if (!delai) throw new Error("Indiquez votre délai.");
        if (!confirm(`${FactureTrad.detail(ls)}\n${euros(cents)}, délai : ${delai}\n\nEnvoyer ce devis ?`)) return;
        await fait("prix", () => ({ cents, delai, lignes: ls }))();
      });
    }
    const dem = () => compte.demandes.find(t => t.id === id);
    const vf = $("[data-facture]", r); if (vf) vf.onclick = () => { if (!FactureTrad.ouvrir(dem().facture)) dire(r, "Votre navigateur bloque la fenêtre : autorisez-la, puis réessayez."); };
    const fp2 = $("[data-facpdf]", r); if (fp2) fp2.onclick = () => { if (!FactureTrad.telecharger(dem().facture)) dire(r, "Votre navigateur bloque la fenêtre : autorisez-la, puis réessayez."); };
    const re = $("[data-recu]", r); if (re) re.onclick = () => FactureTrad.ouvrir({ ...dem().facture }, dem().paye_at);
    const fa = $("[data-facturer]", r);
    if (fa) fa.onclick = envoi(r, async () => {
      if (!compte.facturation?.iban) await appel("facturation", { facturation: EXEMPLE }); // test seulement : le bouton n'existe pas sans coordonnées
      await fait("facturer")(); annoncer("Votre facture est envoyée à l'agence. Vous la retrouvez dans « Terminés », pour la voir ou la télécharger.");
    });
    const co = $("[data-coord]", r); if (co) co.onclick = () => { const f = $("#facturation"); f.open = true; f.scrollIntoView(); $("#fn", f).focus({ preventScroll: true }); };
    const c = $("[data-commencer]", r); if (c) c.onclick = envoi(r, fait("commencer"));
    const fe = $("[data-ecrire]", r); if (fe) fe.onsubmit = envoi(r, async () => { const body = val("m").value.trim(); if (!body) throw new Error("Écrivez votre message."); await fait("ecrire", () => ({ body }))(); });
    const fi = $("[data-fichier]", r);
    if (fi) fi.onchange = envoi(r, async () => {
      const f = fi.files[0]; fi.value = ""; if (!f) return;
      if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) throw new Error("Choisissez un fichier PDF.");
      if (f.size > MAX) throw new Error("Ce fichier est trop lourd : 10 Mo au maximum.");
      if (!confirm(`Déposer « ${f.name} » comme traduction terminée ?`)) return;
      const lab = $(`label[for="f-${CSS.escape(id)}"]`, r), avant = lab.innerHTML; lab.textContent = "Envoi en cours…";
      try {
        const u = await appel("place", { id });
        const { error } = await sb.storage.from("chat").uploadToSignedUrl(u.path, u.token, f, { contentType: "application/pdf" });
        if (error) throw new Error("Le fichier n'est pas parti : vérifiez votre réseau, puis réessayez.");
        await fait("deposer", () => ({ path: u.path }))();
      } finally { if (lab.isConnected) { lab.innerHTML = avant; } }
    });
  }

  async function espace(force) {
    let d;
    try {
      d = await appel("liste");
      if (!essai && /@equipe\.papiers-demarches\.fr$/i.test((await sb.auth.getSession()).data?.session?.user?.email || "")) { essai = true; FenetreTest.habiller("traducteur", document.querySelector(".depot-top")); }
    }
    catch (e) {
      if (e.code === 401) { await sb.auth.signOut({ scope: "local" }); return connexion(); }
      if (e.code === 400) { await sb.auth.signOut({ scope: "local" }); return connexion("Ce compte n'a pas d'espace traducteur, ou le partenariat est arrêté."); }
      if (charge) { if (force) throw new Error("C'est bien parti, mais la page n'a pas pu se mettre à jour. Rechargez-la."); return; } // on garde ce qui est affiché
      mettre(`<div class="depot-card stack"><h1>Connexion impossible</h1><p>${esc(e.message)}</p><button type="button" class="btn btn-primary">Réessayer</button></div>`);
      $("button").onclick = () => espace(); return;
    }
    const s = JSON.stringify(d); if (!force && s === charge) return;
    const premier = !charge; charge = s; if (premier && !vu()) ouverts.add("aide");
    if (premier && location.hash === "#discussion") ouverts.add("discussion");
    const vise = premier && clients(d.demandes).find(c => c.ts.some(t => "#" + t.id === location.hash)); // lien d'un e-mail
    if (vise) { ouverts.add(vise.cle); if (vise.rang === 2) ouverts.add("finis"); else if (rang(vise.ts.find(t => "#" + t.id === location.hash)) === 2) ouverts.add(vise.cle + "-f"); }
    dessiner(d, premier);
    if (premier && location.hash === "#discussion") $("#discussion").scrollIntoView();
    if (premier && /^#[0-9a-f-]{36}$/.test(location.hash)) document.getElementById("d-" + location.hash.slice(1))?.scrollIntoView();
  }
  // Mise à jour toute seule, sauf si quelque chose est en train d'être écrit ou envoyé
  const occupe = () => !charge || document.hidden || $$("input:not([type=file]), textarea").some(x => x.value !== x.defaultValue || x === document.activeElement) || !!$("[data-modifie]") || $$("button").some(b => b.disabled);
  const rafraichir = () => { if (!occupe()) espace(); };
  setInterval(rafraichir, 60000);
  document.addEventListener("visibilitychange", rafraichir);

  async function demarrer() {
    const j = location.hash.match(/^#jeton=([0-9a-f]{64})$/);
    if (j) return lien(j[1]);
    if (TEST) {
      FenetreTest.habiller("traducteur", document.querySelector(".depot-top"));
      const th = await FenetreTest.code("pd_test_tr");
      if (th && th !== "erreur") await sb.auth.verifyOtp({ token_hash: th, type: "email" });
    }
    const { data } = await sb.auth.getSession();
    if (data?.session) await espace(); else connexion();
  }
  window.addEventListener("hashchange", () => { if (/^#jeton=/.test(location.hash)) demarrer(); });
  demarrer();
})();
