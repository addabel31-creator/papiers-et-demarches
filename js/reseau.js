/* =========================================================
   Réseau : l'appli ne doit jamais sembler bloquée.
   - Une lecture restée sans réponse est abandonnée puis refaite une fois
     (au retour de veille, un téléphone garde parfois une connexion morte).
   - Le renouvellement de la connexion au compte est limité lui aussi :
     toutes les autres demandes attendent derrière lui.
   - Un envoi n'est jamais refait tout seul (risque d'envoyer deux fois).
   - Après un appui, si le serveur tarde, une fine barre le montre.
   ========================================================= */
const Reseau = (() => {
  const LECTURE = [12000, 20000], COMPTE = 8000, BARRE = 350, LENT = 5000;

  async function essai(a, ms) {
    const [u, o = {}] = a, ctl = new AbortController();
    let trop = false;
    const t = setTimeout(() => { trop = true; ctl.abort(); }, ms), stop = () => ctl.abort();
    if (o.signal?.aborted) stop(); else o.signal?.addEventListener("abort", stop, { once: true });
    try { return await window.fetch(u, { ...o, signal: ctl.signal }); }
    catch (e) { if (trop) throw Object.assign(new TypeError("Failed to fetch : pas de réponse du serveur"), { trop: true }); throw e; }
    finally { clearTimeout(t); o.signal?.removeEventListener("abort", stop); }
  }

  /* ---- Barre d'attente : seulement ce qui suit un geste, jamais les vérifications automatiques ---- */
  let geste = -1e9, fini = -1e9, enCours = 0, t1 = 0, t2 = 0, barre = null;
  const toucher = () => { geste = performance.now(); };
  addEventListener("pointerdown", toucher, { capture: true, passive: true });
  addEventListener("hashchange", toucher, true);
  function montrer() {
    if (!barre) {
      barre = document.createElement("div"); barre.className = "attente"; barre.setAttribute("role", "status");
      barre.innerHTML = "<span class=\"attente-fil\"></span><span class=\"attente-mot\" hidden></span>";
      document.body.appendChild(barre);
    }
    barre.classList.add("on");
  }
  function cacher() {
    clearTimeout(t1); clearTimeout(t2); t1 = t2 = 0;
    if (!barre) return;
    barre.classList.remove("on");
    const m = barre.querySelector(".attente-mot"); m.hidden = true; m.textContent = "";
  }
  function debut() {
    if (++enCours > 1 || t1) return;
    t1 = setTimeout(montrer, BARRE);
    t2 = setTimeout(() => { montrer(); const m = barre.querySelector(".attente-mot"); m.textContent = "Connexion lente, un instant…"; m.hidden = false; }, LENT);
  }
  function fin() {
    enCours--; fini = performance.now();
    setTimeout(() => { if (!enCours) cacher(); }, 120); // une demande en suit souvent une autre
  }

  async function demande(...a) {
    const u = String(a[0]?.url || a[0]), m = String(a[1]?.method || "GET").toUpperCase();
    const base = /\/rest\/v1\//.test(u), jeton = /\/auth\/v1\/token/.test(u);
    if (!base && !jeton) return window.fetch(...a); // fichiers et fonctions : durée libre, ils ont leur propre suivi
    const n = performance.now(), suivi = n - geste < 2000 || (n - geste < 10000 && (enCours > 0 || n - fini < 120));
    if (suivi) debut();
    try {
      if (jeton) return await essai(a, COMPTE);
      if (m !== "GET" && m !== "HEAD") return await window.fetch(...a);
      try { return await essai(a, LECTURE[0]); }
      catch (e) { if (!e.trop || a[1]?.signal?.aborted) throw e; return await essai(a, LECTURE[1]); }
    } finally { if (suivi) fin(); }
  }
  return { demande };
})();
