/* =========================================================
   Traductions assermentées par un traducteur partenaire (équipe + accord du client).
   - Outils › Traducteurs : proposer un partenariat ; le gérant valide, l'e-mail part.
   - Dossier : « Faire traduire » sur un document, suivi au-dessus de la zone d'écriture.
   - Le client donne son accord avant que son document soit montré.
     Il ne voit jamais le prix du traducteur, le traducteur ne voit jamais le prix du client.
   Le traducteur, lui, travaille sur sa propre page (traducteur/, js/traducteur.js).
   ========================================================= */
const Traduction = (() => {
  const euros = (c) => ((c || 0) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const jour = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const icones = () => window.lucide && lucide.createIcons();
  const FINIES = ["terminée", "annulée", "refusée"];
  const recent = (t) => Date.now() - new Date(t.updated_at) < 7 * 864e5;

  // Appel de la fonction serveur, avec un message lisible en cas de refus
  async function serveur(body) {
    const { data, error } = await sb.functions.invoke("traducteur", { body });
    if (error) { const j = await error.context?.json?.().catch(() => null); throw new Error(j?.erreur || "Le serveur ne répond pas : réessayez"); }
    if (data?.erreur) throw new Error(data.erreur);
    return data;
  }
  const rpc = async (nom, args) => { const { data, error } = await sb.rpc(nom, args); if (error) throw new Error(error.code === "P0001" ? error.message : "Action impossible : vérifiez votre connexion"); return data; };
  // Un bouton = une action : bloqué pendant l'envoi, message en cas d'échec
  const agir = (b, f) => async () => { if (b.disabled) return; b.disabled = true; try { await f(); } catch (e) { toast(e.message); } finally { if (b.isConnected) b.disabled = false; } };

  /* ---------- Données d'un dossier ---------- */
  // Le prix du traducteur et la commission ne sont pas lisibles dans la table : gérants et administrateur les reçoivent à part
  const COLS_DOSSIER = "id, chat_id, partenaire_id, demandeur, langue, precisions, documents, statut, consent_at, delai, client_cents, devis_id, commande_at, resultat, faite_at, terminee_at, paye_at, adresse_envoi, lignes, merci_at, test, created_at, updated_at";
  async function equipe(chat) {
    const [r, d] = await Promise.all([sb.from("traductions").select(COLS_DOSSIER + ", partenaires(nom), traduction_messages(*)").eq("chat_id", chat).order("created_at"),
      Store.isGerant() ? sb.rpc("traductions_prix", { p_chat: chat }) : { data: [] }]);
    const prix = Object.fromEntries((d.data || []).map(x => [x.id, x]));
    return { ...r, data: r.data?.map(t => ({ ...t, ...prix[t.id] })) };
  }
  function charger(chat) {
    return Store.isStaff()
      ? equipe(chat)
      : sb.rpc("traductions_client", { p_chat: chat });
  }

  // Accord donné ou demande arrêtée : rangé en une ligne, avec l'avancement
  function resumeFil(m, c) {
    const t = (c.traductions || []).find(x => x.id === m.traduction_id);
    if (!t || t.statut === "consentement") return null;
    return { t: ({ "à chiffrer": "Envoyé au traducteur", "chiffrée": "Prix du traducteur reçu", "commandée": "Traduction en cours", "en cours": "Traduction en cours", "faite": "Traduction en relecture", "terminée": "Traduction terminée" })[t.statut] || "Traduction arrêtée", d: t.langue, non: ["annulée", "refusée"].includes(t.statut) };
  }
  // Où en est la traduction : numéro d'étape, et qui doit agir maintenant
  const NB = 7;
  function etape(t, devisVif) {
    const e = { "consentement": [1, "client"], "à chiffrer": [2, "traducteur"], "chiffrée": devisVif ? [4, "client"] : [3, ""], "commandée": [5, "traducteur"], "en cours": [5, "traducteur"], "faite": [6, ""], "terminée": t.merci_at || t.paye_at ? null : [7, ""] }[t.statut];
    return e ? `<p class="etape-ici${e[1] ? "" : " vous"}"><strong>Étape ${e[0]} sur ${NB}</strong> <span>${e[1] ? `On attend le ${e[1]}` : "À vous de jouer"}</span></p>` : "";
  }
  /* ---------- Carte dans le fil : accord du client ---------- */
  function carte(m, staffView, c) {
    const t = (c.traductions || []).find(x => x.id === m.traduction_id);
    if (!t) return `<div class="msg-bubble">${esc(m.body)}</div>`;
    const noms = t.documents.map(d => typeof d === "string" ? d : d.name);
    const attend = t.statut === "consentement", non = t.statut === "annulée" || t.statut === "refusée";
    const etat = attend ? (staffView ? `<span class="pay-state warn">${ico("clock")} En attente de l'accord du client</span>` : "")
      : non ? `<span class="pay-state muted">${ico("circle-x")} Traduction arrêtée</span>`
      : t.statut === "terminée" ? `<span class="pay-state ok">${ico("circle-check")} Traduction terminée</span>`
      : `<span class="pay-state ok">${ico("circle-check")} Accord donné, traduction suivie par votre conseiller</span>`;
    return `<div class="pay-card">
      <span class="pay-kind small">${ico("languages")} Traduction assermentée</span>
      <p class="trad-p"><span>Langue :</span> <strong>${esc(t.langue)}</strong></p>
      <ul class="trad-docs" translate="no">${noms.map(n => `<li>${ico("file-text")} ${esc(n)}</li>`).join("")}</ul>
      ${attend && !staffView ? `<p class="trad-p">Pour connaître le prix, votre conseiller doit montrer ce document à un traducteur assermenté. Il ne verra rien d'autre de votre dossier.</p>
        <p class="trad-p small muted">Vous ne payez rien maintenant : vous recevrez un devis avant de décider.</p>` : ""}
      ${etat}${attend && !staffView && c.status === "ouvert" ? `<div class="pay-acts"><button type="button" class="btn btn-primary" data-tr-oui="${esc(t.id)}">${ico("check")} J'accepte de montrer ce document</button>
        <button type="button" class="btn btn-ghost btn-sm" data-tr-non="${esc(t.id)}">Je refuse</button></div>` : ""}</div>`;
  }

  /* ---------- Suivi au-dessus de la zone d'écriture (équipe) ---------- */
  const brouillons = new Map(), ouverts = new Set(); // messages en cours et discussions ouvertes : gardés quand l'écran se redessine
  function bloc(c) {
    const ts = (c.traductions || []).filter(t => !FINIES.includes(t.statut) || recent(t));
    if (!ts.length) return "";
    const ecrit = !c.readOnly, g = Store.isGerant();
    return `<div class="dt-bloc">${ts.map(t => {
      const id = esc(t.id), dv = c.devis?.[t.devis_id], devisVif = dv && dv.statut !== "annulé";
      const b = (quoi, icone, texte, cls = "btn-ghost") => ecrit ? `<button type="button" class="btn ${cls} btn-sm" data-tr="${quoi}" data-id="${id}">${ico(icone)} ${texte}</button>` : "";
      // Prix du traducteur et commission : gérants et administrateur ; le conseiller voit le prix du client
      const prix = !t.client_cents ? "" : !Store.isGerant() || !t.prix_cents ? `<p class="trad-prix"><span>Prix du client : <strong>${euros(t.client_cents)}</strong></span><span class="muted">délai : ${esc(t.delai || "")}</span></p>`
        : `<p class="trad-prix"><span>Traducteur : <strong>${euros(t.prix_cents)}</strong></span><span>Client : <strong>${euros(t.client_cents)}</strong></span><span class="muted">commission ${String(+t.commission_pct).replace(".", ",")} % · délai : ${esc(t.delai || "")}</span></p>`;
      const [icone, etat] = ({
        "consentement": ["hourglass", "En attente de l'accord du client pour montrer son document."],
        "à chiffrer": ["hourglass", "En attente du devis du traducteur. Il est prévenu par e-mail."],
        "chiffrée": devisVif ? ["hourglass", dv.statut === "accepté" ? "Devis accepté : en attente du paiement du client." : "Devis envoyé : en attente de l'accord du client."] : ["tag", "Le traducteur a envoyé son devis. Transmettez-le au client."],
        "commandée": ["circle-check", "Payée par le client. Le traducteur est prévenu."],
        "en cours": ["pen-line", "Le traducteur travaille sur ce document."],
        "faite": ["file-check", "Traduction déposée. Relisez-la, puis envoyez-la au client."],
        "terminée": ["circle-check", "Envoyée au client." + (t.paye_at ? " Traducteur payé le " + jour(t.paye_at) + "." : t.merci_at ? " Facture demandée au traducteur." : " Remerciez le traducteur et demandez sa facture.")],
        "refusée": ["circle-x", "Le traducteur n'est pas disponible. Choisissez-en un autre."],
        "annulée": ["circle-x", dv?.refuse_at ? "Le client a refusé le devis." : "Demande annulée."],
      })[t.statut] || ["info", t.statut];
      const acts = [
        t.statut === "chiffrée" && !devisVif ? b("devis", "file-text", "Faire le devis", "btn-primary") : "",
        t.statut === "faite" ? `<a class="btn btn-ghost btn-sm" data-doc="${esc(t.resultat?.path || "")}" target="_blank" rel="noopener">${ico("eye")} Ouvrir la traduction</a>` + b("remettre", "send", "Envoyer au client", "btn-primary") + b("corriger", "undo-2", "Demander une correction") : "",
        t.statut === "terminée" && !t.merci_at && !t.paye_at ? b("merci", "thumbs-up", "Remercier et demander la facture", "btn-primary") : "",
        !["consentement", "annulée", "refusée"].includes(t.statut) ? b("original", "mail", t.adresse_envoi ? "Changer l'adresse postale" : "Demander l'original papier") : "",
        ["consentement", "à chiffrer"].includes(t.statut) || (t.statut === "chiffrée" && dv?.statut !== "accepté") || (g && !FINIES.includes(t.statut)) ? b("annuler", "x", "Annuler", "btn-ghost danger") : "",
      ].join("");
      const ms = [...(t.traduction_messages || [])].sort((a, z) => a.created_at < z.created_at ? -1 : 1);
      const parle = !["consentement", "annulée", "refusée"].includes(t.statut);
      const discussion = parle || ms.length ? `<details class="trad-disc" data-disc="${id}" ${ouverts.has(t.id) ? "open" : ""}><summary>${ico("messages-square")} Discussion avec le traducteur${ms.length ? ` (${ms.length})` : ""}</summary>
          <ul class="trad-msgs">${ms.map(x => `<li class="${x.du_traducteur ? "" : "moi"}"><span class="small muted">${x.du_traducteur ? esc(t.partenaires?.nom || "Traducteur") : x.auteur === Store.s.user ? "Vous" : esc(c.names?.[x.auteur] || "Équipe")} · ${esc(Retour.quand(x.created_at))}</span><span dir="auto">${FactureTrad.message(x.body, t.adresse_envoi)}</span></li>`).join("") || `<li class="small muted">Aucun message. Le client ne voit pas cette discussion.</li>`}</ul>
          ${parle && ecrit ? `<form class="trad-ecrire" data-tr-form="${id}"><label class="sr-only" for="trM${id}">Message au traducteur</label><textarea id="trM${id}" rows="2" maxlength="2000" placeholder="Écrire au traducteur…">${esc(brouillons.get(t.id) || "")}</textarea><button class="btn btn-primary btn-sm">${ico("send")} Envoyer au traducteur</button></form>` : ""}</details>` : "";
      const original = t.adresse_envoi ? `<span class="small muted">${ico("mail")} Original demandé à : ${esc(t.adresse_envoi).replace(/\n/g, ", ")}</span>` : "";
      // Plus rien à faire : une seule ligne
      const range = ["annulée", "refusée"].includes(t.statut) || (t.statut === "terminée" && (t.merci_at || t.paye_at));
      if (range) return `<details class="etape-faite${t.statut === "terminée" ? "" : " non"}" data-etape="t-${id}"><summary>${ico(t.statut === "terminée" ? "circle-check" : "circle-x")} <span><strong>${t.statut === "terminée" ? "Traduction envoyée au client" : "Traduction arrêtée"}</strong> <span class="etape-plus">${esc(t.langue)}</span></span><span class="etape-voir">Voir</span></summary><section class="dt-item trad-item" aria-label="Traduction"><span class="trad-etat">${ico(icone)} <span>${esc(etat)}</span></span>${prix}${original}${acts ? `<div class="btn-row">${acts}</div>` : ""}${discussion}</section></details>`;
      return `<section class="dt-item trad-item ${["commandée", "en cours", "faite", "terminée"].includes(t.statut) ? "ok" : ""}" aria-label="Traduction">
        ${etape(t, devisVif)}<div><strong>${ico("languages")} Traduction (${esc(t.langue.toLowerCase())})</strong> <span class="small muted">${esc(t.partenaires?.nom || "")}</span></div>
        <span class="small muted">${t.lignes?.length ? `<strong>${esc(FactureTrad.detail(t.lignes))}</strong><br>` : ""}${t.documents.map(d => esc(d.name)).join(", ")}</span>
        <span class="trad-etat">${ico(icone)} <span>${esc(etat)}</span></span>${prix}${original}
        ${acts ? `<div class="btn-row">${acts}</div>` : ""}${discussion}</section>`;
    }).join("")}</div>`;
  }

  /* ---------- Branchement (fil du client, fil de l'équipe, suivi) ---------- */
  function brancher(root, c, reload) {
    root.querySelectorAll("[data-tr-oui],[data-tr-non]").forEach(b => b.onclick = agir(b, async () => {
      const ok = !!b.dataset.trOui;
      await rpc("traduction_consentir", { p_id: b.dataset.trOui || b.dataset.trNon, p_ok: ok });
      toast(ok ? "Merci : vous recevrez un devis" : "Votre document ne sera pas montré"); await reload(true);
    }));
    root.querySelectorAll("[data-traduire]").forEach(b => b.onclick = () => demander(c, b.dataset.traduire, reload));
    root.querySelectorAll("[data-disc]").forEach(d => d.ontoggle = () => d.open ? ouverts.add(d.dataset.disc) : ouverts.delete(d.dataset.disc));
    root.querySelectorAll("[data-tr-form]").forEach(f => {
      const id = f.dataset.trForm, z = f.querySelector("textarea"), b = f.querySelector("button");
      z.oninput = () => brouillons.set(id, z.value);
      f.onsubmit = (e) => { e.preventDefault(); if (!z.value.trim()) return z.focus(); agir(b, async () => { await rpc("traduction_ecrire", { p_id: id, p_body: z.value }); brouillons.delete(id); toast("Message envoyé au traducteur"); await reload(true); })(); };
    });
    root.querySelectorAll("[data-tr]").forEach(b => b.onclick = agir(b, async () => {
      const id = b.dataset.id, t = c.traductions.find(x => x.id === id); if (!t) return;
      if (b.dataset.tr === "devis") return Devis.ouvrir(c, reload, null, id);
      if (b.dataset.tr === "original") {
        const a = await rpc("agence_lire").catch(() => ({})), v = await adressePostale(t.adresse_envoi || (a?.adresse ? `${a.nom}\n${a.adresse}` : t.test ? "Papiers & Démarches (essai)\n1 rue de l'Exemple\n31000 Toulouse" : "")); if (!v) return;
        await rpc("traduction_original", { p_id: id, p_adresse: v }); toast("Adresse envoyée au traducteur");
      }
      if (b.dataset.tr === "annuler") {
        if (!confirm(["commandée", "en cours", "faite"].includes(t.statut) ? "Le client a déjà payé. Annuler quand même cette traduction ? Le remboursement se fait à part." : "Annuler cette traduction ?")) return;
        await rpc("traduction_annuler", { p_id: id }); toast("Traduction annulée");
      }
      if (b.dataset.tr === "remettre") {
        if (!confirm("Envoyer cette traduction au client ? Vérifiez d'abord que vous l'avez relue.")) return;
        await rpc("traduction_remettre", { p_id: id }); toast("Traduction envoyée au client");
      }
      if (b.dataset.tr === "merci") { await rpc("traduction_feliciter", { p_id: id }); toast("Le traducteur est remercié et peut envoyer sa facture"); }
      if (b.dataset.tr === "corriger") {
        const v = await saisir("Demander une correction", "Que faut-il corriger ?", "Ex. : la date de naissance, ligne 3"); if (!v) return;
        await rpc("traduction_corriger", { p_id: id, p_body: v }); toast("Correction demandée au traducteur");
      }
      await reload(true);
    }));
  }

  /* ---------- Petites fenêtres ---------- */
  function fenetre(html) {
    const d = document.createElement("dialog"); d.className = "pay-dialog trad-dialog"; d.innerHTML = html;
    document.body.appendChild(d); icones();
    const fermer = () => { if (d.open) d.close(); d.remove(); };
    d.querySelectorAll("[data-x]").forEach(b => b.onclick = fermer);
    d.addEventListener("cancel", (e) => { e.preventDefault(); d.dispatchEvent(new Event("ferme")); fermer(); });
    d.showModal();
    return { d, $: (s) => d.querySelector(s), fermer, dire: (t) => { const e = d.querySelector("[data-err]"); e.textContent = t; e.hidden = !t; } };
  }
  const ERR = `<p class="dv-msg err" role="alert" data-err hidden></p>`;
  const saisir = (titre, label, ex, valeur = "") => new Promise((fin) => {
    const f = fenetre(`<form class="stack" novalidate><h3>${esc(titre)}</h3><div class="field"><label for="trS">${esc(label)}</label><textarea id="trS" rows="3" maxlength="1500" placeholder="${esc(ex)}">${esc(valeur)}</textarea></div>${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-non>Annuler</button><button class="btn btn-primary">${ico("send")} Envoyer</button></div></form>`);
    f.d.addEventListener("ferme", () => fin(null));
    f.$("[data-non]").onclick = () => { f.fermer(); fin(null); };
    f.$("form").onsubmit = (e) => { e.preventDefault(); const v = f.$("#trS").value.trim(); if (!v) return f.dire("Remplissez d'abord cette case."); f.fermer(); fin(v); };
  });

  // Adresse de l'original papier : une case par information, pour qu'elle soit toujours complète
  const adressePostale = (valeur) => new Promise((fin) => {
    const [, avant = "", cp = "", ville = ""] = String(valeur || "").trim().match(/^([\s\S]*?)[\s,]+(\d{4,5})\s+([^\n]+)$/) || [];
    const l = avant.split("\n").map(x => x.trim()).filter(Boolean), nom = l.length > 1 ? l.shift() : "";
    const champ = (id, label, v, plus) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" value="${esc(v)}" autocomplete="off" ${plus}></div>`;
    const f = fenetre(`<form class="stack" novalidate><h3>Où envoyer l'original papier ?</h3><p class="small muted">Le traducteur verra cette adresse en entier dans sa demande et l'écrira sur l'enveloppe.</p>
      ${champ("orN", "Nom sur l'enveloppe", nom, 'maxlength="100" placeholder="Ex. : Papiers &amp; Démarches"')}${champ("orR", "Numéro et rue", l.join(", "), 'maxlength="160" placeholder="Ex. : 12 rue des Lilas"')}
      ${champ("orC", "Code postal", cp, 'inputmode="numeric" maxlength="5"')}${champ("orV", "Ville", ville, 'maxlength="80"')}${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-non>Annuler</button><button class="btn btn-primary">${ico("send")} Envoyer l'adresse</button></div></form>`);
    const v = (id) => f.$("#" + id).value.trim().replace(/\s+/g, " ");
    if (typeof Adresse !== "undefined") Adresse.brancher(f.$("#orR"), (a) => { f.$("#orR").value = a.rue; f.$("#orC").value = a.cp; f.$("#orV").value = a.ville; });
    f.d.addEventListener("ferme", () => fin(null));
    f.$("[data-non]").onclick = () => { f.fermer(); fin(null); };
    f.$("form").onsubmit = (e) => {
      e.preventDefault(); f.dire("");
      const manque = [["orN", "Écrivez le nom à mettre sur l'enveloppe.", v("orN").length > 1], ["orR", "Écrivez le numéro et la rue.", v("orR").length > 3], ["orC", "Écrivez le code postal, en chiffres.", /^\d{4,5}$/.test(v("orC"))], ["orV", "Écrivez la ville.", v("orV").length > 1]].find(x => !x[2]);
      if (manque) { f.dire(manque[1]); return f.$("#" + manque[0]).focus(); }
      const a = `${v("orN")}\n${v("orR")}\n${v("orC")} ${v("orV")}`; f.fermer(); fin(a);
    };
  });

  /* ---------- « Faire traduire » ---------- */
  // s : la demande remplie par le client (langue, type et documents déjà choisis)
  async function demander(c, msgId, reload, s = null) {
    const [{ data: tous, error }, { data: ts }] = await Promise.all([sb.from("partenaires").select("id, nom, langue, test").eq("statut", "partenaire").order("langue").order("nom"), sb.rpc("partenaires_tarifs")]);
    if (error) return toast("Les traducteurs n'ont pas pu être chargés : réessayez");
    // Le traducteur de test ne travaille qu'avec le client de test, et inversement (la base le vérifie aussi)
    const essai = !!Store.s.users.find(u => u.id === c.client)?.test, ps = tous.filter(p => !!p.test === essai);
    if (Store.isAdmin() && !essai && !ps.length && tous.length) {
      return void fenetre(`<div class="stack"><h3>Pas encore de vrai traducteur</h3><p style="margin:0">Ce dossier vient d'un compte client normal. Votre traducteur de test ne travaille qu'avec le client de test : la demande s'arrête donc ici.</p>
        <p style="margin:0">Pour essayer jusqu'au bout, passez par la simulation, dans « Administration ».</p>
        <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Fermer</button><a class="btn btn-primary" href="#/admin/administration" data-x>${ico("flask-conical")} Aller à la simulation</a></div></div>`)
        .d.querySelector("a").addEventListener("click", () => { location.hash = "#/admin/administration"; });
    }
    if (!ps.length || (s && !ps.some(p => p.langue === s.langue))) {
      return void fenetre(`<div class="stack"><h3>Aucun traducteur partenaire${s ? ` (${esc(s.langue.toLowerCase())})` : ""}</h3><p style="margin:0">Proposez d'abord un partenariat à un traducteur, dans « Outils », puis « Traducteurs assermentés ».</p>
        <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Fermer</button><a class="btn btn-primary" href="#/admin/outils/traducteurs" data-x>${ico("languages")} Voir les traducteurs</a></div></div>`)
        .d.querySelector("a").addEventListener("click", () => { location.hash = "#/admin/outils/traducteurs"; });
    }
    const docs = c.messages.filter(m => m.attachment && !m.doc_state), langues = [...new Set(ps.map(p => p.langue))];
    // Le type de document donne tout de suite son tarif au traducteur, qui le confirme
    const doc = (m) => { const k = esc(m.id), oui = m.id === msgId || !!s?.messages.includes(m.id), ty = s?.messages.includes(m.id) ? s.type : ""; return `<div class="trad-doc"><label class="check"><input type="checkbox" name="d" value="${k}" ${oui ? "checked" : ""}> <span>${esc(m.attachment.name || "Document")}</span></label>
      <div class="tr-ligne" data-l="${k}" ${oui ? "" : "hidden"}><div class="field"><label for="ty${k}">Type de document</label><select id="ty${k}" data-type><option value="">Choisir…</option>${TARIFS_TRAD.filter(x => x.id !== "courrier").map(x => `<option value="${x.id}" ${x.id === ty ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></div>
        <div class="field tr-qte" ${TARIFS_TRAD.find(x => x.id === ty)?.unite === "la page" ? "" : "hidden"}><label for="qt${k}">Pages</label><input id="qt${k}" data-qte inputmode="numeric" maxlength="3" autocomplete="off" value="${esc(m.attachment.pages || 1)}"></div></div></div>`; };
    const f = fenetre(`<form class="stack" novalidate><h3>Faire traduire</h3>
      <fieldset class="trad-choix"><legend>Documents à traduire</legend>${docs.map(doc).join("")}</fieldset>
      <div class="field"><label for="trG">Langue de la traduction</label><select id="trG">${langues.length > 1 ? `<option value="">Choisir…</option>` : ""}${langues.map(l => `<option value="${esc(l)}" ${s?.langue === l ? "selected" : ""}>Français – ${esc(l.toLowerCase())}</option>`).join("")}</select></div>
      <div class="field"><label for="trP">Traducteur</label><select id="trP"></select><p class="small muted" style="margin:6px 0 0" data-habituel hidden></p></div>
      <div class="field"><label for="trN">Précisions pour le traducteur <span class="muted">(facultatif)</span></label><textarea id="trN" rows="2" maxlength="1000" placeholder="Ex. : acte de naissance pour la préfecture, original papier demandé"></textarea></div>
      <p class="small muted" style="margin:0" data-accord></p>${ERR}
      ${s || Souhait.enCours(c) ? "" : `<button type="button" class="linklike" data-autre-doc>Le bon document n'est pas là ? Le demander au client</button>`}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico("send")} Envoyer la demande</button></div></form>`);
    const ad = f.$("[data-autre-doc]"); if (ad) ad.onclick = () => { f.fermer(); Souhait.proposer(c, reload); };
    // Le client a demandé lui-même cette traduction, dans cette langue : son accord est déjà donné (la base vérifie)
    const direct = () => { const ids = [...f.d.querySelectorAll("[name=d]:checked")].map(x => x.value), l = f.$("#trG").value; return ids.length > 0 && ids.every(i => (c.souhaits || []).some(z => z.statut === "envoyée" && z.accord_at && z.langue === l && z.messages.includes(i))); };
    const phrase = () => { f.$("[data-accord]").textContent = direct() ? "Le client a déjà donné son accord. Le traducteur reçoit tout de suite les documents cochés et confirme son tarif et son délai." : "Le client confirme d'abord sa demande dans la conversation. Le traducteur reçoit ensuite les documents cochés et confirme son tarif et son délai."; };
    // Prix habituel du traducteur choisi, pour les documents cochés : à annoncer au client
    const habituel = () => {
      const t = ts?.find(x => x.id === f.$("#trP").value)?.client, z = f.$("[data-habituel]");
      const ls = [...f.d.querySelectorAll("[name=d]:checked")].map(x => { const l = x.closest(".trad-doc"), y = l.querySelector("[data-type]").value; return (t?.[y] || 0) * (l.querySelector(".tr-qte").hidden ? 1 : parseInt(l.querySelector("[data-qte]").value, 10) || 0); });
      const ok = ls.length && ls.every(Boolean); z.hidden = !ok; if (ok) z.textContent = `Prix habituel pour le client : ${euros(ls.reduce((a, b) => a + b, 0))}. Le traducteur le confirme.`;
    };
    f.d.addEventListener("input", habituel); f.d.addEventListener("change", habituel);
    // Seulement les traducteurs de la langue choisie
    const parLangue = () => { const l = f.$("#trG").value, qui = ps.filter(p => p.langue === l); f.$("#trP").disabled = !l;
      f.$("#trP").innerHTML = (l && qui.length === 1 ? "" : `<option value="">${l ? "Choisir…" : "Choisissez d'abord la langue"}</option>`) + qui.map(p => `<option value="${esc(p.id)}">${esc(p.nom)}${p.test ? " (essai)" : ""}</option>`).join(""); };
    f.$("#trG").onchange = () => { parLangue(); phrase(); }; parLangue(); phrase(); habituel();
    f.d.querySelectorAll("[name=d]").forEach(x => x.onchange = () => { x.closest(".trad-doc").querySelector(".tr-ligne").hidden = !x.checked; phrase(); });
    f.d.querySelectorAll("[data-type]").forEach(s => s.onchange = () => { s.closest(".tr-ligne").querySelector(".tr-qte").hidden = TARIFS_TRAD.find(x => x.id === s.value)?.unite !== "la page"; });
    f.$("form").onsubmit = async (e) => {
      e.preventDefault(); f.dire("");
      const ids = [...f.d.querySelectorAll("[name=d]:checked")].map(x => x.value), p = f.$("#trP").value, b = f.$("button.btn-primary");
      if (!ids.length) return f.dire("Cochez au moins un document.");
      if (ids.length > 5) return f.dire("Cinq documents au plus.");
      const lignes = [...f.d.querySelectorAll("[name=d]:checked")].map(x => { const l = x.closest(".trad-doc"), q = l.querySelector(".tr-qte"); return { type: l.querySelector("[data-type]").value, qte: q.hidden ? 1 : parseInt(l.querySelector("[data-qte]").value, 10) || 0 }; });
      if (lignes.some(l => !l.type)) return f.dire("Indiquez le type de chaque document coché.");
      if (lignes.some(l => !(l.qte >= 1 && l.qte <= 200))) return f.dire("Indiquez le nombre de pages.");
      if (!f.$("#trG").value) return f.dire("Choisissez la langue.");
      if (!p) return f.dire("Choisissez le traducteur.");
      b.disabled = true; const deja = direct();
      try { await rpc("traduction_demander", { p_chat: c.id, p_partenaire: p, p_messages: ids, p_precisions: f.$("#trN").value, p_lignes: lignes }); }
      catch (x) { b.disabled = false; return f.dire(x.message); }
      f.fermer(); toast(deja ? "Demande envoyée au traducteur" : "Demande envoyée : le client doit la confirmer"); await reload(true);
    };
  }

  /* ---------- Outils › Traducteurs : partenariats ---------- */
  const COLS = "id, contact_id, nom, langue, email, statut, propose_par, invite_at, accepte_at, test, created_at, delai_habituel";
  // tarifs : prix à annoncer au client, commission comprise ; tarifsTrad : prix du traducteur, gérants et administrateur
  const partenaires = async () => {
    const [{ data: ps }, { data: ts }] = await Promise.all([sb.from("partenaires").select(COLS).order("nom"), sb.rpc("partenaires_tarifs")]);
    const par = Object.fromEntries((ts || []).map(t => [t.id, t]));
    return (ps || []).map(p => ({ ...p, tarifs: par[p.id]?.client || {}, tarifsTrad: par[p.id]?.traducteur || null }));
  };
  const nomDe = (uid) => { const u = Store.s.users.find(x => x.id === uid); return uid === Store.s.user ? "vous" : u?.first || "un conseiller"; };
  // Partie « partenariat » d'une fiche. p : partenaire ou undefined ; c : contact de l'annuaire
  function etat(p, c) {
    const g = Store.isGerant(), b = (quoi, icone, texte, cls = "btn-ghost") => `<button type="button" class="btn ${cls} btn-sm" data-pa="${quoi}" ${p ? `data-id="${esc(p.id)}"` : ""} ${c ? `data-contact="${esc(c.id)}"` : ""}>${ico(icone)} ${texte}</button>`;
    const proposer = c ? b("proposer", "handshake", g ? "Inviter comme partenaire" : "Proposer comme partenaire", "btn-primary") : "";
    if (!p) return proposer ? `<div class="trad-part">${proposer}</div>` : "";
    const [cls, texte, acts] = ({
      "à valider": ["warn", `Partenariat proposé par ${esc(nomDe(p.propose_par))}, à valider par un gérant`, g ? b("valider", "send", "Valider et inviter", "btn-primary") + b("refuser", "x", "Refuser", "btn-ghost danger") : ""],
      "invité": ["warn", `Invitation envoyée${p.invite_at ? " le " + jour(p.invite_at) : ""}, en attente de sa réponse`, g ? b("valider", "refresh-cw", "Renvoyer l'invitation") + b("arreter", "x", "Arrêter", "btn-ghost danger") : ""],
      "partenaire": ["ok", "Partenaire", g ? b("arreter", "x", "Arrêter le partenariat", "btn-ghost danger") : ""],
      "refusé": ["", "Partenariat refusé par un gérant", g ? proposer : ""],
      "arrêté": ["", "Partenariat arrêté", g ? proposer : ""],
    })[p.statut];
    return `<div class="trad-part"><span class="pay-state ${cls || "muted"}">${ico(cls === "ok" ? "badge-check" : cls === "warn" ? "clock" : "circle-x")} <span>${texte}${p.test ? " (essai)" : ""}</span></span>${acts}</div>`;
  }
  // Résumé sur la carte de la liste ; les actions sont dans la fiche
  function resume(p) {
    const [cls, icone, texte] = ({ "à valider": ["warn", "clock", "À valider par un gérant"], "invité": ["warn", "clock", "Invitation envoyée"], "partenaire": ["ok", "badge-check", "Partenaire"], "refusé": ["muted", "circle-x", "Partenariat refusé"], "arrêté": ["muted", "circle-x", "Partenariat arrêté"] })[p?.statut] || ["muted", "circle", "Pas encore partenaire"];
    return `<span class="pay-state ${cls}" style="margin:0">${ico(icone)} <span>${texte}${p?.test ? " (essai)" : ""}</span></span>`;
  }
  async function inviter(id) { const r = await serveur({ action: "inviter", id }); toast("Invitation envoyée à " + r.email); }
  function brancherFiches(box, contacts, refaire) {
    box.querySelectorAll("[data-pa]").forEach(b => b.onclick = agir(b, async () => {
      const id = b.dataset.id, quoi = b.dataset.pa;
      if (quoi === "proposer") return proposer(contacts.find(x => String(x.id) === b.dataset.contact), refaire);
      if (quoi === "valider") { if (!confirm("Envoyer l'invitation par e-mail à ce traducteur ?")) return; try { await inviter(id); } finally { await refaire(); } return; }
      if (!confirm(quoi === "refuser" ? "Refuser ce partenariat ?" : "Arrêter ce partenariat ? Le traducteur n'aura plus accès à son espace.")) return;
      await rpc("partenaire_statut", { p_id: id, p_statut: quoi === "refuser" ? "refusé" : "arrêté" });
      toast(quoi === "refuser" ? "Partenariat refusé" : "Partenariat arrêté"); await refaire();
    }));
  }
  // c : contact de l'annuaire, ou rien pour un traducteur hors liste (gérant)
  function proposer(c, refaire) {
    const g = Store.isGerant(), mail = c?.email || "";
    const f = fenetre(`<form class="stack" novalidate><h3>Proposer un partenariat</h3>
      ${c ? `<p style="margin:0"><strong>${esc(c.nom)}</strong><br><span class="small muted">Français – ${esc(c.domaine.toLowerCase())}</span></p>` : `
      <div class="field"><label for="paN">Nom du traducteur</label><input id="paN" maxlength="120" autocomplete="off"></div>
      <div class="field"><label for="paL">Langue</label><input id="paL" maxlength="60" autocomplete="off" placeholder="Ex. : Arabe"></div>`}
      ${mail ? `<p style="margin:0">E-mail : <strong class="trad-mail">${esc(mail)}</strong></p>` : `<div class="field"><label for="paE">E-mail</label><input id="paE" type="email" inputmode="email" autocapitalize="none" autocomplete="off" maxlength="200"></div>`}
      ${!c && Store.isAdmin() ? `<label class="check small"><input type="checkbox" id="paT"> <span>Traducteur d'essai : seulement avec le client de test</span></label>` : ""}
      <p class="small muted" style="margin:0">${g ? "Il reçoit un e-mail qui présente l'agence et explique le partenariat, avec un lien pour lire les conditions et choisir son mot de passe." : "Votre gérant doit d'abord valider. L'e-mail part ensuite."}</p>${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico("send")} ${g ? "Envoyer l'invitation" : "Demander à mon gérant"}</button></div></form>`);
    f.$("form").onsubmit = async (e) => {
      e.preventDefault(); f.dire("");
      const b = f.$("button.btn-primary"), m = mail || f.$("#paE").value.trim();
      if (!c && (f.$("#paN").value.trim().length < 2 || f.$("#paL").value.trim().length < 2)) return f.dire("Indiquez le nom et la langue.");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return f.dire("Indiquez une adresse e-mail valide.");
      b.disabled = true;
      let id;
      try { id = await rpc("partenaire_proposer", { p_contact: c?.id ?? null, p_nom: f.$("#paN")?.value ?? null, p_langue: f.$("#paL")?.value ?? null, p_email: m, p_test: !!f.$("#paT")?.checked }); }
      catch (x) { b.disabled = false; return f.dire(x.message); }
      f.fermer();
      if (g) { try { await inviter(id); } catch (x) { toast(x.message); } } else toast("Proposition envoyée à votre gérant");
      await refaire();
    };
  }
  // Ce qu'il faut pour le virement, repris de la facture
  // À coller dans l'appli de la banque : IBAN sans espaces, montant avec une virgule
  const aCopier = (f) => [["Nom", f.contenu.emetteur.titulaire], ["IBAN", f.contenu.emetteur.iban.replace(/\s/g, "")], ["Montant", (f.contenu.ttc / 100).toFixed(2).replace(".", ",")], ["Référence", f.numero]];
  const virement = (f) => !f ? `<br><span class="small muted">${ico("clock")} Facture pas encore reçue</span>` : `<br><span class="small">Facture ${esc(f.numero)} · titulaire : <strong>${esc(f.contenu.emetteur.titulaire)}</strong><br>IBAN : <strong class="trad-iban">${esc(FactureTrad.iban(f.contenu.emetteur.iban))}</strong></span>
    ${f.contenu.iban_change ? `<br><span class="pay-state warn">${ico("triangle-alert")} Nouvel IBAN : appelez le traducteur pour vérifier avant de payer</span>` : f.contenu.iban_premier ? `<br><span class="pay-state warn">${ico("triangle-alert")} Premier paiement : vérifiez l'IBAN par téléphone</span>` : ""}<br><button type="button" class="linklike small" data-fac="${esc(f.traduction_id)}">Voir la facture</button> · <button type="button" class="linklike small" data-facpdf="${esc(f.traduction_id)}">Télécharger en PDF</button>
    <span class="trad-copier" role="group" aria-label="Copier pour le virement"><span class="small muted">Copier pour le virement :</span>${aCopier(f).map(([n, v]) => `<button type="button" class="btn btn-ghost btn-sm" data-copier="${esc(v)}" data-quoi="${n}" aria-label="Copier : ${n}">${ico("copy")} ${n}</button>`).join("")}</span>`;
  // Haut de la page des traducteurs : partenaires hors annuaire, et ce que l'agence doit (gérants)
  async function entete(box, ps, refaire, fiche) {
    const g = Store.isGerant(), hors = ps.filter(p => !p.contact_id);
    const [{ data: lus }, { data: sommes }] = g ? await Promise.all([sb.from("traductions").select("id, chat_id, langue, statut, faite_at, partenaires(nom)").in("statut", ["faite", "terminée"]).is("paye_at", null).order("faite_at"), sb.rpc("traductions_dues")]) : [{ data: [] }, { data: [] }];
    const [{ data: fs }, { data: agence }] = g ? await Promise.all([sb.rpc("traducteur_factures_lire"), sb.rpc("agence_lire")]) : [{ data: [] }, { data: null }], fac = Object.fromEntries((fs || []).map(x => [x.traduction_id, x]));
    const du = Object.fromEntries((sommes || []).map(x => [x.id, x.prix_cents])), dus = (lus || []).filter(t => du[t.id]).map(t => ({ ...t, prix_cents: du[t.id] }));
    box.innerHTML = `${dus?.length ? `<section class="card trad-dus"><h3>${ico("wallet")} Traducteurs à payer</h3><p class="small muted">Payez par virement quand la facture est arrivée, puis notez-le ici.</p><ul class="dv-liste">${dus.map(t => `<li><span>${esc(t.partenaires?.nom || "Traducteur")}<br><span class="small muted">n° ${esc(t.id.slice(0, 6).toUpperCase())} · rendue le ${esc(jour(t.faite_at))}</span>${virement(fac[t.id])}</span><span class="dv-ta-acts"><strong>${euros(t.prix_cents)}</strong><button type="button" class="btn btn-ghost btn-sm" data-du="${esc(t.id)}" ${fac[t.id] ? "" : "data-sans"}>${ico("check")} Noter payé</button></span></li>`).join("")}</ul></section>` : ""}
      ${g && agence ? `<details class="card trad-agence" ${agence.nom ? "" : "open"}><summary>${ico("building-2")} <strong>Coordonnées de l'agence sur les factures</strong>${agence.nom ? "" : ` <span class="pay-state warn">À compléter</span>`}</summary><form class="stack" novalidate>
        <p class="small muted" style="margin:0">Sans elles, les traducteurs ne peuvent pas facturer.</p><div class="field"><label for="agN">Nom de l'entreprise</label><input id="agN" maxlength="120" value="${esc(agence.nom || BRAND.name)}"></div>
        <div class="field"><label for="agA">Adresse</label><textarea id="agA" rows="2" maxlength="300">${esc(agence.adresse || BRAND.address)}</textarea></div><div class="field"><label for="agS">SIRET</label><input id="agS" inputmode="numeric" maxlength="20" value="${esc(agence.siret || BRAND.siret)}"></div>
        <p class="small muted" style="margin:0">Vérifiez avant d'enregistrer.</p><button class="btn btn-primary btn-sm">${ico("save")} Enregistrer</button></form></details>` : ""}
      ${hors.length ? `<section class="dem-group"><h3>Partenaires hors annuaire</h3><ul class="ct-liste">${hors.map(p => `<li class="card ct-carte"><button type="button" class="linklike ct-nom" data-trfiche="${esc(p.id)}">${esc(p.nom)}</button><span class="small muted">Français – ${esc(p.langue.toLowerCase())}</span><span class="small trad-mail">${esc(p.email)}</span>${resume(p)}<button type="button" class="btn btn-ghost btn-sm" data-trfiche="${esc(p.id)}">${ico("id-card")} Voir la fiche</button></li>`).join("")}</ul></section>` : ""}
      <div class="btn-row">${Partenaire.comparables(ps).length ? `<button type="button" class="btn btn-ghost btn-sm" data-comparer>${ico("scale")} Comparer les tarifs</button>` : ""}${g ? `<button type="button" class="btn btn-ghost btn-sm" data-ajout>${ico("plus")} Ajouter un traducteur hors annuaire</button>` : ""}<a class="btn btn-ghost btn-sm" href="traducteurs.html">${ico("circle-help")} Comment ça marche ?</a></div>`;
    icones();
    const fa = box.querySelector(".trad-agence form");
    if (fa) fa.onsubmit = (e) => { e.preventDefault(); agir(fa.querySelector("button"), async () => { await rpc("agence_regler", { p_nom: fa.querySelector("#agN").value, p_adresse: fa.querySelector("#agA").value, p_siret: fa.querySelector("#agS").value }); toast("Coordonnées enregistrées"); await refaire(); })(); };
    box.querySelectorAll("[data-fac]").forEach(b => b.onclick = () => { if (!FactureTrad.ouvrir(fac[b.dataset.fac])) toast("Votre navigateur bloque la fenêtre : autorisez-la, puis réessayez"); });
    box.querySelectorAll("[data-copier]").forEach(b => b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copier); toast(`${b.dataset.quoi} copié : ${b.dataset.copier}`.replace("Référence copié", "Référence copiée")); }
      catch { toast("Copie impossible sur cet appareil : recopiez ce qui est affiché"); }
    });
    box.querySelectorAll("[data-facpdf]").forEach(b => b.onclick = () => FactureTrad.telecharger(fac[b.dataset.facpdf]));
    box.querySelector("[data-ajout]")?.addEventListener("click", () => proposer(null, refaire));
    box.querySelectorAll("[data-du]").forEach(b => b.onclick = agir(b, async () => {
      if (!confirm("sans" in b.dataset ? "Sa facture n'est pas encore arrivée. Noter quand même ce traducteur comme payé ?" : "Avez-vous fait le virement ? Le traducteur recevra un e-mail de confirmation.")) return;
      await rpc("traduction_payer", { p_id: b.dataset.du, p_paye: true, p_iban: fac[b.dataset.du]?.contenu?.emetteur?.iban || null }); toast("Noté comme payé : le traducteur est prévenu par e-mail"); await refaire();
    }));
    box.querySelectorAll("[data-trfiche]").forEach(b => b.onclick = () => fiche(b.dataset.trfiche));
    box.querySelector("[data-comparer]")?.addEventListener("click", () => Partenaire.comparer(ps, fiche));
  }

  /* ---------- Page Tarifs (gérants et administrateur) : la commission ---------- */
  async function reglage(el) {
    if (!Store.isGerant()) return;
    const s = document.createElement("div"); s.className = "card"; s.style.marginTop = "20px"; el.appendChild(s);
    const { data } = await sb.rpc("commission_lire");
    if (data == null) { s.remove(); return; }
    s.innerHTML = `<h3 style="margin-top:0">${ico("languages")} Commission sur les traductions</h3>
      <p class="small muted">Ajoutée au prix du traducteur. Le client voit seulement le prix final. Un changement vaut pour les prochains prix, pas pour ceux déjà donnés.</p>
      <form class="trad-com" novalidate><div class="field"><label for="trC">Commission (%)</label><input id="trC" inputmode="decimal" value="${String(+data).replace(".", ",")}"></div><button class="btn btn-primary">${ico("save")} Enregistrer</button></form><p class="small" data-ex></p>`;
    icones();
    const z = s.querySelector("#trC"), lire = () => /^\d+([.,]\d)?$/.test(z.value.trim()) ? parseFloat(z.value.replace(",", ".")) : NaN;
    const ex = () => { const v = lire(); s.querySelector("[data-ex]").textContent = v >= 0 && v <= 100 ? `Exemple : le traducteur demande 40 €, le client paie ${euros(Math.round(4000 * (1 + v / 100)))}.` : "Écrivez un nombre entre 0 et 100."; };
    z.oninput = ex; ex();
    s.querySelector("form").onsubmit = (e) => { e.preventDefault(); const v = lire(); if (!(v >= 0 && v <= 100)) return z.focus(); agir(s.querySelector("button"), async () => { await rpc("commission_regler", { p: v }); toast("Commission enregistrée"); })(); };
  }

  return { charger, carte, resumeFil, bloc, brancher, demander, partenaires, etat, brancherFiches, resume, entete, reglage, outils: { euros, rpc, agir, fenetre, ERR } };
})();
