/* =========================================================
   « À la place de… » : l'administrateur voit l'application
   avec les menus, les dossiers et les écrans d'un membre de
   l'équipe, pour comprendre ce qui bloque chez lui.
   - Lecture seule : tout envoi vers la base est refusé ICI, au
     niveau du réseau, quel que soit le bouton touché.
   - Dure le temps de l'onglet. Le rôle d'administrateur est
     vérifié par la base à chaque chargement (Store.load).
   ========================================================= */
const Place = (() => {
  const CLE = "pd_place";
  let v = null;
  try { v = JSON.parse(sessionStorage.getItem(CLE) || "null"); } catch {}
  if (!v?.id) v = null;

  // Appels qui ne font que lire
  const LIRE = /^\/rest\/v1\/rpc\/(staff_directory|conseiller_lien|staff_counts|site_etat|taken_slots|chat_owner_name|team_unread|staff_login_status)$|^\/storage\/v1\/object\/(sign|list)\//;
  // Appels automatiques : refusés aussi, mais sans message
  const SILENCE = /\/rpc\/(client_mark_seen|alertes_vu|chat_seen|save_push|remove_push|team_mark_read|payment_refund_watch)$|\/functions\/v1\/(traduire|paiement|appareil)$/;
  // Compte : seuls le maintien de la connexion et la déconnexion passent (jamais un changement de mot de passe ou d'e-mail)
  const COMPTE = /^\/auth\/v1\/(token|logout)$/;
  const refuse = (u, methode) => !COMPTE.test(u.pathname) && !["GET", "HEAD", "OPTIONS"].includes(methode) && !LIRE.test(u.pathname);
  const vrai = window.fetch.bind(window), hote = new URL(SUPABASE_URL).host;
  window.fetch = (...a) => {
    if (v) {
      const u = new URL(a[0]?.url || a[0], location.href), m = String(a[1]?.method || a[0]?.method || "GET").toUpperCase();
      if (u.host === hote && refuse(u, m)) {
        if (!SILENCE.test(u.pathname)) setTimeout(() => toast(`Lecture seule : rien n'a été modifié. Revenez à votre compte pour agir.`), 60);
        return Promise.resolve(new Response(JSON.stringify({ message: "Lecture seule", code: "PLACE" }), { status: 403, headers: { "Content-Type": "application/json" } }));
      }
    }
    return vrai(...a);
  };

  // L'écran transmis vient du gérant : seule une adresse simple de l'espace est acceptée
  // (sinon un faux lien de connexion pourrait s'y cacher)
  const ecranSur = (p, sinon) => /^#\/admin(\/[\w-]{1,40}){0,2}$/.test(p || "") ? p : sinon;
  const oublier = () => { v = null; try { sessionStorage.removeItem(CLE); } catch {} };
  function entrer(id, prenom, page) {
    if (!Store.isAdmin()) return;
    try { sessionStorage.setItem(CLE, JSON.stringify({ id, prenom, retour: location.hash })); } catch { return toast("Impossible sur cet appareil"); }
    location.hash = ecranSur(page, "#/admin/chat");
    location.reload();
  }
  function sortir() {
    const r = v?.retour; oublier();
    location.hash = ecranSur(r, "#/admin/administration");
    location.reload();
  }
  // Bandeau toujours visible, avec le retour
  function bandeau() {
    let b = document.getElementById("placeBar");
    if (!v || !Store.isStaff()) { b?.remove(); return; }
    if (b) return;
    b = document.createElement("div"); b.id = "placeBar"; b.className = "place-bar"; b.setAttribute("role", "status");
    b.innerHTML = `<span>${ico("eye")} Vous êtes à la place de <strong>${esc(v.prenom || "ce membre")}</strong> · lecture seule</span><button type="button" class="btn btn-sm">Revenir à mon compte</button>`;
    b.querySelector("button").onclick = sortir;
    document.querySelector(".site-header").appendChild(b);
  }
  document.addEventListener("store:change", bandeau);
  return { actif: () => !!v, cible: () => v?.id || null, entrer, sortir, oublier };
})();
