/* =========================================================
   Comptes de test de l'administrateur (conseiller, gérant).
   Ouverts dans leur propre onglet (?essai=conseiller|gerant) :
   - la connexion reste dans l'onglet, le compte administrateur
     de l'autre onglet n'est pas touché ;
   - ils ne voient que le client de test (règles de la base) ;
   - les vrais réglages (tarifs, ouverture, comptes…) ne peuvent
     pas être modifiés : refusé ici, au niveau du réseau.
   ========================================================= */
const Essai = (() => {
  const CLE = "pd_essai", ROLES = { conseiller: "conseiller", gerant: "gérant" };
  let role = null;
  if (ESPACE === "conseiller") {
    const p = new URLSearchParams(location.search).get("essai");
    try {
      if (ROLES[p]) sessionStorage.setItem(CLE, p);
      role = sessionStorage.getItem(CLE);
    } catch {}
    if (!ROLES[role]) role = null;
  }
  if (role && typeof Place !== "undefined") Place.oublier();

  const PERMIS = /^\/auth\/v1\/(token|logout|verify)$|^\/storage\/v1\/|^\/rest\/v1\/(chat_messages|team_messages|notifications|admin_sujet_messages)$|^\/functions\/v1\/(traduire|paiement)$/;
  const RPC_NON = /^\/rest\/v1\/rpc\/(set_|commission_|partenaire_|alertes_vider|profil_nommer|couleur_choisir|save_push|remove_push)/;
  const permis = (u) => PERMIS.test(u.pathname) || (/^\/rest\/v1\/rpc\//.test(u.pathname) && !RPC_NON.test(u.pathname));
  if (role) {
    const vrai = window.fetch.bind(window), hote = new URL(SUPABASE_URL).host;
    window.fetch = (...a) => {
      const u = new URL(a[0]?.url || a[0], location.href), m = String(a[1]?.method || a[0]?.method || "GET").toUpperCase();
      if (u.host === hote && !["GET", "HEAD", "OPTIONS"].includes(m) && !permis(u)) {
        if (!/push/.test(u.pathname)) setTimeout(() => toast("Compte de test : les vrais réglages ne sont pas modifiés."), 60);
        return Promise.resolve(new Response(JSON.stringify({ message: "Compte de test", code: "ESSAI" }), { status: 403, headers: { "Content-Type": "application/json" } }));
      }
      return vrai(...a);
    };
  }
  function quitter() {
    try { sessionStorage.removeItem(CLE); sessionStorage.removeItem("pd-auth-essai-" + role); } catch {}
    window.close();
    setTimeout(() => location.replace(location.pathname + "#/admin/administration"), 200); // onglet que le navigateur refuse de fermer
  }
  function bandeau() {
    if (!role || document.getElementById("essaiBar")) return;
    const b = document.createElement("div"); b.id = "essaiBar"; b.className = "place-bar"; b.setAttribute("role", "status");
    b.innerHTML = `<span>${ico("flask-conical")} Compte de test : vous êtes le <strong>${ROLES[role]}</strong></span><button type="button" class="btn btn-sm">Quitter le test</button>`;
    b.querySelector("button").onclick = quitter;
    document.querySelector(".site-header").appendChild(b);
    document.title = "TEST " + ROLES[role] + " – Papiers & Démarches";
  }
  document.addEventListener("store:change", bandeau);
  return { actif: () => !!role, role: () => role, cleConnexion: () => "pd-auth-essai-" + role, cleJeton: (r) => "pd_test_eq_" + r };
})();
