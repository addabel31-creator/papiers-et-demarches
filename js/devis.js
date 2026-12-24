/* =========================================================
   Devis fait par le conseiller, dans la conversation.
   - Le conseiller coche des prestations dans les tarifs fixés par les gérants
     (démarches + « Autres prestations »), jamais un prix libre.
   - Prestation absente : « Demander un tarif » au gérant, qui l'ajoute à la
     liste ou donne un accord pour ce client seulement.
   - Le client accepte le devis, puis paie le tout (carte « Payer » existante).
   Le total est recalculé par la base (devis_envoyer), jamais repris d'ici.
   ========================================================= */
const Devis = (() => {
  const euros = (c) => ((c || 0) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  const jour = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const sansAccent = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const catLabel = (id) => (typeof CATEGORIES !== "undefined" && CATEGORIES.find(k => k.id === id)?.label) || "Autres";
  const prenom = (uid, defaut = "un gérant") => { const u = Store.s.users.find(x => x.id === uid); return uid === Store.me()?.id ? "vous" : (u?.first || defaut); };
  // Catégorie de la demande, d'après son sujet (« CAF › RSA… »)
  const catDuChat = (c) => typeof CATEGORIES !== "undefined" ? (CATEGORIES.find(k => String(c.topic || "").startsWith(k.label))?.id || "") : "";

  const icones = () => window.lucide && lucide.createIcons();
  async function autres() {
    const { data } = await sb.from("tarifs_autres").select("*").order("cat").order("libelle");
    return data || [];
  }

  /* Stripe encore en mode test (ou sans clé) : l'équipe est prévenue, aucun vrai argent n'arrive */
  let stripeP = null;
  const etatStripe = () => stripeP || (stripeP = fetch(SUPABASE_URL + "/functions/v1/paiement").then(r => r.json()).then(j => j.stripe || "").catch(() => { stripeP = null; return ""; }));
  async function avertirTest(el) {
    if (!el) return;
    const e = await etatStripe();
    if (!el.isConnected || !["test", "manquante"].includes(e)) return;
    el.innerHTML = `<div class="notice dv-test">${ico("flask-conical")}<p><strong>${e === "test" ? "Paiement en mode test." : "Paiement pas encore branché."}</strong> Aucun vrai argent n'est encaissé : n'envoyez rien à un vrai client pour l'instant.</p></div>`;
    icones();
  }

  // Devis accepté, refusé ou retiré : rangé en une ligne
  function resume(m, c) {
    const v = c.devis?.[m.devis_id]; if (!v) return null;
    const d = euros(v.total_cents);
    return v.statut === "accepté" ? { t: "Devis accepté", d } : v.refuse_at ? { t: "Devis refusé", d, non: true } : v.statut === "annulé" ? { t: "Devis retiré", d, non: true } : null;
  }
  /* ---------- Carte « Devis » dans le fil (client et équipe) ---------- */
  function carte(m, staffView, c) {
    const v = c.devis?.[m.devis_id];
    if (!v) return `<div class="msg-bubble" translate="no">${esc(m.body)}</div>`;
    const staff = staffView && !c.readOnly;
    const lignes = (v.lignes || []).map(l => `<li><span>${esc(l.libelle)}${staffView && l.source === "accord" ? ` <span class="small muted">(accord de ${esc(l.accord_par || "")})</span>` : ""}${l.delai ? `<span class="small muted dv-delai"><span>Délai après votre paiement, indiqué par le traducteur :</span> <span>${esc(l.delai)}</span></span>` : ""}</span><strong>${euros(l.prix_cents)}</strong></li>`).join("");
    let etat = "", acts = "";
    if (v.statut === "accepté") etat = `<span class="pay-state ok">${ico("circle-check")} Accepté le ${esc(jour(v.accepte_at))}</span>`;
    else if (v.refuse_at) etat = `<span class="pay-state muted">${ico("circle-x")} ${staffView ? "Refusé par le client le " + esc(jour(v.refuse_at)) : "Vous avez refusé ce devis"}</span>`;
    else if (v.statut === "annulé") etat = `<span class="pay-state muted">${ico("circle-x")} Devis retiré</span>`;
    else {
      etat = `<span class="pay-state warn">${ico("clock")} ${staffView ? "En attente de l'accord du client" : "En attente de votre accord"}</span>`;
      if (staff) acts = `<button type="button" class="btn btn-ghost btn-sm danger" data-devis-annuler="${esc(v.id)}">${ico("x")} Retirer le devis</button>`;
      else if (!staffView) acts = `<label class="pay-accept"><input type="checkbox" data-devis-ok="${esc(v.id)}"> <span>J'accepte ce devis. Je demande que mon conseiller commence le travail dès mon paiement, et j'accepte qu'<strong>une fois le travail commencé, je ne puisse plus me rétracter ni être remboursé</strong>.</span></label>
        <button type="button" class="btn btn-primary" data-devis-accepter="${esc(v.id)}" disabled>${ico("check")} Accepter le devis</button>
        <button type="button" class="btn btn-ghost btn-sm" data-devis-refuser="${esc(v.id)}">Refuser le devis</button>`;
    }
    return `<div class="pay-card devis-card ${v.statut === "accepté" ? "paid" : ""}">
      <span class="pay-kind small">${ico("file-text")} Devis</span>
      <ul class="devis-lignes">${lignes}</ul>
      <div class="devis-total"><span>Total</span><strong class="pay-amount">${euros(v.total_cents)}</strong></div>
      ${etat}${acts ? `<div class="pay-acts">${acts}</div>` : ""}</div>`;
  }

  /* ---------- Bloc « Demandes de tarif » au-dessus de la zone d'écriture (équipe) ---------- */
  function bloc(c) {
    const ds = (c.demandesTarif || []).filter(d => d.statut === "en attente" || Date.now() - new Date(d.repondu_at || d.created_at) < 7 * 864e5);
    if (!ds.length) return "";
    const g = Store.isGerant() && !c.readOnly;
    const cats = typeof CATEGORIES !== "undefined" ? CATEGORIES : [];
    return `<div class="dt-bloc">${ds.map(d => {
      const tete = `<strong>${ico("tag")} Demande de tarif</strong> <span class="small muted">de ${esc(prenom(d.demandeur, "un conseiller"))}, le ${esc(jour(d.created_at))}</span><p class="dt-desc">${esc(d.description)}</p>`;
      if (d.statut === "accordé") return `<div class="dt-item ok">${tete}<span class="small">${ico("circle-check")} Accordé par ${esc(prenom(d.repondu_par))} : <strong>${esc(d.libelle)}</strong> à ${euros(d.prix_cents)} ${d.portee === "liste" ? "(ajouté à la liste des tarifs)" : "(pour ce client seulement)"}${d.reponse ? " — " + esc(d.reponse) : ""}</span></div>`;
      if (d.statut === "refusé") return `<div class="dt-item">${tete}<span class="small">${ico("circle-x")} Refusé par ${esc(prenom(d.repondu_par))}${d.reponse ? " : " + esc(d.reponse) : ""}</span></div>`;
      if (!g) return `<div class="dt-item">${tete}<span class="small">${ico("hourglass")} En attente de la réponse du gérant</span></div>`;
      return `<form class="dt-item dt-rep" data-dt="${esc(d.id)}">${tete}
        <div class="grid-2"><div class="field"><label for="dtL${esc(d.id)}">Nom de la prestation</label><input id="dtL${esc(d.id)}" data-dt-lib maxlength="120" value="${esc(d.description.slice(0, 120))}"></div>
        <div class="field"><label for="dtP${esc(d.id)}">Prix (€)</label><input id="dtP${esc(d.id)}" data-dt-prix inputmode="decimal" placeholder="Ex. : 35"></div></div>
        <fieldset class="dt-portee"><legend class="small">Ce prix vaut pour…</legend>
          <label class="check small"><input type="radio" name="po${esc(d.id)}" value="liste" checked> <span>Tous les clients : l'ajouter à la liste des tarifs</span></label>
          <label class="check small"><input type="radio" name="po${esc(d.id)}" value="client"> <span>Ce client seulement</span></label></fieldset>
        <div class="field" data-dt-catbox><label for="dtC${esc(d.id)}">Rubrique dans la liste</label><select id="dtC${esc(d.id)}" data-dt-cat>${cats.map(k => `<option value="${esc(k.id)}" ${k.id === catDuChat(c) ? "selected" : ""}>${esc(k.label)}</option>`).join("")}<option value="autre">Autres</option></select></div>
        <div class="field"><label for="dtR${esc(d.id)}">Mot pour le conseiller <span class="muted" style="font-weight:400">(facultatif)</span></label><input id="dtR${esc(d.id)}" data-dt-rep maxlength="500"></div>
        <div class="btn-row"><button class="btn btn-primary btn-sm" data-dt-oui>${ico("check")} Accorder ce tarif</button><button type="button" class="btn btn-ghost btn-sm danger" data-dt-non>${ico("x")} Refuser</button></div></form>`;
    }).join("")}</div>`;
  }

  /* ---------- Branchement des boutons (fil + bloc) ---------- */
  function brancher(root, c, reload) {
    root.querySelectorAll("[data-devis-ok]").forEach(cb => cb.onchange = () => {
      const b = root.querySelector(`[data-devis-accepter="${cb.dataset.devisOk}"]`); if (b) b.disabled = !cb.checked;
    });
    root.querySelectorAll("[data-devis-accepter]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      const cb = root.querySelector(`[data-devis-ok="${b.dataset.devisAccepter}"]`);
      if (!cb?.checked) { b.disabled = false; return toast("Cochez la case pour accepter le devis"); }
      const { error } = await sb.rpc("devis_accepter", { p_id: b.dataset.devisAccepter, p_debut_immediat: cb.checked });
      if (error) { toast(error.message.includes("fermée") ? "Cette conversation est fermée" : "Acceptation impossible, réessayez"); b.disabled = false; return; }
      toast("Devis accepté : vous pouvez maintenant le payer");
      await reload(true);
    });
    root.querySelectorAll("[data-devis-refuser]").forEach(b => b.onclick = async () => {
      if (!confirm("Refuser ce devis ? Vous ne payez rien.")) return;
      b.disabled = true;
      const { error } = await sb.rpc("devis_refuser", { p_id: b.dataset.devisRefuser });
      if (error) { toast(error.code === "P0001" ? error.message : "Refus impossible, réessayez"); b.disabled = false; return; }
      toast("Devis refusé : votre conseiller est prévenu"); await reload(true);
    });
    root.querySelectorAll("[data-devis-annuler]").forEach(b => b.onclick = async () => {
      if (!confirm("Retirer ce devis ? Le client ne pourra plus l'accepter.")) return;
      const { error } = await sb.rpc("devis_annuler", { p_id: b.dataset.devisAnnuler });
      if (error) return toast("Retrait impossible");
      toast("Devis retiré"); await reload(true);
    });
    root.querySelectorAll("form[data-dt]").forEach(f => {
      const box = f.querySelector("[data-dt-catbox]");
      f.querySelectorAll("input[type=radio]").forEach(r => r.onchange = () => { box.hidden = f.querySelector("input[type=radio]:checked").value !== "liste"; });
      const repondre = async (accord) => {
        const raw = f.querySelector("[data-dt-prix]").value.replace(/\s|€/g, "").replace(",", ".");
        const cents = Math.round(parseFloat(raw) * 100);
        if (accord && (!/^\d+(\.\d{1,2})?$/.test(raw) || !(cents >= 100 && cents <= 1000000))) return toast("Indiquez un prix entre 1 € et 10 000 €");
        const lib = f.querySelector("[data-dt-lib]").value.trim();
        if (accord && lib.length < 2) return toast("Indiquez le nom de la prestation");
        const { error } = await sb.rpc("tarif_repondre", { p_id: f.dataset.dt, p_accord: accord, p_libelle: lib, p_prix_cents: accord ? cents : null,
          p_portee: f.querySelector("input[type=radio]:checked").value, p_cat: f.querySelector("[data-dt-cat]").value, p_reponse: f.querySelector("[data-dt-rep]").value.trim() });
        if (error) return toast(error.message.includes("déjà") ? "Cette demande a déjà été traitée" : "Réponse impossible : " + error.message);
        toast(accord ? "Tarif accordé : le conseiller est prévenu" : "Demande refusée : le conseiller est prévenu");
        await reload(true);
      };
      f.onsubmit = (e) => { e.preventDefault(); repondre(true); };
      f.querySelector("[data-dt-non]").onclick = () => { if (confirm("Refuser cette demande de tarif ?")) repondre(false); };
    });
  }

  /* ---------- Panneau du conseiller : faire un devis ---------- */
  let ov = null;
  const fermer = () => { if (!ov) return; ov.remove(); ov = null; document.body.classList.remove("no-scroll"); };

  async function ouvrir(c, reload, dem, traduction) {
    fermer();
    const moi = ov = document.createElement("div");
    ov.className = "fiche-ov";
    ov.innerHTML = `<div class="fiche-fond" data-x></div>
      <aside class="fiche-pan" role="dialog" aria-modal="true" aria-labelledby="dvT">
        <header class="fiche-pan-head"><span class="avatar lg" aria-hidden="true">${ico("file-text")}</span>
          <div><h2 id="dvT">Faire un devis</h2><span class="small muted">${esc(c.topic || "")}</span></div>
          <button type="button" class="btn btn-ghost btn-sm" data-x aria-label="Fermer">${ico("x")}</button></header>
        <div class="fiche-pan-body"><p class="muted">Chargement des tarifs…</p></div>
        <footer class="dv-pied"><span>Total <strong data-dv-total>0,00 €</strong></span><button type="button" class="btn btn-primary" data-dv-envoyer disabled>${ico("send")} Voir et envoyer</button></footer></aside>`;
    document.body.appendChild(ov); document.body.classList.add("no-scroll");
    ov.querySelectorAll("[data-x]").forEach(b => b.onclick = fermer); icones();
    ov.addEventListener("keydown", (e) => { if (e.key === "Escape") fermer(); });

    const liste = await autres();
    if (ov !== moi) return;
    const cat = catDuChat(c);
    const accords = (c.demandesTarif || []).filter(d => d.statut === "accordé" && d.portee === "client");
    // Toutes les lignes possibles : démarches (prix des gérants), autres prestations, accords pour ce client
    // Traduction : prix du traducteur + commission, déjà calculé par la base
    const devisVif = (t) => ["envoyé", "accepté"].includes(c.devis?.[t.devis_id]?.statut);
    const trads = (c.traductions || []).filter(t => t.statut === "chiffrée" && !devisVif(t));
    const items = [
      ...trads.map(t => ({ t: "trad", id: t.id, libelle: `Traduction assermentée (${t.langue.toLowerCase()})`, cents: t.client_cents, cat: "__accord", note: `prix pour le client, délai : ${t.delai}` })),
      ...accords.map(d => ({ t: "accord", id: d.id, libelle: d.libelle, cents: d.prix_cents, cat: "__accord", note: `accord de ${prenom(d.repondu_par)}` })),
      ...DEMARCHES.map(d => ({ t: "dem", id: d.id, libelle: d.title, cents: Math.round((Store.demPrice(d, "complet") || 0) * 100), cat: d.cat })).filter(x => x.cents >= 100),
      ...liste.filter(a => a.actif).map(a => ({ t: "autre", id: a.id, libelle: a.libelle, cents: a.prix_cents, cat: a.cat })),
    ];
    const cle = (x) => x.t + ":" + x.id;
    const coches = new Set(dem && items.some(x => x.t === "dem" && x.id === dem.id) ? ["dem:" + dem.id] : []);
    if (traduction && trads.some(t => t.id === traduction)) coches.add("trad:" + traduction);
    const body = moi.querySelector(".fiche-pan-body");
    const enAttente = Object.values(c.devis || {}).filter(v => v.statut === "envoyé");
    body.innerHTML = `<div data-stripe-test></div>
      ${enAttente.map(v => `<p class="deja">${ico("hourglass")} <span><strong>Un devis de ${euros(v.total_cents)} est déjà envoyé</strong><br>Il attend l'accord du client. Pour le remplacer, retirez-le d'abord dans la conversation.</span></p>`).join("")}
      <div class="field"><label for="dvQ">Chercher une prestation</label><input id="dvQ" type="search" placeholder="Ex. : RSA, carte grise, courrier…" autocomplete="off"></div>
      <div data-dv-liste></div>
      <section class="fiche-sec dv-manque"><h3>${ico("circle-help")} Une prestation manque ?</h3>
        <p class="small muted" style="margin:0 0 8px">Décrivez-la : le gérant reçoit une alerte et vous donne un prix (pour tous les clients, ou pour celui-ci seulement).</p>
        <div data-dv-attente></div>
        <label for="dvD" class="small"><strong>1. Écrivez la prestation à chiffrer</strong></label><textarea id="dvD" aria-describedby="dvM" rows="2" maxlength="500" placeholder="Ex. : traduction d'un acte de naissance pour la préfecture"></textarea>
        <button type="button" class="btn btn-ghost btn-sm" data-dv-demander style="margin-top:8px">${ico("send")} 2. Demander un tarif au gérant</button>
        <p id="dvM" class="dv-msg" role="alert" hidden></p></section>`;
    avertirTest(body.querySelector("[data-stripe-test]"));
    const zone = body.querySelector("[data-dv-liste]");
    const ligne = (x) => `<li><label class="check dv-ligne"><input type="checkbox" data-k="${esc(cle(x))}" ${coches.has(cle(x)) ? "checked" : ""}> <span>${esc(x.libelle)}${x.note ? ` <span class="small muted">(${esc(x.note)})</span>` : ""}</span><strong>${euros(x.cents)}</strong></label></li>`;
    const groupe = (titre, xs) => xs.length ? `<h3 class="dv-groupe">${titre}</h3><ul class="dv-liste">${xs.map(ligne).join("")}</ul>` : "";
    const dessiner = () => {
      const q = sansAccent(body.querySelector("#dvQ").value.trim());
      if (q) {
        const xs = items.filter(x => sansAccent(x.libelle + " " + catLabel(x.cat)).includes(q));
        zone.innerHTML = xs.length ? groupe(`${ico("search")} Résultats`, xs) : `<p class="small muted">Rien trouvé. Si la prestation n'existe pas, demandez un tarif au gérant ci-dessous.</p>`;
      } else {
        zone.innerHTML = groupe(`${ico("badge-check")} Accordé pour ce client`, items.filter(x => x.cat === "__accord"))
          + groupe(`${ico("star")} Pour cette demande${cat ? " : " + esc(catLabel(cat)) : ""}`, items.filter(x => cat && x.cat === cat))
          + `<details class="dv-autres"><summary>Voir tous les autres tarifs</summary>${groupe("", items.filter(x => x.cat !== "__accord" && x.cat !== cat))}</details>`;
      }
      icones();
      zone.querySelectorAll("[data-k]").forEach(cb => cb.onchange = () => { cb.checked ? coches.add(cb.dataset.k) : coches.delete(cb.dataset.k); total(); });
    };
    const choisis = () => items.filter(x => coches.has(cle(x)));
    const total = () => {
      const t = choisis().reduce((a, x) => a + x.cents, 0);
      moi.querySelector("[data-dv-total]").textContent = euros(t) + (coches.size ? ` (${coches.size} ligne${coches.size > 1 ? "s" : ""})` : "");
      moi.querySelector("[data-dv-envoyer]").disabled = !coches.size;
    };
    body.querySelector("#dvQ").oninput = dessiner;
    dessiner(); total(); icones();

    // La réponse s'écrit juste sous le bouton : un message en bas d'écran passerait inaperçu derrière ce panneau
    const demandes = (c.demandesTarif || []).filter(d => d.statut === "en attente").map(d => ({ description: d.description, created_at: d.created_at }));
    const attentes = () => { body.querySelector("[data-dv-attente]").innerHTML = demandes.map(d => `<p class="deja">${ico("hourglass")} <span><strong>Envoyée, en attente de la réponse du gérant</strong><br>« ${esc(d.description)} », le ${esc(Retour.quand(d.created_at))}</span></p>`).join(""); icones(); };
    attentes();
    const dire = (texte, ok) => { const p = body.querySelector("#dvM"); p.className = "dv-msg " + (ok ? "ok" : "err"); p.textContent = texte; p.hidden = !texte; if (texte) p.scrollIntoView({ block: "nearest" }); };
    body.querySelector("#dvD").oninput = () => dire("");
    body.querySelector("[data-dv-demander]").onclick = async (e) => {
      const bt = e.currentTarget, champ = body.querySelector("#dvD"), t = champ.value.trim();
      if (t.length < 3) { dire("Écrivez d'abord la prestation dans la case au-dessus, puis appuyez de nouveau."); champ.focus(); return; }
      if (demandes.some(d => Retour.pareil(d.description, t))) { dire("Vous avez déjà envoyé cette demande : elle attend la réponse du gérant. Inutile de la renvoyer."); return; }
      bt.disabled = true; dire("Envoi de la demande…", true);
      try { await Equipe.demanderTarif(c.id, t); }
      catch (x) { console.error(x); dire("La demande n'est pas partie. Vérifiez votre connexion, puis réessayez."); return; }
      finally { bt.disabled = false; }
      champ.value = "";
      demandes.push({ description: t, created_at: new Date().toISOString() }); attentes();
      dire("Demande envoyée. La réponse s'affichera dans ce dossier, au-dessus des messages. Rouvrez ensuite le devis : le prix accordé y sera.", true);
      await reload(true);
    };

    moi.querySelector("[data-dv-envoyer]").onclick = async (e) => {
      const xs = choisis(); if (!xs.length) return;
      const t = xs.reduce((a, x) => a + x.cents, 0);
      const apercu = carte({ devis_id: "apercu" }, false, { devis: { apercu: { id: "apercu", statut: "envoyé", total_cents: t, lignes: xs.map(x => ({ libelle: x.libelle, prix_cents: x.cents })) } } });
      const d = document.createElement("dialog"); d.className = "pay-dialog";
      d.innerHTML = `<h3 style="margin-top:0">Aperçu du devis</h3><p class="small muted">Voici ce que le client va voir. Il devra l'accepter, puis il pourra le payer.</p>${apercu}
        <div class="btn-row" style="margin-top:14px"><button class="btn btn-primary" data-ok>${ico("send")} Envoyer le devis</button><button class="btn btn-ghost" data-no>Revenir</button></div>`;
      d.querySelectorAll("input,button[data-devis-accepter]").forEach(n => n.disabled = true);
      document.body.appendChild(d); icones(); d.showModal();
      const ok = await new Promise(r => { d.querySelector("[data-ok]").onclick = () => r(true); d.querySelector("[data-no]").onclick = () => r(false); d.addEventListener("cancel", () => r(false)); });
      d.remove(); if (!ok) return;
      const be = moi.querySelector("[data-dv-envoyer]"); be.disabled = true;
      const { error } = await sb.rpc("devis_envoyer", { p_chat: c.id, p_items: xs.map(x => ({ t: x.t, id: x.id })) });
      if (error) { toast("Envoi impossible : " + error.message); be.disabled = false; return; }
      toast("Devis envoyé au client"); fermer(); await reload(true);
    };
  }

  /* ---------- Page Tarifs (gérants) : « Autres prestations » ---------- */
  async function tarifsPane(el) {
    const cats = typeof CATEGORIES !== "undefined" ? CATEGORIES : [];
    const sec = document.createElement("div"); sec.className = "card"; sec.style.marginTop = "20px";
    el.appendChild(sec);
    const dessiner = async () => {
      const xs = await autres();
      sec.innerHTML = `<h3 style="margin-top:0">${ico("list-plus")} Autres prestations</h3>
        <p class="small muted">Prestations en plus des démarches : les conseillers les choisissent dans leurs devis. Visibles aussi sur la page Tarifs du site.</p>
        <ul class="dv-liste">${xs.map(a => `<li class="${a.actif ? "" : "muted"}"><span>${esc(a.libelle)} <span class="small muted">· ${esc(catLabel(a.cat))}</span></span>
          <span class="dv-ta-acts"><input type="number" min="1" step="1" value="${a.prix_cents / 100}" data-ta-prix="${esc(a.id)}" aria-label="Prix de ${esc(a.libelle)} en euros" style="width:90px;padding:6px 8px">
          <button type="button" class="btn btn-ghost btn-sm" data-ta-actif="${esc(a.id)}" data-v="${a.actif ? "0" : "1"}">${a.actif ? ico("eye-off") + " Masquer" : ico("eye") + " Remettre"}</button></span></li>`).join("") || `<li class="small muted">Aucune pour le moment.</li>`}</ul>
        <form class="dv-ta-add" data-ta-add><div class="field"><label for="taL">Nouvelle prestation</label><input id="taL" maxlength="120" placeholder="Ex. : Courrier de relance"></div>
          <div class="field"><label for="taP">Prix (€)</label><input id="taP" inputmode="decimal" placeholder="25"></div>
          <div class="field"><label for="taC">Rubrique</label><select id="taC">${cats.map(k => `<option value="${esc(k.id)}">${esc(k.label)}</option>`).join("")}<option value="autre">Autres</option></select></div>
          <button class="btn btn-primary btn-sm">${ico("plus")} Ajouter</button></form>`;
      icones();
      sec.querySelectorAll("[data-ta-prix]").forEach(i => i.onchange = async () => {
        const cents = Math.round(parseFloat(i.value) * 100);
        if (!(cents >= 100 && cents <= 1000000)) return toast("Prix entre 1 € et 10 000 €");
        const { error } = await sb.from("tarifs_autres").update({ prix_cents: cents }).eq("id", i.dataset.taPrix);
        toast(error ? "Enregistrement impossible" : "Tarif enregistré");
      });
      sec.querySelectorAll("[data-ta-actif]").forEach(b => b.onclick = async () => {
        const { error } = await sb.from("tarifs_autres").update({ actif: b.dataset.v === "1" }).eq("id", b.dataset.taActif);
        if (error) return toast("Changement impossible"); dessiner();
      });
      sec.querySelector("[data-ta-add]").onsubmit = async (e) => {
        e.preventDefault();
        const lib = sec.querySelector("#taL").value.trim(), cents = Math.round(parseFloat(sec.querySelector("#taP").value.replace(",", ".")) * 100);
        if (lib.length < 2) return toast("Indiquez le nom de la prestation");
        if (!(cents >= 100 && cents <= 1000000)) return toast("Prix entre 1 € et 10 000 €");
        const { error } = await sb.from("tarifs_autres").insert({ libelle: lib, prix_cents: cents, cat: sec.querySelector("#taC").value });
        if (error) return toast("Ajout impossible : " + error.message);
        toast("Prestation ajoutée"); dessiner();
      };
    };
    dessiner();
  }

  /* ---------- Page Tarifs publique : les autres prestations ---------- */
  async function tarifsPublic(el) {
    const xs = (await autres()).filter(a => a.actif);
    if (!xs.length || !el.isConnected) return;
    const s = document.createElement("section"); s.className = "section";
    s.innerHTML = `<h2>Autres prestations</h2><div class="sheet table-wrap" style="padding:0"><table class="stack-table"><thead><tr><th>Prestation</th><th>Tarif</th></tr></thead><tbody>
      ${xs.map(a => `<tr><td>${esc(a.libelle)}</td><td data-l="Tarif"><strong>${euros(a.prix_cents)}</strong></td></tr>`).join("")}</tbody></table></div>
      <p class="small muted">Le prix exact de votre dossier vous est donné par votre conseiller, dans un devis, avant de commencer.</p>`;
    (el.querySelector(".page-body") || el).appendChild(s); icones();
  }

  return { avertirTest, resume, carte, bloc, brancher, ouvrir, tarifsPane, tarifsPublic };
})();
