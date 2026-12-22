/* =========================================================
   Annuaire des administrations (API publique service-public.fr)
   + assistant de rédaction et d'envoi de courriers.
   Sources officielles, toujours vérifiables (lien + date) :
   - adresses, et nom du préfet : Annuaire de l'administration (Service-Public.fr, DILA) ;
   - nom du maire : Répertoire national des élus (ministère de l'Intérieur, data.gouv.fr).
   ========================================================= */
const Annuaire = (() => {
  const API = "https://api-lannuaire.service-public.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records";
  const RNE = "https://www.data.gouv.fr/api/1/datasets/repertoire-national-des-elus-1/";
  const RNE_PAGE = "https://www.data.gouv.fr/fr/datasets/repertoire-national-des-elus-1/";
  const mem = new Map();
  const parse = (s) => { try { return typeof s === "string" ? JSON.parse(s) : (s || []); } catch { return []; } };
  const sur = (u) => (/^https:\/\//.test(u || "") ? u : ""); // liens officiels en https uniquement
  const jour = (s) => (String(s || "").match(/^(\d{2}\/\d{2}\/\d{4})/) || [])[1] || "";
  const nomPropre = (s) => String(s || "").toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

  async function commune(q) {
    q = (q || "").trim();
    if (!q) throw new Error("Indiquez une ville ou un code postal.");
    const p = /^\d{5}$/.test(q) ? `codePostal=${q}` : `nom=${encodeURIComponent(q)}&boost=population`;
    const r = await fetch(`https://geo.api.gouv.fr/communes?${p}&fields=nom,code,codeDepartement,codeRegion&limit=1`);
    const [c] = await r.json();
    if (!c) throw new Error("Ville introuvable.");
    return c;
  }

  async function query(where) {
    const url = `${API}?where=${encodeURIComponent(where)}&limit=20&select=id,nom,adresse,telephone,adresse_courriel,url_service_public,affectation_personne,date_modification,code_insee_commune`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("L'annuaire officiel ne répond pas, réessayez dans un instant.");
    return (await r.json()).results || [];
  }

  function normalize(o) {
    const adrs = parse(o.adresse);
    const a = adrs.find(x => /postale/i.test(x.type_adresse)) || adrs[0] || {};
    const lines = [a.complement1, a.complement2, a.numero_voie, a.service_distribution, [a.code_postal, a.nom_commune].filter(Boolean).join(" ")].filter(Boolean);
    const tel = parse(o.telephone)[0];
    const mail = parse(o.adresse_courriel);
    const url = sur(o.url_service_public);
    const maj = jour(o.date_modification);
    const out = { id: o.id, nom: o.nom, lines, adresseTxt: lines.join(", "), tel: tel?.valeur || "", email: Array.isArray(mail) ? mail[0] : (mail || ""), url, insee: o.code_insee_commune || "",
      sources: [{ quoi: "Adresse", nom: "Annuaire Service-Public.fr", maj, url }] };
    // Préfet / sous-préfet : nom publié dans l'annuaire officiel
    const resp = parse(o.affectation_personne).find(x => /pr[ée]f[eè]t/i.test(x.fonction || "") && x.personne?.nom);
    if (resp) {
      const f = /^mme/i.test(resp.personne.civilite || "");
      out.personne = { femme: f, prenom: nomPropre(resp.personne.prenom), nom: String(resp.personne.nom).toUpperCase(), fonction: resp.fonction };
      out.sources.push({ quoi: "Nom du " + (/sous/i.test(resp.fonction) ? "sous-préfet" : "préfet"), nom: "Annuaire Service-Public.fr", maj, url });
    }
    return out;
  }

  /* Répertoire national des élus : le fichier des maires et sa date de mise à jour */
  let rneMeta = null;
  const rne = () => (rneMeta ||= fetch(RNE).then(r => r.json()).then(d => {
    const res = (d.resources || []).find(x => /maire/i.test(x.title || "") && /csv/i.test(x.format || ""));
    if (!res) throw new Error("rne");
    return { id: res.id, maj: new Date(res.last_modified).toLocaleDateString("fr-FR") };
  }).catch(e => { rneMeta = null; throw e; }));
  async function maireDe(insee) {
    try {
      const m = await rne();
      const r = await fetch(`https://tabular-api.data.gouv.fr/api/resources/${m.id}/data/?${encodeURIComponent("Code de la commune")}__exact=${encodeURIComponent(insee)}&page_size=1`);
      const x = (await r.json()).data?.[0];
      if (!x || !x["Nom de l'élu"]) return null;
      return { femme: x["Code sexe"] === "F", prenom: nomPropre(x["Prénom de l'élu"]), nom: String(x["Nom de l'élu"]).toUpperCase(), fonction: "Maire de " + x["Libellé de la commune"], maj: m.maj };
    } catch { return null; } // pas de nom plutôt qu'un nom douteux
  }

  return {
    async search(type, city) {
      const c = await commune(city);
      const piv = `pivot like "\\"${type}\\""`;
      const scope = RECIPIENT_TYPES.find(t => t.id === type)?.scope;
      let res = [], proche = false;
      if (scope === "commune") res = await query(`${piv} and code_insee_commune="${c.code}"`);
      if (!res.length) res = await query(`${piv} and startswith(code_insee_commune,"${c.codeDepartement}")`);
      // Rien dans le département (ex. OFII, CARSAT) : les bureaux de la région
      if (!res.length && c.codeRegion) {
        try {
          const deps = await (await fetch(`https://geo.api.gouv.fr/regions/${c.codeRegion}/departements?fields=code`)).json();
          if (deps.length) { res = await query(`${piv} and (${deps.map(d => `startswith(code_insee_commune,"${d.code}")`).join(" or ")})`); proche = res.length > 0; }
        } catch { /* on garde la liste vide */ }
      }
      const list = res.map(normalize);
      if (type === "mairie") {
        await Promise.all(list.map(async (o) => {
          const m = o.insee && await maireDe(o.insee);
          if (m) { o.personne = m; o.sources.push({ quoi: "Nom du maire", nom: "Répertoire national des élus (ministère de l'Intérieur)", maj: m.maj, url: RNE_PAGE }); }
        }));
      }
      list.commune = c; list.proche = proche;
      return list;
    },
    cache(list) { list.forEach(o => mem.set(o.id, o)); },
    get(id) { return mem.get(id); },
    /* « Madame la Maire », « Monsieur le Préfet »… d'après la personne en poste */
    formule(type, p) {
      if (!p) return null;
      if (type === "mairie") return p.femme ? "Madame la Maire" : "Monsieur le Maire";
      if (type === "prefecture") return p.femme ? "Madame la Préfète" : "Monsieur le Préfet";
      if (type === "sous_pref") return p.femme ? "Madame la Sous-Préfète" : "Monsieur le Sous-Préfet";
      return null;
    },
    /* Ligne du destinataire : « Monsieur Jean-Luc MOUDENC, Maire de Toulouse » */
    ligne: (p) => (p ? `${p.femme ? "Madame" : "Monsieur"} ${p.prenom} ${p.nom}, ${p.fonction}` : ""),
    /* Ce qu'on affiche : la personne, puis chaque source avec sa date et un lien « Vérifier » */
    sourcesHtml(o) {
      if (!o) return "";
      const p = o.personne ? `<p class="annu-pers">${ico("user")} <span>${esc(this.ligne(o.personne))}</span></p>` : "";
      return p + (o.sources || []).map(s => `<p class="annu-src">${ico("shield-check")} <span>${esc(s.quoi)} : ${esc(s.nom)}${s.maj ? `, mis à jour le ${esc(s.maj)}` : ""}${s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">Vérifier</a>` : ""}</span></p>`).join("");
    },
  };
})();

/* Questions du courrier rédigé par un conseiller : tout se coche.
   multi = plusieurs réponses possibles ; req = obligatoire. */
const LETTER_QUESTIONS = [
  { id: "objet", req: true, title: "Que voulez-vous obtenir ?", options: [
    ["rdv", "Un rendez-vous"], ["reponse", "Une réponse à ma demande"], ["reexamen", "Le réexamen d'une décision (contestation)"],
    ["correction", "La correction d'une erreur"], ["argent", "Un remboursement, une remise ou un échéancier"],
    ["document", "Un document ou une attestation"], ["changement", "Signaler un changement de situation"], ["autre", "Autre chose"]] },
  { id: "probleme", req: true, multi: true, title: "Qu'est-ce qui se passe ?", hint: "Cochez tout ce qui correspond.", options: [
    ["sansreponse", "Pas de réponse malgré mes démarches"], ["refus", "J'ai reçu un refus"], ["erreur", "Il y a une erreur dans mon dossier"],
    ["delai", "Le délai est dépassé"], ["pieces", "On me demande des pièces"], ["rdvimpossible", "Impossible d'avoir un rendez-vous"],
    ["dette", "On me réclame de l'argent"], ["titre", "Mon titre ou mes droits arrivent à expiration"], ["autre", "Autre situation"]] },
  { id: "depuis", req: true, title: "Depuis quand ?", options: [
    ["moins1", "Moins d'un mois"], ["m1_3", "1 à 3 mois"], ["m3_6", "3 à 6 mois"], ["plus6", "Plus de 6 mois"]] },
  { id: "deja", req: true, title: "Avez-vous déjà contacté cet organisme à ce sujet ?", options: [
    ["non", "Non, c'est la première fois"], ["sansrep", "Oui, sans réponse"], ["rep", "Oui, mais la réponse ne me convient pas"]] },
  { id: "urgence", title: "Y a-t-il une date limite ?", options: [
    ["non", "Non"], ["mois", "Oui, dans le mois"], ["vite", "Oui, moins de 15 jours"]] },
  { id: "pieces", multi: true, title: "Quels documents pouvez-vous joindre ?", hint: "Facultatif.", options: [
    ["identite", "Pièce d'identité"], ["titre", "Titre de séjour"], ["courrier", "Le courrier ou la décision reçue"],
    ["domicile", "Justificatif de domicile"], ["impots", "Avis d'imposition"], ["salaires", "Bulletins de salaire"], ["aucun", "Aucun pour l'instant"]] },
];
const lqLabel = (qid, v) => { const q = LETTER_QUESTIONS.find(x => x.id === qid); const one = (x) => q.options.find(o => o[0] === x)?.[1] || ""; return Array.isArray(v) ? v.map(one).join(", ") : one(v); };

/* ---------------- Assistant courrier ---------------- */
Views.courrier = (el, _p, query) => {
  const me = Store.me() || {};
  const adr = me.address || {};
  let st = {
    step: 1, typeId: "mairie", civ: "", dest: null,
    motif: null, vars: { precision: "", reference: "", date_decision: "", details: "" },
    sender: {
      name: me.name || "", email: me.email || "", phone: me.phone || "",
      street: adr.street || "", extra: adr.extra || "", zip: adr.zip || "", city: adr.city || "",
    },
    sig: { mode: "typed", text: "", img: "" },
    // kind : "free" (je rédige moi-même) ou "pro" (un conseiller rédige, payant)
    kind: !PAID_OFFERS ? "free" : query.get("redaction") ? "pro" : null,
    q: { objet: "", probleme: [], depuis: "", deja: "", urgence: "", pieces: [], reference: "" },
    mode: "email",
  };
  const pickDest = (o) => ({ nom: o.nom, lines: o.lines, personne: o.personne || null, sources: o.sources || [] });
  const preset = query.get("dest") && Annuaire.get(query.get("dest"));
  if (preset) { st.dest = pickDest(preset); const f = Annuaire.formule(st.typeId, preset.personne); if (f) st.civ = f; st.step = 2; }

  // Demande de rédaction commencée sans être connecté : on la reprend après connexion
  const DRAFT_KEY = "pd_letter_draft";
  let draftRestored = false;
  if (Store.me()) {
    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      if (saved && PAID_OFFERS) {
        sessionStorage.removeItem(DRAFT_KEY);
        st = { ...st, ...JSON.parse(saved), kind: "pro", step: 4 };
        draftRestored = true;
      }
    } catch {}
  }

  const steps = () => st.kind === "pro"
    ? ["Destinataire", "Vos réponses", "Vos coordonnées", "Envoi"]
    : ["Destinataire", "Modèle de lettre", "Vos coordonnées", "Aperçu & impression"];
  const type = () => RECIPIENT_TYPES.find(t => t.id === st.typeId);
  const civs = () => type().title.split(" / ");
  const head = () => pageHead({ title: "Écrire à l'administration", sub: PAID_OFFERS ? "Rédigez votre lettre gratuitement avec nos modèles, ou confiez la rédaction et l'envoi à un conseiller." : "Rédigez votre lettre gratuitement avec nos modèles, puis imprimez-la ou enregistrez-la en PDF." });

  let shownStep = null;
  function render() {
    if (!st.civ || !civs().includes(st.civ)) st.civ = civs()[0];
    // Étape suivante : on remonte en haut de la page pour la voir
    if (shownStep !== null && shownStep !== st.step) requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
    shownStep = st.step;
    if (!st.kind) return chooser();
    const title = st.kind === "pro" ? `${ico("pen-line")} ${LETTER_SERVICE.label} · ${priceOr(Store.letterServicePrice(), "tarif à définir")}` : `${ico("file-text")} Je rédige moi-même · gratuit`;
    el.innerHTML = head() + `<div class="page-body"><div class="sheet" style="padding:16px 22px 4px;margin-bottom:18px">
      ${PAID_OFFERS ? `<div class="kind-line"><span>${title}</span><button class="btn btn-ghost btn-sm" data-kind-reset>Changer</button></div>` : ""}
      <div class="stepper" style="margin:0">${steps().map((s, i) => `<span class="${i + 1 === st.step ? "on" : i + 1 < st.step ? "done" : ""}">${i + 1}. ${s}</span>`).join("")}</div>
      </div><div id="stepBox"></div></div>`;
    if (el.querySelector("[data-kind-reset]")) el.querySelector("[data-kind-reset]").onclick = () => { st.kind = null; render(); };
    const box = el.querySelector("#stepBox");
    [null, step1, st.kind === "pro" ? stepQuestions : step2, step3, st.kind === "pro" ? stepSend : step4][st.step](box);
  }

  /* Choix : je rédige moi-même (gratuit) ou un conseiller rédige (payant) */
  function chooser() {
    const sp = Store.letterServicePrice();
    el.innerHTML = head() + `<div class="page-body"><div class="grid-2 kind-grid">
      <section class="offer">
        <header><strong>Je rédige moi-même</strong><span class="price">0 €</span></header>
        <p class="pitch">Nos modèles, votre lettre, imprimée par vous.</p>
        <ul class="ticks">
          <li>${ico("check")}<span>Adresse officielle de l'administration trouvée pour vous</span></li>
          <li>${ico("check")}<span>Modèle de lettre adapté au destinataire</span></li>
          <li>${ico("check")}<span>Vous imprimez ou téléchargez la lettre en PDF, et vous l'envoyez vous-même</span></li>
        </ul>
        <button class="btn btn-ghost" data-kind="free">Rédiger ma lettre</button>
      </section>
      <section class="offer featured">
        <header><strong>${LETTER_SERVICE.label}</strong><span class="price${sp == null ? " tbd" : ""}">${priceOr(sp, "Tarif à définir")}</span></header>
        <p class="pitch">Vous répondez à quelques questions, un conseiller écrit votre lettre.</p>
        <ul class="ticks">
          <li>${ico("check")}<span>Questions pour bien cibler votre demande</span></li>
          <li>${ico("check")}<span>Lettre rédigée par un conseiller</span></li>
          <li>${ico("check")}<span>Envoi par e-mail compris</span></li>
          <li>${ico("check")}<span>Envoi par courrier (simple, suivi ou recommandé) en option : supplément + tarif La Poste</span></li>
        </ul>
        <button class="btn btn-primary" data-kind="pro">Faire rédiger ma lettre</button>
      </section></div></div>`;
    el.querySelectorAll("[data-kind]").forEach(b => b.onclick = () => { st.kind = b.dataset.kind; st.step = st.dest ? 2 : 1; render(); });
  }
  const nav = (box, canNext = true, nextLabel = "Continuer") => {
    const d = document.createElement("div"); d.className = "btn-row"; d.style.marginTop = "18px";
    d.innerHTML = `${st.step > 1 ? `<button class="btn btn-ghost" data-prev>${ico("arrow-left")} Retour</button>` : ""}${canNext ? `<button class="btn btn-primary" data-next>${nextLabel} ${ico("arrow-right")}</button>` : ""}`;
    box.appendChild(d);
    d.querySelector("[data-prev]")?.addEventListener("click", () => { st.step--; render(); });
    return d.querySelector("[data-next]");
  };

  /* Étape 1 : destinataire */
  function step1(box) {
    box.innerHTML = `<div class="card">
      <h2>À qui écrivez-vous ?</h2>
      <div class="choice-grid" id="types">${RECIPIENT_TYPES.map(t => `<button class="choice ${t.id === st.typeId ? "selected" : ""}" data-t="${t.id}"><strong>${esc(t.label)}</strong></button>`).join("")}</div>
      <hr>
      <div id="destZone"></div></div>`;
    box.querySelector("#types").onclick = (e) => { const b = e.target.closest("[data-t]"); if (b) { st.typeId = b.dataset.t; st.dest = null; render(); } };
    const z = box.querySelector("#destZone");
    if (st.typeId === "autre") {
      z.innerHTML = `<div class="field"><label>Nom du destinataire / service</label><input id="fNom" value="${esc(st.dest?.nom || "")}"></div>
        <div class="field"><label>Adresse complète (une ligne par ligne d'adresse)</label><textarea id="fAdr" style="min-height:90px">${esc(st.dest?.lines.join("\n") || "")}</textarea></div>
        <div class="field"><label>Formule d'appel</label><input id="fCiv" value="Madame, Monsieur"></div>`;
    } else {
      z.innerHTML = `<div class="grid-2"><div class="field"><label>Ville ou code postal</label><input id="city" placeholder="Ex. : Toulouse"></div>
        <div class="field"><label>&nbsp;</label><button class="btn btn-primary" id="find">Trouver l'adresse officielle</button></div></div>
        <div id="res"></div>
        ${st.dest ? `<div class="notice ok" style="margin-top:12px"><div><strong>Destinataire sélectionné :</strong><br>${esc(st.dest.nom)}<br>${st.dest.lines.map(esc).join("<br>")}<div class="annu-box">${Annuaire.sourcesHtml(st.dest)}</div></div></div>` : ""}
        <div class="field" style="margin-top:14px;max-width:420px"><label>Formule d'appel</label><select id="civ">${civs().map(c => `<option ${c === st.civ ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>`;
      const find = async () => {
        const res = z.querySelector("#res"); res.innerHTML = `<p class="muted">Recherche dans l'annuaire officiel…</p>`;
        try {
          const list = await Annuaire.search(st.typeId, z.querySelector("#city").value);
          Annuaire.cache(list);
          res.innerHTML = list.length ? `${list.proche ? `<p class="notice info small">${ico("info")} Pas de bureau dans votre département : voici les plus proches, dans votre région.</p>` : ""}<div class="results">${list.map(o => `<button data-id="${esc(o.id)}"><strong>${esc(o.nom)}</strong><br><span class="small muted">${esc(o.adresseTxt)}</span>${o.personne ? `<br><span class="small">${esc(Annuaire.ligne(o.personne))}</span>` : ""}</button>`).join("")}</div>`
            : `<p class="muted">Aucun service trouvé. Choisissez « Autre destinataire » pour saisir l'adresse.</p>`;
          res.querySelectorAll("[data-id]").forEach(b => b.onclick = () => { const o = Annuaire.get(b.dataset.id); st.dest = pickDest(o); const f = Annuaire.formule(st.typeId, o.personne); if (f) st.civ = f; render(); });
        } catch (e) { res.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
      };
      z.querySelector("#find").onclick = find;
      z.querySelector("#city").onkeydown = (e) => { if (e.key === "Enter") find(); };
      z.querySelector("#civ").onchange = (e) => st.civ = e.target.value;
    }
    const next = nav(box);
    next.onclick = () => {
      if (st.typeId === "autre") {
        const nom = box.querySelector("#fNom").value.trim(), lines = box.querySelector("#fAdr").value.split("\n").map(s => s.trim()).filter(Boolean);
        if (!nom || !lines.length) return toast("Renseignez le destinataire et son adresse");
        st.dest = { nom, lines }; st.civ = box.querySelector("#fCiv").value.trim() || "Madame, Monsieur";
      }
      if (!st.dest) return toast("Sélectionnez un destinataire");
      st.step = 2; render();
    };
  }

  /* Étape 2 : motif */
  function step2(box) {
    const t = type();
    const motifs = LETTER_MOTIFS.filter(m => t.id === "autre" || m.for === "*" || m.for.includes(t.id))
      .sort((a, b) => (a.for === "*" ? 99 : a.for.length) - (b.for === "*" ? 99 : b.for.length));
    if (st.motif && !motifs.some(m => m.id === st.motif)) st.motif = null;
    box.innerHTML = `<div class="card"><h2>Pour quelle raison écrivez-vous ?</h2>
      ${st.dest?.nom ? `<p class="muted small" style="margin:-4px 0 14px">Destinataire : ${esc(st.dest.nom)}</p>` : ""}
      <div class="choice-grid" id="motifs">${motifs.map(m => `<button class="choice ${st.motif === m.id ? "selected" : ""}" data-m="${m.id}"><strong>${esc(m.label)}</strong></button>`).join("")}</div>
      <div id="vars" style="margin-top:18px"></div></div>`;
    box.querySelector("#motifs").onclick = (e) => { const b = e.target.closest("[data-m]"); if (b) { st.motif = b.dataset.m; render(); } };
    const m = LETTER_MOTIFS.find(x => x.id === st.motif);
    if (m) {
      const used = (m.object + m.body).match(/{{(\w+)}}/g)?.map(x => x.slice(2, -2)) || [];
      const L = { precision: m.id.startsWith("maire") || m.id === "libre" ? "Objet du courrier" : (["prefecture", "sous_pref", "ofii"].includes(t.id) ? "Démarche concernée (ex. : carte de séjour salarié)" : "Démarche ou prestation concernée"), reference: t.ref || "Numéro de dossier / référence", date_decision: "Date (décision, dépôt…)", details: "Expliquez votre situation" };
      box.querySelector("#vars").innerHTML = [...new Set(used)].map(k => `<div class="field"><label>${L[k]}</label>${k === "details"
        ? `<textarea data-v="${k}" style="min-height:150px">${esc(st.vars[k])}</textarea>`
        : `<input data-v="${k}" ${k === "date_decision" ? 'type="date"' : ""} value="${esc(st.vars[k])}">`}</div>`).join("") +
        (PAID_OFFERS ? `<p class="small muted">Vous préférez qu'un conseiller écrive la lettre pour vous ? <button type="button" class="linklike" data-to-pro>Faire rédiger ma lettre</button></p>` : `<p class="small muted">Une question en écrivant ? <a href="#/chat?sujet=lettre">Écrire à un conseiller</a></p>`);
      box.querySelectorAll("[data-v]").forEach(i => i.oninput = () => st.vars[i.dataset.v] = i.value);
      if (box.querySelector("[data-to-pro]")) box.querySelector("[data-to-pro]").onclick = () => { st.kind = "pro"; render(); };
    }
    const next = nav(box);
    next.onclick = () => { if (!st.motif) return toast("Choisissez un motif"); st.step = 3; render(); };
  }

  /* Étape 2 (rédaction par un conseiller) : questionnaire, tout se coche */
  function stepQuestions(box) {
    const t = type(), q = st.q;
    const motifs = LETTER_MOTIFS.filter(m => m.id !== "libre" && (t.id === "autre" || m.for === "*" || m.for.includes(t.id)));
    const isOn = (qd, v) => qd.multi ? q[qd.id].includes(v) : q[qd.id] === v;
    const group = (qd) => `<fieldset class="qgroup" id="g_${qd.id}"><legend>${qd.title}${qd.req ? "" : ' <span class="muted" style="font-weight:400">(facultatif)</span>'}</legend>
      ${qd.hint && qd.req ? `<p class="small muted qhint">${qd.hint}</p>` : ""}
      <div class="opts" role="${qd.multi ? "group" : "radiogroup"}">${qd.options.map(([v, l]) => `<button type="button" class="opt" data-qid="${qd.id}" data-v="${v}" role="${qd.multi ? "checkbox" : "radio"}" aria-checked="${isOn(qd, v)}"><span class="opt-box">${ico("check")}</span>${esc(l)}</button>`).join("")}</div></fieldset>`;
    box.innerHTML = `<div class="card" style="max-width:820px"><h2>Quelques questions sur votre demande</h2>
      <p class="muted" style="margin-top:-4px">Touchez simplement les réponses qui vous correspondent. Le conseiller s'en sert pour écrire une lettre précise.</p>
      ${st.dest?.nom ? `<p class="small muted">Destinataire : ${esc(st.dest.nom)}</p>` : ""}
      <fieldset class="qgroup"><legend>Quel type de demande ? <span class="muted" style="font-weight:400">(facultatif)</span></legend>
        <div class="opts" role="radiogroup">${motifs.map(m => `<button type="button" class="opt" data-motif="${m.id}" role="radio" aria-checked="${st.motif === m.id}"><span class="opt-box">${ico("check")}</span>${esc(m.label)}</button>`).join("")}</div></fieldset>
      ${LETTER_QUESTIONS.map(group).join("")}
      <div class="field" style="max-width:420px"><label for="q_reference">${esc(t.ref || "Numéro de dossier / référence")} <span class="muted" style="font-weight:400">(facultatif)</span></label>
        <input id="q_reference" value="${esc(q.reference)}"></div></div>`;
    box.querySelectorAll("[data-qid]").forEach(b => b.onclick = () => {
      const qd = LETTER_QUESTIONS.find(x => x.id === b.dataset.qid), v = b.dataset.v;
      if (qd.multi) {
        let arr = q[qd.id].includes(v) ? q[qd.id].filter(x => x !== v) : [...q[qd.id], v];
        if (v === "aucun" && arr.includes("aucun")) arr = ["aucun"]; else arr = arr.filter(x => x !== "aucun" || v === "aucun");
        q[qd.id] = arr;
      } else q[qd.id] = v;
      box.querySelectorAll(`[data-qid="${qd.id}"]`).forEach(x => x.setAttribute("aria-checked", isOn(qd, x.dataset.v)));
      box.querySelector(`#g_${qd.id}`).classList.remove("missing");
    });
    box.querySelectorAll("[data-motif]").forEach(b => b.onclick = () => {
      st.motif = st.motif === b.dataset.motif ? null : b.dataset.motif;
      box.querySelectorAll("[data-motif]").forEach(x => x.setAttribute("aria-checked", st.motif === x.dataset.motif));
    });
    box.querySelector("#q_reference").oninput = (e) => q.reference = e.target.value;
    const next = nav(box);
    next.onclick = () => {
      const miss = LETTER_QUESTIONS.filter(qd => qd.req && (qd.multi ? !q[qd.id].length : !q[qd.id]));
      box.querySelectorAll(".qgroup.missing").forEach(x => x.classList.remove("missing"));
      if (miss.length) {
        miss.forEach(qd => box.querySelector(`#g_${qd.id}`).classList.add("missing"));
        box.querySelector(`#g_${miss[0].id}`).scrollIntoView({ behavior: "smooth", block: "center" });
        return toast("Répondez à la question : " + miss[0].title);
      }
      st.step = 3; render();
    };
  }

  /* Étape 3 : expéditeur + signature */
  function step3(box) {
    const v = (k) => esc(st.sender[k] || "");
    box.innerHTML = `<div class="card" style="max-width:720px"><h2>Vos coordonnées</h2>
      <div class="grid-2"><div class="field"><label for="sName">Prénom et nom</label><input id="sName" data-s="name" autocomplete="name" value="${v("name")}"></div>
      <div class="field"><label for="sPhone">Téléphone</label><input id="sPhone" data-s="phone" type="tel" autocomplete="tel" value="${v("phone")}"></div></div>
      <div class="field"><label for="sStreet">Numéro et nom de la rue</label><input id="sStreet" data-s="street" autocomplete="address-line1" placeholder="Ex. : 12 rue des Lilas" value="${v("street")}"></div>
      <div class="field"><label for="sExtra">Complément d'adresse <span class="muted" style="font-weight:400">(facultatif)</span></label><input id="sExtra" data-s="extra" autocomplete="address-line2" placeholder="Bâtiment, étage, appartement…" value="${v("extra")}"></div>
      <div class="grid-zip"><div class="field"><label for="sZip">Code postal</label><input id="sZip" data-s="zip" inputmode="numeric" maxlength="5" autocomplete="postal-code" placeholder="31000" value="${v("zip")}"></div>
      <div class="field"><label for="sCity">Ville</label><input id="sCity" data-s="city" autocomplete="address-level2" placeholder="Toulouse" value="${v("city")}"></div></div>
      <div class="field"><label for="sMail">E-mail</label><input id="sMail" data-s="email" type="email" autocomplete="email" value="${v("email")}"></div>

      <h3 style="margin-top:26px">Votre signature</h3>
      <div class="choice-grid sig-modes" role="radiogroup" aria-label="Type de signature">
        <button type="button" role="radio" aria-checked="${st.sig.mode === "typed"}" class="choice ${st.sig.mode === "typed" ? "selected" : ""}" data-sig="typed"><strong>${ico("type")} Avec mon nom</strong><span class="small muted">Votre nom écrit en bas de la lettre.</span></button>
        <button type="button" role="radio" aria-checked="${st.sig.mode === "draw"}" class="choice ${st.sig.mode === "draw" ? "selected" : ""}" data-sig="draw"><strong>${ico("pen-line")} À la main</strong><span class="small muted">Signez avec la souris ou le doigt.</span></button>
      </div>
      <div id="sigZone" style="margin-top:14px"></div></div>`;
    box.querySelectorAll("[data-s]").forEach(i => i.oninput = () => st.sender[i.dataset.s] = i.value);
    // Propositions d'adresses : la rue, le code postal et la ville se remplissent d'un coup
    if (typeof Adresse !== "undefined") Adresse.brancher(box.querySelector("#sStreet"), (a) => {
      [["sStreet", "street", a.rue], ["sZip", "zip", a.cp], ["sCity", "city", a.ville]].forEach(([id, k, val]) => { box.querySelector("#" + id).value = val; st.sender[k] = val; });
    });
    box.querySelectorAll("[data-sig]").forEach(b => b.onclick = () => { st.sig.mode = b.dataset.sig; step3(box); });

    const z = box.querySelector("#sigZone");
    if (st.sig.mode === "typed") {
      z.innerHTML = `<div class="field" style="max-width:420px"><label for="sigText">Nom et prénom pour la signature</label><input id="sigText" value="${esc(st.sig.text || st.sender.name)}"></div>
        <div class="sig-preview">${esc(st.sig.text || st.sender.name) || "&nbsp;"}</div>`;
      const i = z.querySelector("#sigText"), p = z.querySelector(".sig-preview");
      i.oninput = () => { st.sig.text = i.value; p.textContent = i.value; };
    } else {
      z.innerHTML = `<canvas class="sig-pad" id="sigPad" aria-label="Cadre de signature : signez avec la souris ou le doigt"></canvas>
        <div class="btn-row" style="margin-top:8px;align-items:center;justify-content:space-between"><span class="small muted">Signez dans le cadre ci-dessus.</span>
        <button type="button" class="btn btn-ghost btn-sm" id="sigClear">${ico("eraser")} Effacer</button></div>`;
      sigPad(z.querySelector("#sigPad"), z.querySelector("#sigClear"));
    }

    const next = nav(box, true, "Voir l'aperçu");
    next.onclick = () => {
      const s = st.sender;
      if (!s.name.trim()) return toast("Indiquez votre prénom et votre nom");
      if (!s.street.trim() || !s.city.trim()) return toast("Indiquez votre rue et votre ville");
      if (!/^\d{5}$/.test(s.zip.trim())) return toast("Le code postal doit avoir 5 chiffres");
      if (st.kind === "pro" && !/^\S+@\S+\.\S+$/.test(s.email.trim())) return toast("Indiquez votre e-mail : le conseiller vous contactera à cette adresse");
      if (st.sig.mode === "draw" && !st.sig.img) return toast("Signez dans le cadre, ou choisissez la signature avec votre nom");
      st.step = 4; render();
    };
  }

  /* Cadre de signature : souris, doigt ou stylet */
  function sigPad(cv, clearBtn) {
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    const ctx = cv.getContext("2d");
    const size = () => {
      const r = cv.getBoundingClientRect();
      cv.width = Math.round(r.width * ratio); cv.height = Math.round(r.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#131820";
      if (st.sig.img) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, r.width, r.height); im.src = st.sig.img; }
    };
    size();
    let drawing = false, last = null;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    cv.addEventListener("pointerdown", (e) => { drawing = true; last = pt(e); cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, Math.PI * 2); ctx.fillStyle = "#131820"; ctx.fill(); });
    cv.addEventListener("pointermove", (e) => { if (!drawing) return; const p = pt(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; });
    const end = () => { if (!drawing) return; drawing = false; st.sig.img = cv.toDataURL("image/png"); };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end); cv.addEventListener("pointerleave", end);
    clearBtn.onclick = () => { st.sig.img = ""; ctx.clearRect(0, 0, cv.width, cv.height); };
  }

  /* Étape 4 : aperçu + mode d'envoi */
  function fill(s) {
    return s.replace(/{{(\w+)}}/g, (_, k) => {
      let v = st.vars[k] || "";
      if (k === "date_decision" && v) v = fdate(v);
      return v || `[${k === "date_decision" ? "date" : k}]`;
    });
  }
  /* Adresses à la norme postale : une information par ligne, sans virgule,
     code postal + VILLE en majuscules sur la dernière ligne, pas de doublon. */
  const clean = (s) => (s || "").replace(/\s+/g, " ").replace(/\s*,\s*$/, "").trim();
  function addressLines(list) {
    const out = [], seen = new Set();
    for (let l of list) {
      l = clean(l);
      const cp = l.match(/^(\d{5})\s+(.+)$/);
      if (cp) l = `${cp[1]} ${cp[2].toUpperCase()}`;
      if (l && !seen.has(l.toLowerCase())) { seen.add(l.toLowerCase()); out.push(l); }
    }
    return out;
  }
  const lines = (arr) => arr.map(l => `<span>${esc(l)}</span>`).join("");
  function letterHTML() {
    const m = LETTER_MOTIFS.find(x => x.id === st.motif);
    const s = st.sender;
    const from = addressLines([s.name, s.street, s.extra, `${clean(s.zip)} ${clean(s.city)}`]);
    const contact = [s.phone && "Tél. : " + clean(s.phone), clean(s.email)].filter(Boolean);
    // « À l'attention de Monsieur le Maire » : seulement pour un titre précis, pas pour « Madame, Monsieur… »
    const attn = st.dest.personne ? Annuaire.ligne(st.dest.personne) : /^Madame, Monsieur/.test(st.civ) ? "" : "À l'attention de " + st.civ;
    const to = addressLines([st.dest.nom, attn, ...st.dest.lines]);
    const sign = st.sig.mode === "draw" && st.sig.img
      ? `<img class="l-sig-img" src="${st.sig.img}" alt="Signature manuscrite">`
      : `<span class="l-sig-typed">${esc(clean(st.sig.text) || clean(s.name))}</span>`;
    return `<div class="letter" id="letter">
      <div class="l-head">
        <div class="l-sender">${lines(from)}${contact.length ? `<span class="l-contact">${contact.map(esc).join("<br>")}</span>` : ""}</div>
        <div class="l-recipient">${lines(to)}</div>
      </div>
      <div class="l-date">${clean(s.city) ? esc(clean(s.city)) + ", le " : "Le "}${fdate(new Date())}</div>
      <div class="l-object"><strong>Objet :</strong> ${esc(fill(m.object))}</div>
      <div class="l-body"><p>${esc(st.civ)},</p><p>${esc(fill(m.body))}</p>
      <p>Je vous prie d'agréer, ${esc(st.civ)}, l'expression de ma considération distinguée.</p></div>
      <div class="l-sign">${sign}</div></div>`;
  }
  /* Étape 4 (gratuit) : aperçu, puis impression ou PDF. Aucun envoi par nos soins. */
  function step4(box) {
    box.innerHTML = `<div class="detail"><div>${letterHTML()}</div>
      <aside class="card"><h2>Votre lettre est prête</h2>
        <p>Imprimez-la ou enregistrez-la en PDF, puis envoyez-la vous-même à l'adresse indiquée.</p>
        <button class="btn btn-primary" id="print" style="width:100%">${ico("printer")} Imprimer / enregistrer en PDF</button>
        <p class="small muted" style="margin:10px 0 0">Pour un PDF, choisissez « Enregistrer au format PDF » dans la fenêtre d'impression.</p>
        <hr>
        ${PAID_OFFERS ? `<p style="margin-bottom:10px"><strong>Vous préférez qu'un conseiller écrive et envoie la lettre ?</strong></p>
        <button class="btn btn-ghost" id="toPro" style="width:100%">${ico("pen-line")} Faire rédiger ma lettre</button>`
        : `<p style="margin-bottom:10px"><strong>Un doute avant d'envoyer ?</strong></p>
        <a class="btn btn-ghost" href="#/chat?sujet=lettre" style="width:100%">${ico("message-circle")} Écrire à un conseiller</a>`}
        <button class="btn btn-ghost" style="width:100%;margin-top:8px" data-prev2>${ico("arrow-left")} Modifier</button>
      </aside></div>`;
    box.querySelector("#print").onclick = () => window.print();
    if (box.querySelector("#toPro")) box.querySelector("#toPro").onclick = () => { st.kind = "pro"; st.step = 2; render(); };
    box.querySelector("[data-prev2]").onclick = () => { st.step = 3; render(); };
  }

  /* Étape 4 (rédaction par un conseiller) : choix de l'envoi, récapitulatif, envoi de la demande */
  function stepSend(box) {
    const sp = Store.letterServicePrice();
    const modePrice = (k) => { const t = LETTER_TARIFS[k]; return t.postal ? `+ ${priceOr(Store.letterPrice(k), "supplément à définir")} + tarif La Poste` : "Compris"; };
    const q = st.q, m = LETTER_MOTIFS.find(x => x.id === st.motif);
    box.innerHTML = `<div class="detail">
      <div class="card"><h2>Comment voulez-vous que la lettre soit envoyée ?</h2>
        <div id="modes" class="stack" style="margin-top:4px">${Object.entries(LETTER_TARIFS).map(([k, t]) => `<button class="choice mode-choice ${st.mode === k ? "selected" : ""}" data-k="${k}" aria-pressed="${st.mode === k}">
          <span><strong>${t.label}</strong><span class="small muted">${t.desc}</span></span><span class="mode-price">${modePrice(k)}</span></button>`).join("")}</div>
        <p class="small muted" style="margin-top:14px">Le tarif La Poste est celui en vigueur le jour de l'envoi.</p>
      </div>
      <aside class="card"><h2>Récapitulatif</h2>
        <dl class="recap">
          <dt>Destinataire</dt><dd>${esc(st.dest.nom)}</dd>
          ${m ? `<dt>Type de demande</dt><dd>${esc(m.label)}</dd>` : ""}
          <dt>Vous voulez obtenir</dt><dd>${esc(lqLabel("objet", q.objet))}</dd>
          <dt>Envoi</dt><dd>${LETTER_TARIFS[st.mode].label}</dd>
        </dl>
        <hr>
        <div class="recap-line"><span>${LETTER_SERVICE.label}</span><strong>${priceOr(sp, "à définir")}</strong></div>
        <div class="recap-line"><span>Envoi : ${LETTER_TARIFS[st.mode].label.toLowerCase()}</span><strong>${LETTER_TARIFS[st.mode].postal ? priceOr(Store.letterPrice(st.mode), "à définir") + " + La Poste" : "Compris"}</strong></div>
        <p class="small muted" style="margin:12px 0 14px">Le conseiller rédige votre lettre à partir de vos réponses. Le prix total vous est confirmé avant le paiement.</p>
        <button class="btn btn-primary" id="send" style="width:100%">${ico("send")} Envoyer ma demande</button>
        <button class="btn btn-ghost" style="width:100%;margin-top:8px" data-prev2>${ico("arrow-left")} Modifier</button>
      </aside></div>`;
    box.querySelector("#modes").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) { st.mode = b.dataset.k; stepSend(box); } };
    box.querySelector("[data-prev2]").onclick = () => { st.step = 3; render(); };
    box.querySelector("#send").onclick = async (ev) => {
      // La base n'accepte une demande que d'un compte connecté : on garde l'assistant en mémoire
      if (!Store.me()) {
        try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(st)); } catch {}
        box.querySelector("#loginNeed")?.remove();
        ev.currentTarget.insertAdjacentHTML("beforebegin", `<div class="notice" id="loginNeed" style="margin-bottom:12px">
          <p style="margin:0 0 10px">Pour envoyer votre demande, indiquez votre nom, votre prénom et votre e-mail. Vos réponses sont gardées.</p>
          <div class="btn-row"><a class="btn btn-primary btn-sm" href="#/compte?next=courrier">${ico("mail")} Recevoir mon lien de connexion</a></div></div>`);
        return;
      }
      const btn = ev.currentTarget;
      const rows = [["Destinataire", st.dest.nom + " – " + st.dest.lines.join(", ")], ["Type de demande", m?.label || "Non précisé"],
        ...LETTER_QUESTIONS.map(qd => [qd.title, lqLabel(qd.id, q[qd.id])]), [type().ref || "Référence", q.reference],
        ["Envoi souhaité", LETTER_TARIFS[st.mode].label], ["Expéditeur", [st.sender.name, st.sender.street, st.sender.extra, st.sender.zip + " " + st.sender.city, st.sender.phone, st.sender.email].filter(x => x && x.trim()).join(" · ")]];
      const html = `<div class="card"><h3>Demande de rédaction</h3><dl class="recap">${rows.filter(r => r[1] && String(r[1]).trim()).map(([k, v]) => `<dt>${esc(k)}</dt><dd style="white-space:pre-wrap">${esc(v)}</dd>`).join("")}</dl></div>`;
      btn.disabled = true;
      try {
        await Store.createLetter({ kind: "redaction", dest: st.dest, civ: st.civ, motif: st.motif, answers: JSON.parse(JSON.stringify(q)), sender: { ...st.sender }, sig: { ...st.sig }, mode: st.mode, html, status: "demande de rédaction" });
      } catch (e) { btn.disabled = false; toast(e.message); return; }
      box.innerHTML = `<div class="card" style="max-width:680px"><h2>${ico("circle-check")} Demande envoyée</h2>
        <p>Un conseiller va étudier vos réponses, vous confirmer le prix total, puis rédiger votre lettre.</p>
        <p class="muted">Il vous contactera à l'adresse e-mail ou au numéro que vous avez indiqués.</p>
        <div class="btn-row"><a class="btn btn-primary" href="#/">Retour à l'accueil</a></div></div>`;
      el.querySelector(".stepper")?.querySelectorAll("span").forEach(x => x.className = "done");
    };
  }
  render();
  if (draftRestored) toast("Votre demande est prête, vous pouvez l'envoyer");
};
