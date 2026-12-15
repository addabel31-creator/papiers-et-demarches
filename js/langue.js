/* =========================================================
   Langue du site client : français, arabe, anglais, espagnol.
   - Au tout premier passage, on propose les 4 langues.
   - Le choix est gardé sur le téléphone, et dans le compte du
     client (il sert aussi à traduire les messages du conseiller).
   - Chaque texte français affiché est remplacé par sa traduction
     (dictionnaire TRAD, js/trad.js) s'il en a une ; le reste n'est
     pas touché : CERFA, noms officiels, messages des clients.
   - L'espace conseiller et le dépôt en boutique restent en français.
   ========================================================= */
const I18n = (() => {
  const LANGS = {
    FR: { nom: "Français", html: "fr", locale: "fr-FR", dir: "ltr" },
    AR: { nom: "العربية", html: "ar", locale: "ar", dir: "rtl" },
    EN: { nom: "English", html: "en", locale: "en-GB", dir: "ltr" },
    ES: { nom: "Español", html: "es", locale: "es-ES", dir: "ltr" },
  };
  const KEY = "pd_lang";
  // Seulement le site des clients (pas l'espace conseiller, ni la page de dépôt en boutique)
  const actif = (typeof ESPACE === "undefined" || ESPACE === "client") && !/\/depot\//.test(location.pathname);
  let lang = "FR", choisie = false;
  try { const l = localStorage.getItem(KEY); if (actif && LANGS[l]) { lang = l; choisie = true; } } catch {}

  const norm = (s) => s.replace(/\s+/g, " ").trim();
  const dict = () => (typeof TRAD !== "undefined" && TRAD[lang]) || null;
  const motifs = () => (typeof TRAD_MOTIFS !== "undefined" && TRAD_MOTIFS[lang]) || [];

  /* Traduction d'un texte français (sinon : le texte tel quel) */
  function t(fr) {
    if (lang === "FR" || fr == null) return fr;
    const k = norm(String(fr)); if (!k) return fr;
    const d = dict(); if (d && Object.prototype.hasOwnProperty.call(d, k)) return d[k];
    for (const [re, f] of motifs()) { const m = k.match(re); if (m) return typeof f === "function" ? f(...m.slice(1)) : f; }
    return null;
  }
  const tr = (fr) => t(fr) ?? fr;

  /* ---- Traduire la page (et tout ce qui s'y ajoute) ---- */
  const SKIP = "script, style, textarea, code, pre, [translate=no], .notranslate";
  const SKIP_ATTR = "script, style, code, pre, [translate=no], .notranslate"; // un champ de saisie garde son texte, mais son aide se traduit
  const ATTRS = ["placeholder", "aria-label", "title", "alt"];
  const ORIG = new WeakMap(); // nœud texte → texte français d'origine

  function texte(n) {
    if (!n.parentElement || n.parentElement.closest(SKIP)) return;
    let fr = ORIG.get(n);
    if (fr == null || (n.__pdTr !== n.nodeValue)) { fr = n.nodeValue; ORIG.set(n, fr); } // contenu changé par le site
    const k = norm(fr);
    if (!k || !/\p{L}/u.test(k)) return;
    const out = lang === "FR" ? null : t(k);
    const val = out == null ? fr : fr.match(/^\s*/)[0] + out + fr.match(/\s*$/)[0];
    if (n.nodeValue !== val) n.nodeValue = val;
    n.__pdTr = n.nodeValue;
  }
  function attributs(el) {
    if (el.closest(SKIP_ATTR)) return;
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const da = "data-fr-" + a;
      const cur = el.getAttribute(a);
      if (!el.hasAttribute(da) || el.__pdA?.[a] !== cur) el.setAttribute(da, cur); // nouvelle valeur posée par le site
      const fr = el.getAttribute(da), out = lang === "FR" ? null : t(fr);
      const val = out == null ? fr : out;
      if (cur !== val) el.setAttribute(a, val);
      (el.__pdA ||= {})[a] = val;
    }
  }
  function traduire(root) {
    if (!actif || !root) return;
    if (root.nodeType === 3) return texte(root);
    if (root.nodeType !== 1) return;
    attributs(root);
    root.querySelectorAll("[placeholder], [aria-label], [title], img[alt]").forEach(attributs);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) texte(n);
  }
  let obs = null;
  function observer() {
    if (!actif || obs) return;
    obs = new MutationObserver((list) => {
      if (lang === "FR") return;
      for (const m of list) {
        if (m.type === "characterData") { if (m.target.__pdTr !== m.target.nodeValue) texte(m.target); }
        else if (m.type === "attributes") { if (ATTRS.includes(m.attributeName)) attributs(m.target); }
        else m.addedNodes.forEach(traduire);
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  /* ---- Appliquer une langue ---- */
  function appliquer() {
    const L = LANGS[lang];
    document.documentElement.lang = L.html;
    document.documentElement.dir = L.dir;
    document.documentElement.classList.toggle("rtl", L.dir === "rtl");
    document.title = tr("Papiers & Démarches – Accompagnement administratif");
    traduire(document.body);
    const b = document.getElementById("langBtn"); if (b) b.querySelector("span").textContent = lang;
  }
  function set(l, { compte = true } = {}) {
    if (!LANGS[l]) return;
    lang = l; choisie = true;
    try { localStorage.setItem(KEY, l); } catch {}
    appliquer();
    // Le compte du client garde la même langue (traduction des messages du conseiller)
    if (compte && typeof Store !== "undefined" && Store.s?.user && Store.me()?.role === "client" && Store.me()?.lang !== l)
      Store.updateMe({ lang: l }).catch(() => {});
  }
  /* À la connexion : la langue choisie sur ce téléphone va dans le compte ; sinon on reprend celle du compte */
  function syncCompte(me, brut) {
    if (!actif || !me || me.role !== "client") return;
    // Le compte enregistre le français comme « vide » : on compare donc vide = FR (sinon boucle sans fin)
    if (choisie && (brut || "FR") !== lang) Store.updateMe({ lang }).catch(() => {});
    else if (!choisie && brut && LANGS[brut]) set(brut, { compte: false });
  }

  /* ---- Fenêtre « Choisissez votre langue » ---- */
  function choisir() {
    document.querySelector(".lang-dialog")?.remove();
    const d = document.createElement("dialog");
    d.className = "lang-dialog"; d.setAttribute("translate", "no");
    d.innerHTML = `<p class="lang-titre"><span lang="fr">Choisissez votre langue</span><span lang="ar" dir="rtl">اختر لغتك</span><span lang="en">Choose your language</span><span lang="es">Elige tu idioma</span></p>
      <div class="lang-choix">${Object.entries(LANGS).map(([id, L]) => `<button type="button" class="lang-opt${id === lang && choisie ? " on" : ""}" data-l="${id}" lang="${L.html}" dir="${L.dir}">${L.nom}</button>`).join("")}</div>`;
    document.body.appendChild(d);
    d.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { set(b.dataset.l); d.close(); d.remove(); });
    d.addEventListener("cancel", (e) => { if (!choisie) e.preventDefault(); else d.remove(); }); // au 1er passage, il faut choisir
    d.showModal();
  }

  function demarrer() {
    if (!actif) return;
    // Bouton de langue, toujours visible en haut
    const head = document.querySelector(".header-inner");
    if (head && !document.getElementById("langBtn")) {
      const b = document.createElement("button");
      b.type = "button"; b.id = "langBtn"; b.className = "lang-btn"; b.setAttribute("translate", "no");
      b.setAttribute("aria-label", "Langue / اللغة / Language / Idioma");
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg><span>${lang}</span>`;
      b.onclick = choisir;
      head.insertBefore(b, document.getElementById("burger"));
    }
    appliquer();
    observer();
    if (!choisie) choisir();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else demarrer();

  return {
    t: tr, set, choisir, syncCompte, traduire,
    get lang() { return lang; },
    get actif() { return actif; },
    locale: () => LANGS[actif ? lang : "FR"].locale,
    LANGS,
  };
})();
