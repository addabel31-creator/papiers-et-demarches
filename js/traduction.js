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
  const COLS_DOSSIER = "id, chat_id, partenaire_id, demandeur, langue, precisions, documents, statut, consent_at, delai, client_cents, devis_id, commande_at, resultat, faite_at, terminee_at, paye_at, test, created_at, updated_at";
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
        "à chiffrer": ["hourglass", "En attente du prix du traducteur. Il est prévenu par e-mail."],
        "chiffrée": devisVif ? ["hourglass", dv.statut === "accepté" ? "Devis accepté : en attente du paiement du client." : "Devis envoyé : en attente de l'accord du client."] : ["tag", "Le traducteur a donné son prix. Envoyez le devis au client."],
        "commandée": ["circle-check", "Payée par le client. Le traducteur est prévenu."],
        "en cours": ["pen-line", "Le traducteur travaille sur ce document."],
        "faite": ["file-check", "Traduction déposée. Relisez-la, puis envoyez-la au client."],
        "terminée": ["circle-check", "Envoyée au client." + (t.paye_at ? " Traducteur payé le " + jour(t.paye_at) + "." : " Traducteur à payer.")],
        "refusée": ["circle-x", "Le traducteur n'est pas disponible. Choisissez-en un autre."],
        "annulée": ["circle-x", "Demande annulée."],
      })[t.statut] || ["info", t.statut];
      const acts = [
        t.statut === "chiffrée" && !devisVif ? b("devis", "file-text", "Faire le devis", "btn-primary") : "",
        t.statut === "faite" ? `<a class="btn btn-ghost btn-sm" data-doc="${esc(t.resultat?.path || "")}" target="_blank" rel="noopener">${ico("eye")} Ouvrir la traduction</a>` + b("remettre", "send", "Envoyer au client", "btn-primary") + b("corriger", "undo-2", "Demander une correction") : "",
        ["consentement", "à chiffrer"].includes(t.statut) || (t.statut === "chiffrée" && dv?.statut !== "accepté") || (g && !FINIES.includes(t.statut)) ? b("annuler", "x", "Annuler", "btn-ghost danger") : "",
      ].join("");
      const ms = [...(t.traduction_messages || [])].sort((a, z) => a.created_at < z.created_at ? -1 : 1);
      const parle = !["consentement", "annulée", "refusée"].includes(t.statut);
      const discussion = parle || ms.length ? `<details class="trad-disc" data-disc="${id}" ${ouverts.has(t.id) ? "open" : ""}><summary>${ico("messages-square")} Discussion avec le traducteur${ms.length ? ` (${ms.length})` : ""}</summary>
          <ul class="trad-msgs">${ms.map(x => `<li class="${x.du_traducteur ? "" : "moi"}"><span class="small muted">${x.du_traducteur ? esc(t.partenaires?.nom || "Traducteur") : x.auteur === Store.s.user ? "Vous" : esc(c.names?.[x.auteur] || "Équipe")} · ${esc(Retour.quand(x.created_at))}</span><span dir="auto">${esc(x.body).replace(/\n/g, "<br>")}</span></li>`).join("") || `<li class="small muted">Aucun message. Le client ne voit pas cette discussion.</li>`}</ul>
          ${parle && ecrit ? `<form class="trad-ecrire" data-tr-form="${id}"><label class="sr-only" for="trM${id}">Message au traducteur</label><textarea id="trM${id}" rows="2" maxlength="2000" placeholder="Écrire au traducteur…">${esc(brouillons.get(t.id) || "")}</textarea><button class="btn btn-primary btn-sm">${ico("send")} Envoyer au traducteur</button></form>` : ""}</details>` : "";
      return `<section class="dt-item trad-item ${["commandée", "en cours", "faite", "terminée"].includes(t.statut) ? "ok" : ""}" aria-label="Traduction">
        <div><strong>${ico("languages")} Traduction (${esc(t.langue.toLowerCase())})</strong> <span class="small muted">${esc(t.partenaires?.nom || "")}</span></div>
        <span class="small muted">${t.documents.map(d => esc(d.name)).join(", ")}</span>
        <span class="trad-etat">${ico(icone)} <span>${esc(etat)}</span></span>${prix}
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
      if (b.dataset.tr === "annuler") {
        if (!confirm(["commandée", "en cours", "faite"].includes(t.statut) ? "Le client a déjà payé. Annuler quand même cette traduction ? Le remboursement se fait à part." : "Annuler cette traduction ?")) return;
        await rpc("traduction_annuler", { p_id: id }); toast("Traduction annulée");
      }
      if (b.dataset.tr === "remettre") {
        if (!confirm("Envoyer cette traduction au client ? Vérifiez d'abord que vous l'avez relue.")) return;
        await rpc("traduction_remettre", { p_id: id }); toast("Traduction envoyée au client");
      }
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
  const saisir = (titre, label, ex) => new Promise((fin) => {
    const f = fenetre(`<form class="stack" novalidate><h3>${esc(titre)}</h3><div class="field"><label for="trS">${esc(label)}</label><textarea id="trS" rows="3" maxlength="1500" placeholder="${esc(ex)}"></textarea></div>${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-non>Annuler</button><button class="btn btn-primary">${ico("send")} Envoyer</button></div></form>`);
    f.d.addEventListener("ferme", () => fin(null));
    f.$("[data-non]").onclick = () => { f.fermer(); fin(null); };
    f.$("form").onsubmit = (e) => { e.preventDefault(); const v = f.$("#trS").value.trim(); if (!v) return f.dire("Écrivez d'abord votre demande."); f.fermer(); fin(v); };
  });

  /* ---------- « Faire traduire » ---------- */
  async function demander(c, msgId, reload) {
    const { data: ps, error } = await sb.from("partenaires").select("id, nom, langue, test").eq("statut", "partenaire").order("langue").order("nom");
    if (error) return toast("Les traducteurs n'ont pas pu être chargés : réessayez");
    if (!ps.length) {
      return void fenetre(`<div class="stack"><h3>Aucun traducteur partenaire</h3><p style="margin:0">Proposez d'abord un partenariat à un traducteur, dans « Outils », puis « Traducteurs assermentés ».</p>
        <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Fermer</button><a class="btn btn-primary" href="#/admin/outils/traducteurs" data-x>${ico("languages")} Voir les traducteurs</a></div></div>`)
        .d.querySelector("a").addEventListener("click", () => { location.hash = "#/admin/outils/traducteurs"; });
    }
    const docs = c.messages.filter(m => m.attachment && !m.doc_state);
    const f = fenetre(`<form class="stack" novalidate><h3>Faire traduire</h3>
      <fieldset class="trad-choix"><legend>Documents à traduire</legend>${docs.map(m => `<label class="check"><input type="checkbox" name="d" value="${esc(m.id)}" ${m.id === msgId ? "checked" : ""}> <span>${esc(m.attachment.name || "Document")}</span></label>`).join("")}</fieldset>
      <div class="field"><label for="trP">Traducteur</label><select id="trP">${ps.length > 1 ? `<option value="">Choisir…</option>` : ""}${ps.map(p => `<option value="${esc(p.id)}">${esc(p.langue)} · ${esc(p.nom)}${p.test ? " (essai)" : ""}</option>`).join("")}</select></div>
      <div class="field"><label for="trN">Précisions pour le traducteur <span class="muted">(facultatif)</span></label><textarea id="trN" rows="2" maxlength="1000" placeholder="Ex. : acte de naissance pour la préfecture, original papier demandé"></textarea></div>
      <p class="small muted" style="margin:0">Le client doit d'abord accepter que son document soit montré. Le traducteur ne voit que les documents cochés, et donne ensuite son prix.</p>${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico("send")} Demander l'accord du client</button></div></form>`);
    f.$("form").onsubmit = async (e) => {
      e.preventDefault(); f.dire("");
      const ids = [...f.d.querySelectorAll("[name=d]:checked")].map(x => x.value), p = f.$("#trP").value, b = f.$("button.btn-primary");
      if (!ids.length) return f.dire("Cochez au moins un document.");
      if (!p) return f.dire("Choisissez le traducteur.");
      b.disabled = true;
      try { await rpc("traduction_demander", { p_chat: c.id, p_partenaire: p, p_messages: ids, p_precisions: f.$("#trN").value }); }
      catch (x) { b.disabled = false; return f.dire(x.message); }
      f.fermer(); toast("Demande d'accord envoyée au client"); await reload(true);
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
  // Haut de la page des traducteurs : partenaires hors annuaire, et ce que l'agence doit (gérants)
  async function entete(box, ps, refaire, fiche) {
    const g = Store.isGerant(), hors = ps.filter(p => !p.contact_id);
    const [{ data: lus }, { data: sommes }] = g ? await Promise.all([sb.from("traductions").select("id, chat_id, langue, statut, faite_at, partenaires(nom)").in("statut", ["faite", "terminée"]).is("paye_at", null).order("faite_at"), sb.rpc("traductions_dues")]) : [{ data: [] }, { data: [] }];
    const du = Object.fromEntries((sommes || []).map(x => [x.id, x.prix_cents])), dus = (lus || []).filter(t => du[t.id]).map(t => ({ ...t, prix_cents: du[t.id] }));
    box.innerHTML = `${dus?.length ? `<section class="card trad-dus"><h3>${ico("wallet")} Traducteurs à payer</h3><p class="small muted">Payez par virement, à la réception de la facture, puis notez-le ici.</p><ul class="dv-liste">${dus.map(t => `<li><span>${esc(t.partenaires?.nom || "Traducteur")}<br><span class="small muted">n° ${esc(t.id.slice(0, 6).toUpperCase())} · rendue le ${esc(jour(t.faite_at))}</span></span><span class="dv-ta-acts"><strong>${euros(t.prix_cents)}</strong><button type="button" class="btn btn-ghost btn-sm" data-du="${esc(t.id)}">${ico("check")} Noter payé</button></span></li>`).join("")}</ul></section>` : ""}
      ${hors.length ? `<section class="dem-group"><h3>Partenaires hors annuaire</h3><ul class="ct-liste">${hors.map(p => `<li class="card ct-carte"><button type="button" class="linklike ct-nom" data-trfiche="${esc(p.id)}">${esc(p.nom)}</button><span class="small muted">Français – ${esc(p.langue.toLowerCase())}</span><span class="small trad-mail">${esc(p.email)}</span>${resume(p)}<button type="button" class="btn btn-ghost btn-sm" data-trfiche="${esc(p.id)}">${ico("id-card")} Voir la fiche</button></li>`).join("")}</ul></section>` : ""}
      <div class="btn-row">${Partenaire.comparables(ps).length ? `<button type="button" class="btn btn-ghost btn-sm" data-comparer>${ico("scale")} Comparer les tarifs</button>` : ""}${g ? `<button type="button" class="btn btn-ghost btn-sm" data-ajout>${ico("plus")} Ajouter un traducteur hors annuaire</button>` : ""}<a class="btn btn-ghost btn-sm" href="traducteurs.html">${ico("circle-help")} Comment ça marche ?</a></div>`;
    icones();
    box.querySelector("[data-ajout]")?.addEventListener("click", () => proposer(null, refaire));
    box.querySelectorAll("[data-du]").forEach(b => b.onclick = agir(b, async () => {
      if (!confirm("Noter ce traducteur comme payé ?")) return;
      await rpc("traduction_payer", { p_id: b.dataset.du, p_paye: true }); toast("Noté comme payé"); await refaire();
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

  return { charger, carte, bloc, brancher, partenaires, etat, brancherFiches, resume, entete, reglage, outils: { euros, rpc, agir, fenetre, ERR } };
})();
