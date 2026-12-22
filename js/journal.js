/* =========================================================
   Journal des dernières erreurs (espace conseiller)
   Gardé seulement dans cet onglet ; ne part que si un gérant
   touche « Montrer à l'administrateur ». Aucun contenu de
   message, aucun mot de passe : l'heure, l'adresse sans ses
   paramètres et le texte de l'erreur.
   ========================================================= */
const Journal = (() => {
  const CLE = "pd_journal", MAX = 12;
  let lignes = [];
  try { lignes = JSON.parse(sessionStorage.getItem(CLE) || "[]"); } catch {}
  const note = (t) => {
    const h = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    lignes = [...lignes, `${h} ${String(t).replace(/\s+/g, " ").slice(0, 220)}`].slice(-MAX);
    try { sessionStorage.setItem(CLE, JSON.stringify(lignes)); } catch {}
  };
  addEventListener("error", (e) => { if (e.message) note(`Erreur : ${e.message} (${String(e.filename || "").split("/").pop().split("?")[0]}:${e.lineno || 0})`); });
  addEventListener("unhandledrejection", (e) => note("Erreur : " + (e.reason?.message || e.reason)));
  // Demandes au serveur qui échouent (la connexion au compte n'est pas notée)
  const vrai = window.fetch.bind(window);
  window.fetch = async (...a) => {
    let u; try { u = new URL(a[0]?.url || a[0], location.href); } catch {}
    const noter = u && !u.pathname.startsWith("/auth/");
    try {
      const r = await vrai(...a);
      if (noter && r.status >= 400) note(`Serveur : réponse ${r.status} sur ${u.pathname}`);
      return r;
    } catch (e) { if (noter && e.name !== "AbortError") note(`Connexion impossible : ${u.pathname}`); throw e; }
  };
  return { texte: () => lignes.join("\n") };
})();
