/* =========================================================
   Pages publiques : accueil, catalogue, fiche démarche,
   outils gratuits, tarifs, entreprises, panier, mentions.
   Chaque vue reçoit l'élément <main> et les paramètres de route.
   ========================================================= */
const Views = {};
const catOf = (id) => CATEGORIES.find(c => c.id === id);
const subOf = (c, id) => c?.subs.find(s => s.id === id);
const demOf = (id) => DEMARCHES.find(d => d.id === id);
const minPrice = (d) => Math.min(...["verif", "complet"].map(f => Store.demPrice(d, f)).filter(p => p > 0));
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
/* Amène un bloc en haut de l'écran, juste sous l'en-tête collant */
function scrollToBlock(node) {
  if (!node) return;
  const head = document.querySelector(".site-header")?.offsetHeight || 0;
  const y = node.getBoundingClientRect().top + window.scrollY - head - 12;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: Math.max(0, y), behavior: calm ? "auto" : "smooth" });
}
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* Une démarche dans une liste : titre, résumé, gratuit, prix */
function demRow(d) {
  const from = minPrice(d);
  return `<li><a class="dem-row" href="#/demarche/${d.id}">
    <div class="dem-text"><h4>${esc(d.title)}</h4><p>${esc(d.summary)}</p></div>
    <div class="dem-meta">${PAID_OFFERS && isFinite(from) ? `<span class="from">Aide dès <strong>${euro(from)}</strong></span>` : ""}</div>
    ${ico("chevron-right")}</a></li>`;
}

/* Une offre payante : qui fait quoi, puis le bouton */
function offerCard(key, price, btn, cta, featured = false) {
  const f = FORMULAS[key];
  const list = (items) => `<ul class="ticks">${items.map(x => `<li>${ico("check")}<span>${x}</span></li>`).join("")}</ul>`;
  return `<div class="offer${featured ? " featured" : ""}">
    <header><strong>${f.label}</strong><span class="price">${euro(price)}</span></header>
    <p class="pitch">${f.pitch}</p>
    <div class="who"><span class="who-label">Ce que vous faites</span>${list(f.you)}</div>
    <div class="who"><span class="who-label">Ce que fait le conseiller</span>${list(f.us)}</div>
    ${f.note ? `<p class="small muted">${f.note}</p>` : ""}
    <button class="btn ${btn}" data-f="${key}">${cta}</button></div>`;
}

/* ---------------- Accueil : parcours guidé ----------------
   Une question par écran, de grandes cases à toucher, rien à écrire.
   Thème → sujet → démarche → où en êtes-vous → urgence → comment avancer
   → recommandation. Le catalogue complet reste accessible. */
const GUIDE_QUESTIONS = [
  { id: "etat", title: "Où en êtes-vous ?", options: [
    { v: "rien", icon: "circle-dashed", label: "Je n'ai encore rien fait" },
    { v: "papiers", icon: "folder-open", label: "Je rassemble mes papiers" },
    { v: "pret", icon: "folder-check", label: "Mon dossier est prêt" },
    { v: "depose", icon: "hourglass", label: "J'ai déposé ma demande, j'attends" },
    { v: "refus", icon: "mail-warning", label: "J'ai reçu un refus ou un courrier" },
  ] },
  { id: "urgence", title: "Est-ce urgent ?", options: [
    { v: "non", icon: "calendar", label: "Non, j'ai le temps" },
    { v: "mois", icon: "calendar-clock", label: "Oui, dans le mois" },
    { v: "vite", icon: "siren", label: "Très urgent, moins de 15 jours", hint: "Titre qui expire, date limite…" },
  ] },
  { id: "aide", title: "Comment voulez-vous avancer ?", options: [
    { v: "seul", icon: "list-checks", label: "Seul, avec la liste gratuite" },
    { v: "verif", icon: "search-check", label: "Je prépare, vous vérifiez" },
    { v: "tout", icon: "hand-heart", label: "Je veux qu'on s'occupe de tout" },
    { v: "parler", icon: "phone", label: "Je veux d'abord parler à quelqu'un" },
  ] },
];

/* Côté client, chaque démarche se fait AVEC un conseiller : pas de liste de pièces ni de formulaires
   (ces listes restent dans data.js pour la future partie conseiller). Bouton = ce que la personne veut faire. */
const DEM_ACTION = {
  "cs-1an": "Demander ma carte de séjour d'un an", "cs-pluri": "Demander ma carte de séjour pluriannuelle",
  "cr-10ans": "Demander ma carte de résident", "renouvellement": "Renouveler mon titre de séjour",
  "naturalisation": "Demander ma naturalisation", "nat-mariage": "Demander la nationalité par mariage",
  "cnf": "Demander mon certificat de nationalité", "regroupement": "Faire ma demande de regroupement familial",
  "etat-civil": "Demander un acte d'état civil", "casier": "Demander mon extrait de casier judiciaire",
  "aide-juri": "Demander l'aide juridictionnelle", "echange-permis": "Échanger mon permis étranger",
  "carte-grise": "Faire ma carte grise", "permis-perdu": "Refaire mon permis",
  "cni-passeport": "Faire ma carte d'identité ou mon passeport", "titre-voyage": "Demander mon titre de voyage",
  "cv": "Faire mon CV", "lettre-motiv": "Faire ma lettre de motivation", "france-travail": "M'inscrire à France Travail",
  "css": "Demander la complémentaire santé solidaire", "retraite": "Faire ma demande de retraite",
  "logement-social": "Faire ma demande de logement social", "caf-logement": "Demander mon aide au logement",
  "caf": "Faire ma demande de RSA", "caf-prime": "Demander la prime d'activité", "caf-famille": "Demander les allocations familiales",
  "caf-trimestrielle": "Faire ma déclaration trimestrielle", "caf-changement": "Signaler mon changement de situation",
  "caf-trop-percu": "Contester mon trop-perçu CAF", "caf-controle": "Préparer mon contrôle CAF",
  "impots": "Faire ma déclaration de revenus", "impots-premiere": "Faire ma première déclaration de revenus",
  "impots-biens": "Déclarer mes biens immobiliers", "impots-source": "Changer mon taux de prélèvement",
  "impots-reclamation": "Contester mon impôt", "impots-delai": "Demander un délai de paiement",
  "impots-avis": "Obtenir mon avis d'imposition", "impots-numero": "Retrouver mon numéro fiscal",
  "micro": "Créer ma micro-entreprise",
};
const demAction = (d) => DEM_ACTION[d.id] || "Faire cette démarche";
const faireBox = (d, lead = true) => `<div class="faire-box">
    ${lead ? `<p class="faire-lead">${esc(d.summary)}</p>` : ""}
    <a class="btn btn-primary btn-lg faire-btn" href="#/chat?sujet=${d.id}">${ico("hand-heart")} <span>${esc(demAction(d))}</span></a>
    <p class="faire-how">${ico("message-circle")} <span>Un conseiller s'en occupe avec vous. Il vous écrit, vous dit ce qu'il faut envoyer, et fait la démarche.</span></p>
  </div>`;

Views.home = (el) => {
  const g = { step: "cat", cat: null, sub: null, dem: null, a: {}, hist: [] };
  const tile = (attrs, icon, label, hint = "") => `<button type="button" class="tile" ${attrs}>
    <span class="tile-ico">${ico(icon)}</span><span class="tile-text"><strong>${esc(label)}</strong>${hint ? `<span>${esc(hint)}</span>` : ""}</span>${ico("chevron-right")}</button>`;
  const total = PAID_OFFERS ? 7 : 4; // thème, sujet, démarche, pièces (+ 3 questions si offres payantes)
  const stepIndex = () => ({ cat: 1, sub: 2, dem: 3, pieces: 4, etat: 5, urgence: 6, aide: 7 })[g.step] || total;

  function go(step) { g.hist.push(g.step); g.step = step; draw(true); }
  function back() { g.step = g.hist.pop() || "cat"; draw(true); }

  function screen() {
    const c = catOf(g.cat), s = subOf(c, g.sub);
    if (g.step === "cat") return `<h2 class="guide-q" tabindex="-1">De quoi avez-vous besoin ?</h2>
      <div class="tiles">${CATEGORIES.map(k => tile(`data-cat="${k.id}"`, k.icon, k.label, k.desc)).join("")}
        ${tile('data-link="#/chat"', "message-circle", "Je ne sais pas, j'écris à un conseiller", "Posez votre question, un conseiller vous répond")}</div>`;
    if (g.step === "sub") return `<h2 class="guide-q" tabindex="-1">${esc(c.label)} : plus précisément ?</h2>
      <div class="tiles">${c.subs.map(x => tile(`data-sub="${x.id}"`, x.icon || c.icon, x.label, plural(DEMARCHES.filter(d => d.sub === x.id).length, "démarche", "démarches"))).join("")}</div>`;
    if (g.step === "dem") return `<h2 class="guide-q" tabindex="-1">Quelle démarche ?</h2>
      <div class="tiles">${DEMARCHES.filter(d => d.cat === g.cat && d.sub === g.sub).map(d => tile(`data-dem="${d.id}"`, s?.icon || c.icon, d.title, d.summary)).join("")}</div>`;
    if (g.step === "pieces") return pieces();
    const q = GUIDE_QUESTIONS.find(x => x.id === g.step);
    if (q) return `<h2 class="guide-q" tabindex="-1">${q.title}</h2>
      <div class="tiles" role="radiogroup" aria-label="${esc(q.title)}">${q.options.map(o => tile(`data-ans="${o.v}" role="radio" aria-checked="${g.a[q.id] === o.v}"`, o.icon, o.label, o.hint || "")).join("")}</div>`;
    return result();
  }

  /* La démarche choisie : un seul bouton, la faire avec un conseiller (pas de pièces ni de formulaires côté client) */
  function pieces() {
    const d = demOf(g.dem);
    return `<h2 class="guide-q" tabindex="-1">${esc(d.title)}</h2>
      ${faireBox(d)}
      ${PAID_OFFERS ? `<div class="guide-next"><button type="button" class="btn btn-ghost" data-next-help>Voir nos formules ${ico("arrow-right")}</button></div>` : ""}`;
  }

  /* Recommandation selon les réponses (orientation, pas un avis juridique) */
  function result() {
    const d = demOf(g.dem), a = g.a;
    const pv = Store.demPrice(d, "verif"), pc = Store.demPrice(d, "complet");
    const label = (qid) => GUIDE_QUESTIONS.find(x => x.id === qid).options.find(o => o.v === a[qid])?.label;
    const call = { icon: "phone", title: "Être appelé par un conseiller", text: "Un conseiller vous appelle au créneau choisi et vous dit quoi faire.", href: `#/rdv?demarche=${d.id}`, cta: "Choisir un créneau" };
    const letter = { icon: "mail", title: "Faire rédiger un courrier", text: a.etat === "refus" ? "Un conseiller écrit votre réponse ou votre recours à partir de vos réponses." : "Un conseiller écrit une lettre de relance à partir de vos réponses.", href: "#/courrier?redaction=1", cta: "Faire rédiger ma lettre" };
    const free = { icon: "list-checks", title: "La liste des pièces, gratuite", text: "Toutes les pièces à fournir, à cocher, avec le lien officiel.", href: `#/demarche/${d.id}`, cta: "Voir la liste gratuite" };
    const verif = pv > 0 ? { icon: "search-check", title: FORMULAS.verif.label, text: FORMULAS.verif.desc, price: pv, f: "verif", cta: "Faire vérifier mon dossier" } : null;
    const full = pc > 0 ? { icon: "hand-heart", title: FORMULAS.complet.label, text: FORMULAS.complet.desc, price: pc, f: "complet", cta: "Confier mon dossier" } : null;

    let main;
    if (a.aide === "parler" || a.urgence === "vite") main = call;
    else if (a.etat === "refus" || a.etat === "depose") main = letter;
    else if (a.aide === "tout") main = full || call;
    else if (a.aide === "verif" || a.etat === "pret") main = verif || full || free;
    else main = free;
    const others = [free, verif, full, call].filter(x => x && x !== main);

    const card = (o, big) => `<div class="reco${big ? " reco-main" : ""}">
      <span class="tile-ico">${ico(o.icon)}</span>
      <div class="reco-body"><strong>${o.title}</strong>${o.price ? `<span class="reco-price">${euro(o.price)}</span>` : ""}<p>${o.text}</p>
      ${o.f ? `<button class="btn ${big ? "btn-primary" : "btn-ghost"}" data-f="${o.f}">${o.cta}</button>` : `<a class="btn ${big ? "btn-primary" : "btn-ghost"}" href="${o.href}">${o.cta}</a>`}</div></div>`;
    return `<h2 class="guide-q" tabindex="-1">Voici ce que nous vous conseillons</h2>
      <p class="guide-dem">${ico("file-text")} ${esc(d.title)}</p>
      <div class="guide-answers">${["etat", "urgence", "aide"].map(k => `<span class="chip">${esc(label(k))}</span>`).join("")}</div>
      ${a.urgence === "vite" ? `<div class="notice" style="margin-bottom:14px">${ico("siren")}<p>C'est urgent : le plus rapide est qu'un conseiller vous appelle.</p></div>` : ""}
      ${card(main, true)}
      <h3 class="guide-other">Autres possibilités</h3>
      <div class="reco-list">${others.map(o => card(o, false)).join("")}</div>`;
  }

  function draw(focus) {
    const i = stepIndex(), done = g.step === "result";
    el.querySelector("#guide").innerHTML = `
      <div class="guide-top">
        ${g.hist.length ? `<button type="button" class="btn btn-ghost btn-sm" data-back>${ico("arrow-left")} Retour</button>` : "<span></span>"}
        <span class="guide-count">${done ? "Terminé" : `Étape ${i} sur ${total}`}</span>
      </div>
      <div class="guide-bar" aria-hidden="true"><span style="width:${(done ? total : i - 1) / total * 100}%"></span></div>
      <div class="guide-screen">${screen()}</div>
      ${g.step !== "cat" && !done ? `<button type="button" class="linklike guide-restart" data-restart>Recommencer</button>` : ""}
      ${done ? `<button type="button" class="linklike guide-restart" data-restart>${ico("rotate-ccw")} Recommencer avec une autre démarche</button>` : ""}`;
    const box = el.querySelector("#guide");
    box.querySelector("[data-back]")?.addEventListener("click", back);
    box.querySelectorAll("[data-restart]").forEach(b => b.onclick = () => { Object.assign(g, { step: "cat", cat: null, sub: null, dem: null, a: {}, hist: [] }); draw(true); });
    box.querySelectorAll("[data-link]").forEach(b => b.onclick = () => location.hash = b.dataset.link);
    box.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => { g.cat = b.dataset.cat; const c = catOf(g.cat); if (c.subs.length === 1) { g.sub = c.subs[0].id; afterSub(); } else go("sub"); });
    box.querySelectorAll("[data-sub]").forEach(b => b.onclick = () => { g.sub = b.dataset.sub; afterSub(); });
    box.querySelectorAll("[data-dem]").forEach(b => b.onclick = () => { g.dem = b.dataset.dem; go("pieces"); });
    box.querySelector("[data-next-help]")?.addEventListener("click", () => go("etat"));
    box.querySelector("[data-print]")?.addEventListener("click", () => window.print());
    const gcl = box.querySelector("#gcl");
    if (gcl) { // même mémoire que la fiche démarche
      const d = demOf(g.dem), k = "pd_cl_" + d.id;
      let checked = []; try { checked = JSON.parse(localStorage.getItem(k) || "[]"); } catch {}
      const upd = () => {
        box.querySelector("#gclProgress").innerHTML = checked.length === d.docs.length ? `${ico("circle-check")} <strong>Toutes les pièces sont réunies</strong>` : `<strong>${checked.length} / ${d.docs.length}</strong> pièces réunies`;
        box.querySelector("#gclBar").style.width = (checked.length / d.docs.length * 100) + "%";
      };
      gcl.querySelectorAll("input").forEach(i => {
        i.checked = checked.includes(+i.dataset.i);
        i.onchange = () => { checked = [...gcl.querySelectorAll("input:checked")].map(x => +x.dataset.i); try { localStorage.setItem(k, JSON.stringify(checked)); } catch {} upd(); };
      });
      upd();
    }
    box.querySelectorAll("[data-ans]").forEach(b => b.onclick = () => {
      g.a[g.step] = b.dataset.ans;
      const order = GUIDE_QUESTIONS.map(q => q.id), n = order.indexOf(g.step);
      go(order[n + 1] || "result");
    });
    box.querySelectorAll("[data-f]").forEach(b => b.onclick = () => {
      const d = demOf(g.dem), f = b.dataset.f;
      Store.addToCart({ kind: "demarche", ref: d.id, formula: f, title: `${d.title} – ${FORMULAS[f].label}`, price: Store.demPrice(d, f) });
      toast("Ajouté au panier"); location.hash = "#/panier";
    });
    if (focus) { box.querySelector(".guide-q")?.focus({ preventScroll: true }); scrollToBlock(box); }
  }
  function afterSub() {
    const ds = DEMARCHES.filter(d => d.cat === g.cat && d.sub === g.sub);
    if (ds.length === 1) { g.dem = ds[0].id; g.hist.push(g.step); g.step = "pieces"; draw(true); }
    else go("dem");
  }

  /* Le mur : une situation de la vie, et on arrive au bon endroit du parcours */
  const SITUATIONS = [
    { art: "courrier", title: "Une lettre que je ne comprends pas", go: "Un conseiller vous l'explique", href: "#/chat?sujet=lettre" },
    { art: "caf", title: "La CAF", go: "RSA, APL, prime d'activité, allocations, déclaration trimestrielle, trop-perçu, contrôle", start: ["caf"] },
    { art: "impots", title: "Les impôts", go: "Déclaration, taux de prélèvement, réclamation, délai, avis d'impôt, numéro fiscal", start: ["impots"] },
    { art: "titre", title: "Titre de séjour", go: "Carte d'un an, pluriannuelle, carte de résident, renouvellement, titre de voyage", start: ["sejour", "titres"] },
    { art: "nationalite", title: "Nationalité française", go: "Naturalisation, par mariage, certificat de nationalité", start: ["sejour", "nationalite"] },
    { art: "famille", title: "Famille", go: "Regroupement familial, actes de naissance, de mariage", start: ["famille"] },
    { art: "vehicule", title: "ANTS : papiers et véhicule", go: "Carte d'identité, passeport, permis (échange, perte), carte grise", start: ["identite"] },
    { art: "cv", title: "Mon CV", go: "Un CV clair, fait avec un conseiller", href: "#/chat?sujet=cv" },
    { art: "travail", title: "Emploi", go: "CV, lettre de motivation, inscription France Travail", start: ["emploi"] },
    { art: "logement", title: "Logement", go: "Demande de logement social", start: ["logement"] },
    { art: "sante", title: "Santé", go: "Complémentaire santé solidaire", start: ["social", "sante"] },
    { art: "retraite", title: "Retraite", go: "La demande, les papiers", start: ["social", "retraite"] },
    { art: "justice", title: "Justice", go: "Casier judiciaire, aide juridictionnelle", start: ["justice"] },
    { art: "entreprise", title: "Créer mon entreprise", go: "Micro-entreprise", start: ["entreprise"] },
    { art: "appel", title: "Je ne sais pas par où commencer", go: "Écrivez à un conseiller", href: "#/chat" },
  ];
  const STORY = [
    { h: "Mardi, 8 h. Une lettre officielle.", p: "La CAF, les impôts, la préfecture… Des mots compliqués, une date limite. Vous ne savez pas par où commencer. Ça arrive à tout le monde." },
    { h: "Vous écrivez à un conseiller.", p: "Depuis votre espace, vous posez votre question. Le conseiller lit votre situation et vous dit, simplement, ce qu'il faut faire." },
    { h: "Il s'occupe de votre démarche.", p: "Il vous dit quels papiers envoyer, vous les prenez en photo dans la conversation, et il fait le reste avec vous." },
    { h: "Puis la réponse arrive.", p: "C'est l'administration qui décide. Si sa réponse vous pose question, vous pouvez toujours nous écrire." },
  ];

  // « Qui sommes-nous » : le visiteur vit la difficulté, l'équipe apporte la solution
  const QUI = [
    { art: () => ART.souci(), lead: "Une lettre qu'on n'ose pas ouvrir. Un formulaire qu'on a recommencé trois fois. Un délai qui approche. Ce poids-là, on sait l'enlever : depuis 2008, c'est notre métier." },
    { art: () => ART.histoire[0](), k: "Depuis 2008", h: "Une équipe de Toulouse.", p: "Un vrai bureau, de vraies personnes. Plus de 15 ans à régler des dossiers CAF, d'impôts, de préfecture, de retraite… Votre situation, on l'a déjà rencontrée, et on sait comment la débloquer." },
    { art: () => ART.histoire[1](), h: "Avec nous, ça avance", list: [
      "On lit votre courrier avec vous et on vous l'explique simplement.",
      "On vous dit exactement quoi faire, dans quel ordre.",
      "On s'occupe de votre dossier et on le suit jusqu'au bout.",
      "Personne ne vous juge : ni pour un retard, ni pour une faute, ni pour votre langue.",
    ] },
    { art: () => ART.histoire[2](), k: "Aujourd'hui", h: "Partout en France.", p: "Vous écrivez depuis votre téléphone, un conseiller de l'équipe prend votre dossier en main. Et à Toulouse, notre porte reste ouverte." },
  ];

  el.innerHTML = `
  <section class="welcome" aria-labelledby="welcomeTitle">
    <div class="welcome-text">
      <h1 id="welcomeTitle">Le guichet qui prend le temps de vous répondre.</h1>
      <div class="welcome-actions">
        <a class="btn btn-light btn-lg" href="#guide" data-scroll-guide>Trouver ma démarche ${ico("arrow-down")}</a>
        <a class="welcome-call" href="#/chat">${ico("message-circle")} Écrire à un conseiller</a>
      </div>
    </div>
    <div class="welcome-scene">
      ${ART.guichet()}
      <span class="bubble bubble-1">Bonjour, je vous écoute.</span>
      <span class="bubble bubble-2">On regarde ensemble ?</span>
    </div>
  </section>

  <section class="section sit-section" aria-labelledby="sitTitle">
    <h2 id="sitTitle" class="home-h2">Comment pouvons-nous vous aider ?</h2>
    <p class="home-sub">Touchez votre situation : on vous emmène au bon endroit.</p>
    <ul class="sit-wall">
      ${SITUATIONS.map(x => `<li><a class="sit" href="${x.href || "#guide"}" ${x.start ? `data-start="${x.start.join("/")}"` : ""}>
        <span class="sit-art">${ART.sit[x.art]()}</span>
        <span class="sit-text"><strong>${esc(x.title)}</strong><span>${esc(x.go)}&nbsp;${ico("arrow-right")}</span></span></a></li>`).join("")}
    </ul>
  </section>

  <section class="section guide-section" aria-labelledby="guideTitle">
    <h2 id="guideTitle" class="home-h2">Trouvons votre démarche</h2>
    <p class="home-sub">Rien à écrire : touchez les cases, un conseiller s'occupe du reste.</p>
    <div class="guide card" id="guide" aria-live="polite"></div>
    <p class="guide-alt">Vous connaissez déjà votre démarche ? <a href="#/demarches">Voir toutes les démarches</a></p>
  </section>
  <p class="langs">${ico("languages")}<span>Écrivez dans votre langue : français, arabe, anglais ou espagnol. Votre conseiller lit votre message traduit en français, et sa réponse vous arrive traduite dans votre langue.</span></p>

  <section class="section" aria-labelledby="storyTitle">
    <h2 id="storyTitle" class="home-h2">Comment ça se passe, en vrai</h2>
    <ol class="story">
      ${STORY.map((x, i) => `<li class="story-step">
        <div class="story-text"><h3>${esc(x.h)}</h3><p>${esc(x.p)}</p></div>
        <div class="story-art">${ART.story[i]()}</div></li>`).join("")}
    </ol>
  </section>

  <section class="section histoire-section" aria-labelledby="histTitle">
    <h2 id="histTitle" class="home-h2">Qui sommes-nous</h2>
    <div class="histoire">
      ${QUI.map(x => `<div class="hist-step${x.lead ? " hist-ouverture" : ""}">
        <div class="hist-art">${x.art()}</div>
        <div class="hist-text">${x.lead ? `<p class="hist-lead">${esc(x.lead)}</p>` : ""}${x.k ? `<span class="hist-kicker">${esc(x.k)}</span>` : ""}${x.h ? `<h3>${esc(x.h)}</h3>` : ""}${x.p ? `<p>${esc(x.p)}</p>` : ""}${x.list ? `<ul class="qui-list">${x.list.map(t => `<li>${ico("circle-check")}<span>${esc(t)}</span></li>`).join("")}</ul>` : ""}</div></div>`).join("")}
    </div>
    <div class="hist-fin">
      <p>Vous n'avez pas à tout porter seul : on s'en occupe avec vous.</p>
      <a class="btn btn-primary btn-lg" href="#/chat">${ico("message-circle")} Écrire à un conseiller</a>
    </div>
  </section>

  <section class="section">
    <div class="notice info">${ico("info")}<p><strong>En toute transparence :</strong> nous sommes une entreprise privée, non affiliée à l'administration. Les démarches peuvent aussi se faire gratuitement sur les sites officiels (caf.fr, impots.gouv.fr, ANEF, ANTS…).</p></div>
  </section>`;

  el.querySelectorAll("[data-scroll-guide]").forEach(a => a.onclick = (e) => { e.preventDefault(); scrollToBlock(el.querySelector("#guide")); el.querySelector("#guide .tile")?.focus({ preventScroll: true }); });
  el.querySelectorAll("[data-start]").forEach(a => a.onclick = (e) => {
    e.preventDefault();
    const [cat, sub] = a.dataset.start.split("/");
    const c = catOf(cat);
    Object.assign(g, { cat, sub: null, dem: null, a: {} });
    // Même historique que si la personne avait touché les cases elle-même
    if (sub) { Object.assign(g, { sub, step: "sub", hist: ["cat"] }); afterSub(); }
    else if (c.subs.length === 1) { Object.assign(g, { sub: c.subs[0].id, step: "cat", hist: [] }); afterSub(); }
    else { Object.assign(g, { step: "sub", hist: ["cat"] }); draw(true); }
  });
  draw(false);
};

/* ---------------- Catalogue : catégories › sous-catégories ---------------- */
Views.demarches = (el, [cat, sub], query) => {
  const c = catOf(cat), s = subOf(c, sub);
  let q = query.get("q") || "";
  const here = (cid, sid) => (cid === (c?.id || null) && (sid || null) === (s?.id || null)) ? ' aria-current="page"' : "";
  const count = (cid, sid) => DEMARCHES.filter(d => (!cid || d.cat === cid) && (!sid || d.sub === sid)).length;

  const tree = `<nav class="cat-tree" aria-label="Catégories">
    <a class="tree-all" href="#/demarches"${here(null, null)}>${ico("layout-list")} Toutes les démarches <span class="n">${DEMARCHES.length}</span></a>
    ${CATEGORIES.map(k => `<a class="tree-cat" href="#/demarches/${k.id}"${here(k.id, null)}>${ico(k.icon)} ${esc(k.label)} <span class="n">${count(k.id)}</span></a>
      ${c?.id === k.id ? `<ul>${k.subs.map(x => `<li><a href="#/demarches/${k.id}/${x.id}"${here(k.id, x.id)}>${esc(x.label)} <span class="n">${count(k.id, x.id)}</span></a></li>`).join("")}</ul>` : ""}`).join("")}
  </nav>`;
  const chips = `<nav class="cat-chips" aria-label="Catégories">
      <a class="chip" href="#/demarches"${here(null, null)}>Toutes</a>
      ${CATEGORIES.map(k => `<a class="chip" href="#/demarches/${k.id}"${c?.id === k.id ? ' aria-current="page"' : ""}>${esc(k.label)}</a>`).join("")}
    </nav>
    ${c ? `<nav class="cat-chips subs" aria-label="Sous-catégories">
      <a class="chip" href="#/demarches/${c.id}"${here(c.id, null)}>Tout « ${esc(c.label)} »</a>
      ${c.subs.map(x => `<a class="chip" href="#/demarches/${c.id}/${x.id}"${here(c.id, x.id)}>${esc(x.label)}</a>`).join("")}</nav>` : ""}`;

  const crumbs = c ? `<a href="#/demarches">Démarches</a> › ${s ? `<a href="#/demarches/${c.id}">${esc(c.label)}</a> › ${esc(s.label)}` : esc(c.label)}` : "";
  el.innerHTML = pageHead({ title: s ? esc(s.label) : c ? esc(c.label) : "Toutes les démarches", sub: s ? `${plural(count(c.id, s.id), "démarche", "démarches")} · ${esc(c.label)}` : c ? esc(c.desc) : "Choisissez votre démarche : un conseiller la fait avec vous.", crumbs }) + `
    <div class="catalog">
      ${tree}
      <div>
        ${chips}
        <div class="search-box catalog-search" style="margin:0 0 6px">${ico("search")}<label for="q" class="sr-only">Rechercher une démarche</label>
          <input id="q" placeholder="Rechercher une démarche : impôts, RSA, carte grise…" value="${esc(q)}" autocomplete="off"></div>
        <div id="list" aria-live="polite"></div>
      </div>
    </div>`;

  const render = () => {
    const nq = norm(q.trim());
    // Une recherche porte sur toutes les catégories ; sinon on reste dans la catégorie choisie
    const scope = nq ? DEMARCHES : DEMARCHES.filter(d => (!c || d.cat === c.id) && (!s || d.sub === s.id));
    const found = scope.filter(d => !nq || norm(d.title + " " + d.summary + " " + d.cerfa.map(f => f.num + " " + f.label).join(" ")).includes(nq));
    const groups = [];
    for (const k of CATEGORIES) for (const x of k.subs) {
      const ds = found.filter(d => d.cat === k.id && d.sub === x.id);
      if (ds.length) groups.push({ k, x, ds });
    }
    if (!c && !nq && matchMedia("(max-width: 900px)").matches) {
      el.querySelector("#list").innerHTML = `<div class="tiles" style="margin-top:14px">${CATEGORIES.map(k => `<a class="tile" href="#/demarches/${k.id}">
        <span class="tile-ico">${ico(k.icon)}</span><span class="tile-text"><strong>${esc(k.label)}</strong><span>${esc(k.desc)}</span></span>${ico("chevron-right")}</a>`).join("")}</div>`;
      return;
    }
    const label = (g) => c && !nq ? esc(g.x.label) : `${esc(g.k.label)} ${ico("chevron-right")} ${esc(g.x.label)}`;
    el.querySelector("#list").innerHTML = (nq ? `<p class="muted small" style="margin:14px 0 0">${plural(found.length, "résultat", "résultats")} pour « ${esc(q)} » dans toutes les catégories.</p>` : "") +
      (groups.length ? groups.map(g => `<section class="dem-group"><h3>${label(g)}</h3><ul class="dem-list">${g.ds.map(demRow).join("")}</ul></section>`).join("")
      : `<div class="card empty" style="margin-top:18px">Aucune démarche ne correspond à « ${esc(q)} ».<br>Nos conseillers traitent aussi les démarches qui ne sont pas listées.<br><br><a class="btn btn-primary" href="#/rdv">${ico("phone")} Être appelé par un conseiller</a></div>`);
  };
  el.querySelector("#q").oninput = (e) => { q = e.target.value; render(); };
  render();
};

/* ---------------- Fiche démarche ---------------- */
Views.demarche = (el, [id]) => {
  const d = demOf(id);
  if (!d) return Views.notFound(el);
  const c = catOf(d.cat), s = subOf(c, d.sub);
  const pv = Store.demPrice(d, "verif"), pc = Store.demPrice(d, "complet");
  el.innerHTML = `
    <header class="dem-head">
      <nav class="crumbs" aria-label="Fil d'Ariane"><a href="#/demarches">Démarches</a> ${ico("chevron-right")} <a href="#/demarches/${c.id}">${esc(c.label)}</a>${s ? ` ${ico("chevron-right")} <a href="#/demarches/${c.id}/${s.id}">${esc(s.label)}</a>` : ""}</nav>
      <h1>${esc(d.title)}</h1>
      <p class="lead">${esc(d.summary)}</p>
      <div class="meta"><span>${ico("clock")} Délai indicatif : ${esc(d.delay)}</span>${d.feeNote ? `<span>${ico("receipt")} ${esc(d.feeNote)}</span>` : ""}</div>
    </header>
    <div class="dem-layout">
      <div class="stack"><section class="card">${faireBox(d, false)}</section></div>
      <aside class="dem-aside" aria-label="Autres possibilités">
        ${PAID_OFFERS && pv > 0 ? offerCard("verif", pv, "btn-ghost", "Faire vérifier mon dossier") : ""}
        ${PAID_OFFERS && pc > 0 ? offerCard("complet", pc, "btn-primary", "Confier mon dossier", true) : ""}
      </aside>
    </div>`;

  el.querySelectorAll("[data-f]").forEach(b => b.onclick = () => {
    const f = b.dataset.f;
    Store.addToCart({ kind: "demarche", ref: d.id, formula: f, title: `${d.title} – ${FORMULAS[f].label}`, price: Store.demPrice(d, f) });
    toast("Ajouté au panier");
    location.hash = "#/panier";
  });
};

/* ---------------- Outils gratuits ---------------- */
Views.outils = (el, [tool]) => {
  const tools = [
    { id: "annuaire", label: "Annuaire des administrations", icon: "map-pin", desc: "Adresse, téléphone et horaires d'une mairie, préfecture, CAF, CPAM…" },
    { id: "cv", label: "Générateur de CV", icon: "file-user", desc: "Un CV propre et imprimable en quelques minutes." },
    { id: "delais", label: "Rappel de renouvellement", icon: "alarm-clock", desc: "Quand déposer la demande de renouvellement de votre titre." },
  ];
  const t = tools.find(x => x.id === tool);
  if (!t) {
    el.innerHTML = pageHead({ title: "Outils gratuits", sub: "Sans inscription, sans frais.", c: "social", tab: ico("wrench") + " Outils" }) +
      `<div class="page-body"><div class="tool-list">${tools.map(x => `<a class="card" href="#/outils/${x.id}">${ico(x.icon)}<span><h3>${x.label}</h3><span class="muted small">${x.desc}</span></span></a>`).join("")}
      <a class="card" href="#/courrier">${ico("mail")}<span><h3>Modèles de courriers</h3><span class="muted small">Rédigez votre lettre et imprimez-la gratuitement.</span></span></a></div></div>`;
    return;
  }
  el.innerHTML = pageHead({ title: t.label, sub: t.desc, c: "social", tab: ico(t.icon) + " Outil gratuit", crumbs: `<a href="#/outils">Outils gratuits</a> › ${t.label}` }) + `<div class="page-body" id="tool"></div>`;
  const box = el.querySelector("#tool");
  ({ annuaire: toolAnnuaire, cerfa: toolCerfa, cv: toolCV, delais: toolDelais })[tool](box);
};

function toolAnnuaire(box) {
  box.innerHTML = `<div class="sheet"><p class="muted">Données de l'annuaire officiel de l'administration (service-public.fr), mises à jour en continu.</p>
    <div class="grid-2">
      <div class="field"><label for="aType">Type d'administration</label><select id="aType">${RECIPIENT_TYPES.filter(r => r.id !== "autre").map(r => `<option value="${r.id}">${r.label}</option>`).join("")}</select></div>
      <div class="field"><label for="aCity">Ville ou code postal</label><input id="aCity" placeholder="Ex. : Toulouse, 31000"></div>
    </div><button class="btn btn-primary" id="aGo">${ico("search")} Rechercher</button>
    <div id="aRes" style="margin-top:16px" aria-live="polite"></div></div>`;
  const go = async () => {
    const res = box.querySelector("#aRes");
    res.innerHTML = `<p class="muted">Recherche dans l'annuaire officiel…</p>`;
    try {
      const list = await Annuaire.search(box.querySelector("#aType").value, box.querySelector("#aCity").value);
      res.innerHTML = list.length ? (list.proche ? `<p class="notice info small">${ico("info")} Pas de bureau dans ce département : voici les plus proches, dans la région.</p>` : "") + list.map(o => `<div style="padding:14px 0;border-top:1px solid var(--rule)">
        <strong>${esc(o.nom)}</strong><br><span class="small">${esc(o.adresseTxt)}</span><div class="annu-box">${Annuaire.sourcesHtml(o)}</div>
        ${o.tel ? `<br><span class="small muted">${ico("phone")} ${esc(o.tel)}</span>` : ""}${o.email ? `<br><span class="small muted">${ico("at-sign")} ${esc(o.email)}</span>` : ""}
        <div class="btn-row" style="margin-top:8px"><a class="btn btn-ghost btn-sm" href="#/courrier?dest=${encodeURIComponent(o.id)}">${ico("mail")} Écrire à ce service</a>
        ${o.url ? `<a class="btn btn-ghost btn-sm" href="${esc(o.url)}" target="_blank" rel="noopener">${ico("external-link")} Fiche complète</a>` : ""}</div></div>`).join("")
        : `<p class="muted">Aucun résultat. Vérifiez la ville saisie.</p>`;
      Annuaire.cache(list);
    } catch (e) { res.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  };
  box.querySelector("#aGo").onclick = go;
  box.querySelector("#aCity").onkeydown = (e) => { if (e.key === "Enter") go(); };
}

/* Liens d'un CERFA : page officielle (toujours) + PDF direct (si service-public le propose) */
function cerfaLiens(num) {
  const n = String(num).match(/\d{4,5}/)?.[0];
  const L = typeof CERFAS !== "undefined" && n ? CERFAS : [];
  const c = L.find(x => x.n.startsWith(n)) || L.find(x => x.n.includes("(" + n + ")")) || L.find(x => x.n.includes("(" + n)) || null;
  return c ? { fiche: "https://www.service-public.gouv.fr/particuliers/vosdroits/" + c.r, pdf: c.pdf ? "https://www.formulaires.service-public.gouv.fr/gf/cerfa_" + c.pdf + ".do" : null, cerfa: c } : null;
}
function cerfaBoutons(num) {
  const l = cerfaLiens(num);
  if (!l) return `<span class="small muted">Pas de formulaire papier : démarche en ligne</span>`;
  return `<span class="cerfa-btns">${l.pdf ? `<a class="btn btn-sm" target="_blank" rel="noopener" href="${l.pdf}">${ico("download")} PDF</a>` : ""}
    <a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="${l.fiche}">${ico("external-link")} Page officielle</a></span>`;
}

function toolCerfa(box) {
  const list = typeof CERFAS !== "undefined" ? CERFAS : [];
  const ORDRE = ["sejour", "identite", "etatcivil", "caf", "vehicule", "impots", "sante", "retraite", "justice", "travail", "urbanisme", "association", "autre"];
  const cats = (typeof CERFA_CATS !== "undefined" ? CERFA_CATS : []).slice().sort((a, b) => ORDRE.indexOf(a.id) - ORDRE.indexOf(b.id));
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  box.innerHTML = `<div class="sheet">
    <div class="field" style="max-width:520px"><label for="cq">Numéro ou mot-clé</label><input id="cq" type="search" placeholder="ex. 13750, carte grise, naturalisation"></div>
    <p class="small muted" style="margin:0 0 12px">${list.length} formulaires officiels. « PDF » télécharge le formulaire ; « Page officielle » ouvre sa page sur service-public (notice, version en ligne).</p>
    <div id="ct"></div></div>`;
  const render = (q) => {
    // mots de tous les jours -> mots des titres officiels
    const SYN = { "carte grise": "immatriculation", "cni": "carte d'identite", "apl": "logement", "chomage": "emploi", "mutuelle": "complementaire sante", "hlm": "logement social", "acte de naissance": "etat civil", "papiers": "titre de sejour", "impot": "revenus" };
    const nq = norm(q || "").trim();
    const alt = Object.entries(SYN).find(([k]) => nq.includes(k))?.[1];
    const found = list.filter(c => { if (!nq) return true; const h = norm(c.n + " " + c.t + " " + (cats.find(k => k.id === c.c)?.label || "")); return h.includes(nq) || (alt && h.includes(alt)); });
    box.querySelector("#ct").innerHTML = found.length ? cats.map(k => {
      const rows = found.filter(c => c.c === k.id);
      return rows.length ? `<h3 class="cerfa-cat">${ico(k.icon)} ${esc(k.label)}</h3><ul class="cerfa-list">${rows.map(c => `<li class="cerfa-item">
        <div><strong>CERFA ${esc(c.n)}</strong><span>${esc(c.t)}</span></div>${cerfaBoutons(c.n)}</li>`).join("")}</ul>` : "";
    }).join("") : `<p class="muted">Aucun formulaire trouvé. Essayez un autre mot, ou cherchez sur <a href="https://www.service-public.gouv.fr/particuliers/recherche?keyword=${encodeURIComponent(q)}" target="_blank" rel="noopener">service-public.gouv.fr</a>.</p>`;
    if (window.lucide) lucide.createIcons();
  };
  box.querySelector("#cq").oninput = (e) => render(e.target.value);
  render();
}

function toolCV(box, query) {
  // Côté conseiller, on ne met pas son propre nom dans le CV du client
  const me = ESPACE === "conseiller" ? {} : (Store.me() || {});
  const formId = query?.get?.("form");
  box.innerHTML = `<div class="detail">
    <div class="sheet">
      ${formId ? `<div class="cv-from" id="cvFrom">${ico("loader")} Chargement des réponses du client…</div>` : ""}
      <div class="grid-2">
        <div class="field"><label for="cvName">Prénom et nom</label><input id="cvName" value="${esc(me.name || "")}"></div>
        <div class="field"><label for="cvTitle">Poste recherché</label><input id="cvTitle" placeholder="Ex. : Agent de sécurité"></div>
        <div class="field"><label for="cvPhone">Téléphone</label><input id="cvPhone" value="${esc(me.phone || "")}"></div>
        <div class="field"><label for="cvMail">E-mail</label><input id="cvMail" value="${esc(me.email || "")}"></div>
      </div>
      <div class="field"><label for="cvCity">Ville</label><input id="cvCity"></div>
      <div class="field"><label for="cvProfile">Profil (2-3 phrases)</label><textarea id="cvProfile" style="min-height:70px"></textarea></div>
      <div class="field"><label for="cvExp">Expériences (une par ligne : dates – poste – entreprise)</label><textarea id="cvExp" placeholder="2022–2024 – Préparateur de commandes – Entreprise X"></textarea></div>
      <div class="field"><label for="cvEdu">Formation (une par ligne)</label><textarea id="cvEdu" style="min-height:70px"></textarea></div>
      <div class="grid-2">
        <div class="field"><label for="cvSkills">Compétences (séparées par des virgules)</label><input id="cvSkills"></div>
        <div class="field"><label for="cvLang">Langues</label><input id="cvLang" placeholder="Français (courant), Arabe (natif)"></div>
        <div class="field"><label for="cvPermis">Permis de conduire</label><input id="cvPermis" placeholder="Permis B, véhicule personnel"></div>
        <div class="field"><label for="cvLoisirs">Centres d'intérêt</label><input id="cvLoisirs" placeholder="Football, cuisine, bénévolat"></div>
      </div>
      <div class="btn-row"><button class="btn btn-ghost" onclick="window.print()">${ico("printer")} Imprimer / PDF</button>
      ${ESPACE === "conseiller" ? "" : PAID_OFFERS ? `<button class="btn btn-primary" id="cvPro">Faire relire par un conseiller · ${euro(Store.demPrice(demOf("cv"), "verif"))}</button>` : `<a class="btn btn-primary" href="#/chat?sujet=cv">${ico("message-circle")} Une question ? Écrire à un conseiller</a>`}</div>
    </div>
    <div class="printable sheet" id="cvOut" style="font-size:15px"></div></div>`;
  const v = (id) => esc(box.querySelector("#" + id).value);
  const lines = (id) => box.querySelector("#" + id).value.split("\n").filter(Boolean).map(l => `<li>${esc(l)}</li>`).join("");
  const render = () => {
    box.querySelector("#cvOut").innerHTML = `
      <h2 style="margin:0">${v("cvName") || "Prénom Nom"}</h2>
      <div style="font-weight:700">${v("cvTitle")}</div>
      <div class="muted small">${[v("cvPhone"), v("cvMail"), v("cvCity")].filter(Boolean).join(" · ")}</div>
      ${v("cvProfile") ? `<p style="margin-top:12px">${v("cvProfile")}</p>` : ""}
      <h3 style="border-bottom:2px solid var(--ink);margin-top:18px;padding-bottom:4px">Expérience</h3><ul>${lines("cvExp") || "<li class='muted'>—</li>"}</ul>
      <h3 style="border-bottom:2px solid var(--ink);padding-bottom:4px">Formation</h3><ul>${lines("cvEdu") || "<li class='muted'>—</li>"}</ul>
      <h3 style="border-bottom:2px solid var(--ink);padding-bottom:4px">Compétences</h3><p>${v("cvSkills") || "—"}</p>
      <h3 style="border-bottom:2px solid var(--ink);padding-bottom:4px">Langues</h3><p>${v("cvLang") || "—"}</p>
      ${v("cvPermis") ? `<h3 style="border-bottom:2px solid var(--ink);padding-bottom:4px">Permis</h3><p>${v("cvPermis")}</p>` : ""}
      ${v("cvLoisirs") ? `<h3 style="border-bottom:2px solid var(--ink);padding-bottom:4px">Centres d'intérêt</h3><p>${v("cvLoisirs")}</p>` : ""}`;
  };
  box.querySelectorAll("input,textarea").forEach(i => i.oninput = render);
  if (box.querySelector("#cvPro")) box.querySelector("#cvPro").onclick = () => {
    const d = demOf("cv");
    Store.addToCart({ kind: "demarche", ref: "cv", formula: "verif", title: "CV – relecture par un conseiller", price: Store.demPrice(d, "verif") });
    toast("Ajouté au panier"); location.hash = "#/panier";
  };
  render();
  // Réponses du formulaire CV envoyé au client : on remplit les cases
  if (formId && typeof CvForm !== "undefined") CvForm.load(formId).then(f => {
    const info = box.querySelector("#cvFrom");
    if (!f || f.status !== "rempli") { info.innerHTML = `${ico("clock")} Le client n'a pas encore rempli son formulaire.`; if (window.lucide) lucide.createIcons(); return; }
    const vals = CvForm.toCV(f.data);
    for (const [k, val] of Object.entries(vals)) { const i = box.querySelector("#" + k); if (i && val) i.value = val; }
    info.innerHTML = `${ico("circle-check")} Cases remplies avec les réponses du client. Relisez, corrigez, puis imprimez ou enregistrez en PDF.${vals.autre ? `<br><strong>Message du client :</strong> ${esc(vals.autre)}` : ""}`;
    render(); if (window.lucide) lucide.createIcons();
  }).catch(() => { const info = box.querySelector("#cvFrom"); if (info) info.textContent = "Réponses du client introuvables."; });
}

function toolDelais(box) {
  box.innerHTML = `<div class="sheet" style="max-width:640px">
    <div class="field"><label for="dExp">Date d'expiration de votre titre de séjour</label><input type="date" id="dExp"></div>
    <div id="dOut" aria-live="polite"></div></div>`;
  box.querySelector("#dExp").onchange = (e) => {
    const exp = new Date(e.target.value); if (isNaN(exp)) return;
    const start = new Date(exp); start.setMonth(start.getMonth() - 4);
    const end = new Date(exp); end.setMonth(end.getMonth() - 2);
    const days = Math.ceil((exp - new Date()) / 864e5);
    const late = new Date() > end;
    box.querySelector("#dOut").innerHTML = `<div class="notice ${late ? "" : "ok"}">${ico(late ? "triangle-alert" : "calendar-check")}<p>
      Déposez votre demande de renouvellement entre le <strong>${fdate(start)}</strong> et le <strong>${fdate(end)}</strong>.<br>
      ${days > 0 ? `Votre titre expire dans <strong>${days} jours</strong>.` : "<strong>Votre titre est expiré.</strong>"}
      ${late ? `<br><br>Le délai conseillé est dépassé : agissez vite. <a href="#/demarche/renouvellement">Voir la démarche</a> · <a href="#/chat?sujet=renouvellement">Écrire à un conseiller</a>` : ""}</p>
    </div>`;
  };
}

/* ---------------- Tarifs ---------------- */
Views.tarifs = (el) => {
  el.innerHTML = pageHead({ title: "Tarifs", sub: "Prix TTC. Les taxes et timbres fiscaux sont dus à l'État et ne sont pas inclus.", c: "sejour", tab: ico("tag") + " Tarifs" }) + `
  <div class="page-body">
  <section class="section" style="margin-top:0">
    <h2>Quelle aide choisir ?</h2>
    <div class="card table-wrap compare" style="padding:0"><table class="stack-table">
      <thead><tr><th>Qui fait quoi</th><th>Gratuit</th><th>${FORMULAS.verif.label}</th><th>${FORMULAS.complet.label}</th></tr></thead>
      <tbody>
        <tr><td>Liste des pièces, formulaires et lien officiel</td><td data-l="Gratuit">${ico("check")}<span class="sr-only">Oui</span></td><td data-l="${FORMULAS.verif.label}">${ico("check")}<span class="sr-only">Oui</span></td><td data-l="${FORMULAS.complet.label}">${ico("check")}<span class="sr-only">Oui</span></td></tr>
        <tr><td>Préparer le dossier (pièces et formulaires)</td><td data-l="Gratuit">Vous</td><td data-l="${FORMULAS.verif.label}">Vous</td><td data-l="${FORMULAS.complet.label}"><strong>Le conseiller</strong> remplit les formulaires</td></tr>
        <tr><td>Vérifier que le dossier correspond à votre situation</td><td data-l="Gratuit"><span class="muted" aria-label="Non">—</span></td><td data-l="${FORMULAS.verif.label}">${ico("check")}<span class="sr-only">Oui</span> puis appel pour vous dire quoi corriger</td><td data-l="${FORMULAS.complet.label}">${ico("check")}<span class="sr-only">Oui</span></td></tr>
        <tr><td>Déposer la demande</td><td data-l="Gratuit">Vous</td><td data-l="${FORMULAS.verif.label}">Vous</td><td data-l="${FORMULAS.complet.label}"><strong>Le conseiller</strong></td></tr>
        <tr><td>Suivre le dossier jusqu'à la décision</td><td data-l="Gratuit"><span class="muted" aria-label="Non">—</span></td><td data-l="${FORMULAS.verif.label}"><span class="muted" aria-label="Non">—</span></td><td data-l="${FORMULAS.complet.label}">${ico("check")}<span class="sr-only">Oui</span></td></tr>
      </tbody></table></div>
    <p class="small muted" style="margin-top:10px">${FORMULAS.verif.note}</p>
  </section>
  <h2 class="section">Prix par démarche</h2>
  <p class="small muted">La liste des pièces à fournir est toujours gratuite.</p>
  <div class="sheet table-wrap" style="padding:0"><table class="stack-table">
    <thead><tr><th>Démarche</th><th>Liste des pièces</th><th>${FORMULAS.verif.label}</th><th>${FORMULAS.complet.label}</th></tr></thead>
    <tbody>${CATEGORIES.map(c => {
      const ds = DEMARCHES.filter(d => d.cat === c.id); if (!ds.length) return "";
      return `<tr class="cat-row" data-c="${c.id}"><td colspan="4">${ico(c.icon)} ${esc(c.label)}</td></tr>` +
        ds.map(d => `<tr><td><a href="#/demarche/${d.id}">${esc(d.title)}</a></td><td data-l="Liste des pièces">Gratuit</td><td data-l="${FORMULAS.verif.label}">${Store.demPrice(d, "verif") ? euro(Store.demPrice(d, "verif")) : "—"}</td><td data-l="${FORMULAS.complet.label}"><strong>${euro(Store.demPrice(d, "complet"))}</strong></td></tr>`).join("");
    }).join("")}</tbody></table></div>
  <div class="grid-2 section">
    <div class="sheet"><h2>Courriers</h2><table><tbody><tr><td>Rédiger moi-même avec nos modèles<br><span class="small muted">Vous imprimez et envoyez la lettre vous-même.</span></td><td><strong>Gratuit</strong></td></tr><tr><td>${LETTER_SERVICE.label}<br><span class="small muted">Questionnaire en ligne, lettre écrite par un conseiller, envoi par e-mail compris.</span></td><td><strong>${priceOr(Store.letterServicePrice())}</strong></td></tr>${Object.entries(LETTER_TARIFS).filter(([, t]) => t.postal).map(([k, t]) => `<tr><td>Envoi : ${t.label.toLowerCase()}</td><td><strong>${priceOr(Store.letterPrice(k))}</strong> + tarif La Poste</td></tr>`).join("")}</tbody></table>
      <p class="small muted" style="margin-top:10px">Les envois par courrier ne concernent que les lettres rédigées par un conseiller. Tarif La Poste en vigueur le jour de l'envoi.</p></div>
    <div class="sheet"><h2>Rendez-vous conseiller</h2><table><tbody>${RDV_DURATIONS.map(r => `<tr><td>${r.label}</td><td><strong>${euro(Store.rdvPrice(r.id))}</strong></td></tr>`).join("")}</tbody></table></div>
  </div></div>`;
};

/* ---------------- Entreprises ---------------- */
Views.entreprises = (el) => {
  el.innerHTML = pageHead({ title: "Les mêmes services, en forfait", sub: "Démarches, courriers, rendez-vous téléphonique : les entreprises ont exactement les mêmes services que les particuliers, avec des forfaits adaptés.", c: "entreprise", tab: ico("building-2") + " Entreprises" }) + `
  <div class="page-body">
  <div class="grid-3">${PLANS_B2B.map((p) => `<div class="price-tag">
    <h3 style="margin:0">${p.name}</h3>
    <p class="muted">${p.price ? `${euro(p.price)}${p.period}` : "Tarif à définir"}</p>
    <ul class="ticks">${p.features.map(f => `<li>${ico("check")}<span>${f}</span></li>`).join("")}</ul>
    ${p.price ? `<button class="btn btn-primary" style="width:100%" data-p="${p.id}">Souscrire</button>` : `<button class="btn btn-ghost" style="width:100%" onclick="document.getElementById('devisForm').scrollIntoView({behavior:'smooth'})">Demander un devis</button>`}</div>`).join("")}</div>
  <div class="sheet section" style="max-width:760px" id="devisForm"><h2>Demande de devis</h2>
    <form id="fDevis"><div class="grid-2">
      <div class="field"><label for="dv1">Raison sociale</label><input id="dv1" required name="company"></div>
      <div class="field"><label for="dv2">SIRET</label><input id="dv2" name="siret" inputmode="numeric"></div>
      <div class="field"><label for="dv3">Contact</label><input id="dv3" required name="name"></div>
      <div class="field"><label for="dv4">E-mail</label><input id="dv4" required type="email" name="email"></div></div>
      <div class="field"><label for="dv5">Votre besoin</label><textarea id="dv5" name="need"></textarea></div>
      <button class="btn btn-primary">${ico("send")} Envoyer la demande</button></form></div></div>`;
  el.querySelectorAll("[data-p]").forEach(b => b.onclick = () => {
    const p = PLANS_B2B.find(x => x.id === b.dataset.p);
    Store.addToCart({ kind: "abonnement", ref: p.id, title: `Abonnement ${p.name} (1er mois)`, price: p.price });
    toast("Ajouté au panier"); location.hash = "#/panier";
  });
  el.querySelector("#fDevis").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), btn = e.target.querySelector("button");
    btn.disabled = true;
    const { error } = await sb.from("devis").insert({ company: f.company, siret: f.siret || null, name: f.name, email: f.email, need: f.need || null });
    btn.disabled = false;
    if (error) { console.error(error); return toast("La demande n'a pas pu être envoyée, réessayez"); }
    e.target.reset(); toast("Demande envoyée : nous vous recontactons");
  };
};

/* ---------------- Panier & paiement ---------------- */
Views.panier = (el) => {
  const cart = Store.s.cart, me = Store.me();
  const head = pageHead({ title: "Panier", c: "famille", tab: ico("shopping-bag") + " Panier" });
  if (!cart.length) { el.innerHTML = head + `<div class="page-body"><div class="sheet empty">Votre panier est vide.<br><br><a class="btn btn-primary" href="#/demarches">Voir les démarches</a></div></div>`; return; }
  el.innerHTML = head + `<div class="page-body"><div class="detail">
    <div class="sheet table-wrap" style="padding:0"><table><thead><tr><th>Prestation</th><th>Prix</th><th></th></tr></thead><tbody>
      ${cart.map(i => `<tr><td>${esc(i.title)}${i.detail ? `<br><span class="muted small">${esc(i.detail)}</span>` : ""}</td><td>${euro(i.price)}</td><td><button class="btn btn-danger btn-sm" data-rm="${i.id}">${ico("x")} Retirer</button></td></tr>`).join("")}
      <tr class="total-row"><td>Total TTC</td><td colspan="2">${euro(Store.cartTotal())}</td></tr></tbody></table></div>
    <div class="sheet"><h2>Paiement</h2>
      ${me ? `<p class="small">Connecté en tant que <strong>${esc(me.email)}</strong></p>${me.phone ? "" : `<div class="field"><label for="pPhone">Votre téléphone</label><input id="pPhone" type="tel" autocomplete="tel" inputmode="tel"><p class="small muted" style="margin:6px 0 0">Pour que votre conseiller puisse vous rappeler.</p></div>`}` : `<div class="notice" style="margin-bottom:16px">${ico("user-round")}<p>Pour payer et suivre vos dossiers, connectez-vous ou créez votre compte (validation par e-mail).</p></div>
        <div class="btn-row" style="margin-bottom:18px"><a class="btn btn-primary" href="#/compte?next=panier">Se connecter</a><a class="btn btn-ghost" href="#/compte/inscription?next=panier">Créer un compte</a></div>`}
      <div class="field"><label for="pMethod">Moyen de paiement</label><select id="pMethod"><option value="carte">Carte bancaire</option><option value="paypal">PayPal</option></select></div>
      <label class="check small"><input type="checkbox" id="pCgv"> <span>J'accepte les <a href="#/mentions">conditions générales de vente</a> et je sais que les démarches officielles peuvent être faites gratuitement sur les sites publics.</span></label>
      <label class="check small" style="margin-top:10px"><input type="checkbox" id="pRetract"> <span>Je demande que le service commence tout de suite et je renonce à mon droit de rétractation pour la partie déjà réalisée.</span></label>
      <button class="btn btn-primary" style="width:100%;margin-top:16px" id="pPay">${ico("lock")} Payer ${euro(Store.cartTotal())}</button>
      <p class="muted small" style="margin-top:10px">Démo : aucun paiement réel. En production, le paiement passe par Stripe.</p>
    </div></div></div>`;
  el.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { Store.removeFromCart(b.dataset.rm); Views.panier(el); });
  el.querySelector("#pPay").onclick = async (ev) => {
    if (!el.querySelector("#pCgv").checked) return toast("Cochez les conditions générales pour continuer");
    if (!Store.me()) return toast("Connectez-vous ou créez votre compte pour payer");
    const tel = el.querySelector("#pPhone");
    if (tel && Store.normPhone(tel.value).length < 9) { tel.focus(); return toast("Indiquez votre numéro de téléphone"); }
    const btn = ev.currentTarget; btn.disabled = true; btn.textContent = "Enregistrement…";
    let o;
    try { if (tel) await Store.updateMe({ phone: tel.value.trim() }); o = await Store.checkout(el.querySelector("#pMethod").value); }
    catch (e) { btn.disabled = false; btn.textContent = "Payer " + euro(Store.cartTotal()); return toast(e.message); }
    el.innerHTML = pageHead({ title: "Merci, c'est confirmé", sub: `Référence ${o.id.slice(0, 8).toUpperCase()} · ${euro(o.total)}` }) +
      `<div class="page-body"><div class="sheet" style="max-width:680px"><p>Un conseiller vous recontacte rapidement. Vous pouvez déjà déposer vos documents dans votre espace client.</p>
      <a class="btn btn-primary" href="#/compte">${ico("folder-open")} Ouvrir mon espace</a></div></div>`;
  };
};

/* ---------------- Mentions ---------------- */
Views.mentions = (el) => {
  el.innerHTML = pageHead({ title: "Mentions légales, CGV et confidentialité", c: "entreprise", tab: ico("scroll-text") + " Informations" }) + `<div class="page-body"><div class="sheet" style="max-width:860px">
  <div class="notice" style="margin-bottom:18px">${ico("triangle-alert")}<p>Modèle à compléter et à faire valider par un professionnel du droit avant la mise en ligne.</p></div>
  <h3>Éditeur</h3><p>${esc(BRAND.name)} – ${esc(BRAND.address)} – SIRET ${esc(BRAND.siret)} – ${esc(BRAND.email)}</p>
  <h3>Nature du service</h3><p>${esc(BRAND.name)} est une entreprise privée d'assistance administrative. Elle n'est ni un service public, ni mandatée par l'administration. Les démarches peuvent être accomplies gratuitement par l'usager sur les sites officiels. Le service ne constitue pas une consultation juridique au sens de la loi n° 71-1130 du 31 décembre 1971 ; pour toute question juridique, nous vous orientons vers un avocat.</p>
  <h3>Prix et paiement</h3><p>Prix TTC indiqués avant commande. Les taxes, timbres fiscaux et frais d'affranchissement non mentionnés restent à la charge du client.</p>
  <h3>Droit de rétractation</h3><p>Le client dispose de 14 jours pour se rétracter, sauf demande expresse d'exécution immédiate du service et renonciation pour la partie exécutée.</p>
  <h3>Données personnelles (RGPD)</h3><p>Les documents transmis (titres de séjour, actes d'état civil, casier judiciaire…) sont des données sensibles. Elles servent uniquement au traitement du dossier, sont hébergées en France ou dans l'UE, et sont supprimées au plus tard 12 mois après la clôture du dossier. Droits d'accès, de rectification et de suppression : ${esc(BRAND.email)}.</p>
  <h3>Médiation</h3><p>En cas de litige, le client peut recourir gratuitement à un médiateur de la consommation (à désigner).</p></div></div>`;
};

Views.notFound = (el) => { el.innerHTML = pageHead({ title: "Page introuvable", sub: "Cette page n'existe pas ou a été déplacée.", c: "logement", tab: ico("folder-x") + " Erreur" }) + `<div class="page-body"><div class="sheet"><a class="btn btn-primary" href="#/">Retour à l'accueil</a></div></div>`; };
