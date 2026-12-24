/* =========================================================
   Demande de traduction faite par le client.
   - Depuis l'accueil ou une nouvelle demande : #/chat?sujet=traduction
   - Pendant la discussion : l'équipe touche « Demande de traduction », le client reçoit
     une carte et remplit #/traduction/<id>.
   Le client est prévenu à l'écran que son document sera montré à un traducteur assermenté :
   on ne lui redemande pas son accord ensuite. Tout passe par le conseiller.
   Base : supabase/traduction-souhaits.sql
   ========================================================= */
const Souhait = (() => {
  const LANGUES = ["Arabe", "Espagnol"], MAX = 5, LOURD = 10 * 1024 * 1024;
  const TYPES = () => TARIFS_TRAD.filter(t => t.id !== "courrier");
  const nomType = (id) => TYPES().find(t => t.id === id)?.label || "Document";
  const unite = (id) => TYPES().find(t => t.id === id)?.unite || "le document";
  const icones = () => window.lucide && lucide.createIcons();
  const rpc = async (nom, args) => { const { data, error } = await sb.rpc(nom, args); if (error) throw new Error(error.code === "P0001" ? error.message : "Envoi impossible : vérifiez votre connexion, puis réessayez"); return data; };

  // Demande remplie : il n'y a plus rien à y faire, elle se range en une ligne
  const resume = (s, staff) => s.statut === "à remplir" ? null : { t: staff ? "Demande de traduction reçue" : "Demande de traduction envoyée", d: s.langue || "" };
  /* ---------- Carte dans la conversation ---------- */
  function carte(s, staff, c) {
    const fait = s.statut !== "à remplir", ouvert = c.status !== "fermé";
    const etat = fait ? `<span class="pay-state ok">${ico("circle-check")} ${staff ? "Demande reçue" : "Demande envoyée à votre conseiller"}</span>`
      : staff ? `<span class="pay-state warn">${ico("clock")} En attente : le client doit ajouter son document</span>`
      : `<p class="trad-p">Ajoutez votre document : une photo ou un PDF.</p>`;
    return `<div class="pay-card">
      <span class="pay-kind small">${ico("languages")} Demande de traduction</span>
      ${s.langue ? `<p class="trad-p"><span>Langue :</span> <strong>${esc(s.langue)}</strong></p>` : ""}
      ${s.type ? `<p class="trad-p"><span>Document :</span> <strong>${esc(nomType(s.type))}</strong></p>` : ""}
      ${s.prix_cents ? `<p class="trad-p"><span>À partir de</span> <strong>${Traduction.outils.euros(s.prix_cents)}</strong> <span>${esc(unite(s.type))}</span></p>${fait ? "" : `<p class="small muted" style="margin:0">Le prix exact est écrit sur votre devis, avant de payer.</p>`}` : ""}
      ${s.precisions ? `<p class="trad-p" translate="no" dir="auto">${esc(s.precisions)}</p>` : ""}
      ${etat}${!fait && !staff && ouvert ? `<div class="pay-acts"><a class="btn btn-primary" href="#/traduction/${esc(s.id)}">${ico("file-plus")} Ajouter mon document</a></div>` : ""}</div>`;
  }

  /* ---------- Formulaire du client ----------
     s : demande déjà créée (par le conseiller, ou un premier envoi interrompu), sinon null */
  function formulaire(box, s) {
    let cree = s ? { id: s.id, chat: s.chat_id } : null, envoi = false;
    const fichiers = []; // { blob, name, thumb, original, att } — att : déjà déposé, on ne le renvoie pas
    box.innerHTML = `<form class="stack sou-form" novalidate>
      <h2 class="guide-q">Faire traduire un document</h2>
      <p class="muted" style="margin:0">Un traducteur assermenté fait la traduction. Vous recevez d'abord un devis : vous ne payez rien maintenant.</p>
      <fieldset class="sou-langues"><legend>Traduction entre le français et :</legend>
        ${LANGUES.map(l => `<label><input type="radio" name="lg" value="${l}" ${s?.langue === l ? "checked" : ""}> <span>${l}</span></label>`).join("")}</fieldset>
      <div class="field"><label for="soT">Quel document ?</label><select id="soT"><option value="">Choisir…</option>${TYPES().map(t => `<option value="${t.id}" ${s?.type === t.id ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select></div>
      <div class="field"><span class="sou-titre" id="soF">Votre document</span>
        <ul class="sou-liste" data-liste aria-labelledby="soF"></ul>
        <div class="btn-row"><button type="button" class="btn btn-ghost" data-photo>${ico("camera")} Prendre en photo</button><button type="button" class="btn btn-ghost" data-fichier>${ico("paperclip")} Choisir un fichier</button></div>
        <input type="file" accept="image/*" capture="environment" data-i-photo hidden><input type="file" accept="${Chat.files.ACCEPT_FICHIER}" data-i-fichier hidden></div>
      <div class="field"><label for="soN">Un message pour votre conseiller <span class="muted">(facultatif)</span></label>
        <textarea id="soN" rows="3" maxlength="1000" placeholder="Ex. : c'est pour la préfecture, j'en ai besoin pour un rendez-vous"></textarea></div>
      <p class="small muted sou-note">${ico("shield-check")} <span>En envoyant, vous acceptez que votre document soit montré à un traducteur assermenté. Il ne verra rien d'autre de votre dossier.</span></p>
      <p class="dv-msg err" role="alert" data-err hidden></p>
      <button class="btn btn-primary" data-envoi>${ico("send")} <span>Envoyer ma demande</span></button></form>`;
    icones();
    const $ = (q) => box.querySelector(q), dire = (t) => { const e = $("[data-err]"); if (!e) return; e.textContent = t; e.hidden = !t; if (t) e.scrollIntoView({ block: "nearest" }); };
    const liste = () => {
      $("[data-liste]").innerHTML = fichiers.map((f, i) => `<li>${ico("file-text")}<span translate="no">${esc(f.name)}</span><button type="button" class="btn btn-ghost btn-sm" data-ote="${i}" aria-label="Retirer ce document" title="Retirer ce document">${ico("x")}</button></li>`).join("");
      $("[data-liste]").querySelectorAll("[data-ote]").forEach(b => b.onclick = () => { if (!envoi) { fichiers.splice(+b.dataset.ote, 1); liste(); } });
      $("[data-photo]").disabled = $("[data-fichier]").disabled = fichiers.length >= MAX; icones();
    };
    const ajouter = async (file, photo) => {
      if (!file || envoi) return; dire("");
      try {
        let f;
        if (photo && file.type.startsWith("image/")) {
          const r = await Scan.open(file); if (!r) return; // annulé
          f = { blob: r.pdf, thumb: r.thumb, original: await Scan.photoEntiere(file).catch(() => null), name: "Document scanné" + (fichiers.length ? " " + (fichiers.length + 1) : "") + ".pdf" };
        } else {
          if (file.size > LOURD) return dire("Fichier trop lourd (10 Mo maximum)");
          const blob = await Chat.files.prepFile(file); if (!blob) return dire("Ce type de fichier n'est pas accepté. Envoyez un PDF, une photo ou un document Word.");
          f = { blob, name: file.name || "Document" };
        }
        if (f.blob.size > LOURD) return dire("Fichier trop lourd (10 Mo maximum)");
        if (box.isConnected && !envoi && fichiers.length < MAX) { fichiers.push(f); liste(); }
      } catch (e) { dire(e.message); }
    };
    const relier = (btn, champ, photo) => { const i = $(champ); $(btn).onclick = () => i.click(); i.onchange = () => { const f = i.files[0]; i.value = ""; ajouter(f, photo); }; };
    relier("[data-photo]", "[data-i-photo]", true); relier("[data-fichier]", "[data-i-fichier]", false);
    $("form").onsubmit = async (e) => {
      e.preventDefault(); if (envoi) return; dire("");
      const langue = $("[name=lg]:checked")?.value, type = $("#soT").value, note = $("#soN").value.trim();
      if (!langue) return dire("Choisissez la langue.");
      if (!type) return dire("Choisissez le type de document.");
      if (!fichiers.length) return dire("Ajoutez votre document.");
      const b = $("[data-envoi]"), t = b.querySelector("span"); envoi = true; b.disabled = true; t.textContent = "Envoi en cours…";
      const nouveau = !s;
      try {
        // Un envoi interrompu reprend où il en était : ni deuxième demande, ni document en double
        if (!cree) { const r = await rpc("souhait_client", { p_langue: langue, p_type: type, p_precisions: note, p_choix: Choix.lire()?.code || null }); cree = { id: r.id, chat: r.chat }; }
        for (const f of fichiers) f.att ||= await Chat.deposer(cree.chat, f.blob, f.name, f.thumb, f.original);
        await rpc("souhait_envoyer", { p_id: cree.id, p_langue: langue, p_type: type, p_precisions: nouveau ? "" : note, p_fichiers: fichiers.map(f => f.att) });
        toast("Demande envoyée"); location.hash = "#/chat/" + cree.chat;
      } catch (err) { envoi = false; if (b.isConnected) { b.disabled = false; t.textContent = "Réessayer"; dire(err.message); } }
    };
  }

  /* ---------- Page du client : #/traduction/<id> ---------- */
  async function page(el, id) {
    const shell = (h) => { el.innerHTML = pageHead({ title: "Demande de traduction", sub: "Votre conseiller reçoit votre document et s'occupe du reste." }) + `<div class="page-body">${h}</div>`; icones(); }, ici = location.hash;
    if (!/^[0-9a-f-]{36}$/i.test(id || "")) { location.replace("#/chat?sujet=traduction"); return; }
    if (!Store.me()) return shell(`<div class="card chat-gate"><span class="tile-ico">${ico("languages")}</span><h2>Votre demande de traduction</h2><p>Connectez-vous pour ajouter votre document.</p>
      <div class="btn-row"><a class="btn btn-primary" href="#/compte?next=traduction/${esc(id)}">${ico("log-in")} Me connecter</a></div></div>`);
    shell(`<p class="muted">Chargement…</p>`);
    const { data: s, error } = await sb.from("traduction_souhaits").select("*").eq("id", id).maybeSingle();
    if (location.hash !== ici) return;
    if (error) { shell(`<div class="card chat-gate"><p>La page n'a pas pu être chargée : vérifiez votre réseau.</p><button type="button" class="btn btn-primary">Réessayer</button></div>`); el.querySelector("button").onclick = () => page(el, id); return; }
    if (!s || s.client !== Store.s.user) return shell(`<div class="card chat-gate"><p>Cette demande n'existe plus.</p><a class="btn btn-ghost" href="#/chat">${ico("arrow-left")} Mes conversations</a></div>`);
    if (s.statut !== "à remplir") { location.replace("#/chat/" + s.chat_id); return; }
    shell(`<div class="card chat-new"><a class="small sou-retour" href="#/chat/${esc(s.chat_id)}">${ico("arrow-left")} Revenir à la conversation</a><div data-f></div></div>`);
    formulaire(el.querySelector("[data-f]"), s);
  }

  /* ---------- Équipe : la demande au-dessus de la zone d'écriture ---------- */
  const enCours = (c) => (c.souhaits || []).find(s => s.statut === "envoyée") || (c.souhaits || []).find(s => s.statut === "à remplir");
  function bloc(c) {
    if (c.readOnly) return "";
    const s = enCours(c), recu = s?.statut === "envoyée";
    return `<div class="sou-bloc">${s ? `<p>${ico(recu ? "file-check" : "hourglass")} <span>${recu ? `Le client demande une traduction : <strong>${esc(s.langue.toLowerCase())}, ${esc(nomType(s.type).toLowerCase())}</strong>.` : "Traduction : le client doit encore ajouter son document."}</span></p>` : ""}
      <button type="button" class="btn ${recu ? "btn-primary" : "btn-ghost"} btn-sm" data-souhait>${ico("languages")} ${recu ? "Choisir le traducteur" : "Demande de traduction"}</button></div>`;
  }
  async function proposer(c, reload) {
    if (enCours(c)?.statut === "à remplir") return toast("Le client a déjà reçu cette demande : il doit ajouter son document");
    // Tarif habituel : le moins cher des traducteurs de la langue, commission comprise. La base le recalcule à l'envoi.
    const ps = (await Traduction.partenaires().catch(() => [])).filter(p => p.statut === "partenaire" && !!p.test === !!Store.s.users.find(u => u.id === c.client)?.test);
    const { fenetre, euros, ERR } = Traduction.outils;
    const f = fenetre(`<form class="stack" novalidate><h3>Demande de traduction</h3>
      <p class="small muted" style="margin:0">Le client reçoit cette demande dans la conversation et ajoute son document. Vous choisissez ensuite le traducteur.</p>
      <div class="field"><label for="spL">Langue, avec le français</label><select id="spL"><option value="">Choisir…</option>${LANGUES.map(l => `<option>${l}</option>`).join("")}</select></div>
      <div class="field"><label for="spT">Type de document</label><select id="spT"><option value="">Choisir…</option>${TYPES().map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join("")}</select></div>
      <div data-tarif></div>
      <p class="small muted" style="margin:0">Ce que le client va voir :</p><div class="apercu-box" inert data-vue></div>${ERR}
      <div class="btn-row"><button type="button" class="btn btn-ghost" data-x>Annuler</button><button class="btn btn-primary">${ico("send")} Envoyer au client</button></div></form>`);
    let prix = 0;
    const vue = () => {
      const langue = f.$("#spL").value, type = f.$("#spT").value, montrer = f.$("#spP")?.checked !== false;
      f.$("[data-vue]").innerHTML = carte({ id: "apercu", statut: "à remplir", langue, type, prix_cents: montrer ? prix : 0 }, false, c); icones();
    };
    const choisir = () => {
      const langue = f.$("#spL").value, type = f.$("#spT").value;
      prix = Math.min(...ps.filter(p => p.langue === langue).map(p => p.tarifs[type]).filter(Boolean)); if (!Number.isFinite(prix)) prix = 0;
      f.$("[data-tarif]").innerHTML = !langue || !type ? "" : prix ? `<label class="check"><input type="checkbox" id="spP" checked> <span>Montrer le tarif au client : à partir de <strong>${euros(prix)}</strong> ${esc(unite(type))}</span></label>`
        : `<p class="small" style="margin:0">Pas encore de tarif connu pour ce document. Le client verra le prix sur son devis.</p>`;
      const k = f.$("#spP"); if (k) k.onchange = vue; vue();
    };
    f.$("#spL").onchange = f.$("#spT").onchange = choisir; choisir();
    f.$("form").onsubmit = async (e) => {
      e.preventDefault(); f.dire("");
      const langue = f.$("#spL").value, type = f.$("#spT").value, b = f.$("button.btn-primary");
      if (!langue) return f.dire("Choisissez la langue."); if (!type) return f.dire("Choisissez le type de document.");
      b.disabled = true;
      try { await rpc("souhait_proposer", { p_chat: c.id, p_langue: langue, p_type: type, p_prix: !!f.$("#spP")?.checked }); }
      catch (x) { b.disabled = false; return f.dire(x.message); }
      f.fermer(); toast("Demande envoyée au client"); await reload(true);
    };
  }
  function brancher(root, c, reload) {
    root.querySelectorAll("[data-souhait]").forEach(b => b.onclick = () => {
      const s = enCours(c), docs = c.messages.some(m => m.attachment && !m.doc_state && !m.from_staff);
      if (s?.statut === "envoyée" || docs) return Traduction.demander(c, null, reload, s?.statut === "envoyée" ? s : null);
      proposer(c, reload);
    });
  }
  return { resume, carte, formulaire, page, bloc, brancher, proposer, enCours };
})();
