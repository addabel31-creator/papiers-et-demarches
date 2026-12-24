/* Connexion à la base Supabase.
   Ces deux valeurs sont PUBLIQUES (faites pour être dans le site) :
   la sécurité vient des règles de la base (chacun ne voit que ses données).
   Ne jamais mettre ici la clé « secret » / « service_role ». */
const SUPABASE_URL = "https://esrqtjlrksyejrraifxe.supabase.co";
const SUPABASE_KEY = "sb_publishable_nYdzIYS4GJZ4X45evUYKSQ_KcIoM1WF";

/* Offres payantes (formules, panier, tarifs, rendez-vous payants, offre entreprises).
   false = cachées partout : le site est entièrement gratuit pour l'instant. */
const PAID_OFFERS = false;
/* Bouton « Faire un devis » des conseillers. Mettre false pour le cacher.
   Tant que Stripe est en mode test, un avertissement s'affiche pour l'équipe (Devis.avertirTest). */
const DEVIS_ACTIF = true;

/* Adresse publique du site (pour le QR code du back-office) */
const SITE_URL = "https://addabel31-creator.github.io/papiers-et-demarches/";
/* Clé publique des alertes téléphone (Web Push). La clé privée correspondante n'est QUE dans Supabase. */
const VAPID_PUBLIC_KEY = "BOyqbd0iKKhojrTnvsjNmFrqCNpP-pd1-geNZb-6Dy3sVqbiEe6t6ZY8UM62LxAqWiKmBnWW7HSK_HCks-NnB6E";

/* Deux espaces, deux pages : le site des clients (index.html) et l'espace
   conseiller (conseiller/index.html, <meta name="espace" content="conseiller">).
   Chacun garde sa propre connexion. */
const ESPACE = document.querySelector('meta[name="espace"]')?.content === "conseiller" ? "conseiller" : "client";
/* Chemin vers la racine du site (la page conseiller est un dossier plus bas) */
const ROOT = ESPACE === "conseiller" ? "../" : "";

/* Fenêtres de test de l'administrateur : une couleur par rôle, et une fenêtre détachée.
   Détachée = « noopener ». Sinon les fenêtres tournent ensemble : une question « OK / Annuler »
   laissée ouverte dans l'une fige toutes les autres comme une image (vu le 24/12/2026). */
const FenetreTest = (() => {
  const NOMS = { client: "CLIENT", conseiller: "CONSEILLER", gerant: "GÉRANT", traducteur: "TRADUCTEUR" };
  // La fenêtre s'ouvre dès l'appui ; elle attend ensuite son code de connexion, donné par obtenir()
  async function ouvrir(url, cle, obtenir) {
    localStorage.removeItem(cle);
    const u = new URL(url, location.href.split("#")[0]); u.searchParams.set("attente", "1");
    window.open(u.href, "_blank", "noopener");
    try { localStorage.setItem(cle, await obtenir()); }
    catch (e) { localStorage.setItem(cle, "erreur"); throw e; }
  }
  // Rend le code, "" s'il n'y en a pas, ou "erreur"
  async function code(cle) {
    const u = new URL(location.href), attend = u.searchParams.has("attente"), lire = () => { try { const v = localStorage.getItem(cle) || ""; if (v) localStorage.removeItem(cle); return v; } catch { return ""; } };
    if (attend) { u.searchParams.delete("attente"); history.replaceState(null, "", u.href); }
    let v = lire();
    for (let i = 0; attend && !v && i < 80; i++) { await new Promise(r => setTimeout(r, 250)); v = lire(); }
    return v || (attend ? "erreur" : "");
  }
  function habiller(role, entete, quitter) {
    if (document.getElementById("testBar")) return;
    const h = document.documentElement; h.dataset.test = role;
    const b = document.createElement("div"); b.id = "testBar"; b.className = "place-bar test-bar"; b.setAttribute("role", "status"); b.setAttribute("translate", "no");
    b.innerHTML = `<span><i data-lucide="flask-conical" aria-hidden="true"></i> TEST : <span class="test-long">vous êtes le </span><strong>${NOMS[role]}</strong></span>${quitter ? '<button type="button" class="btn btn-sm">Quitter</button>' : ""}`;
    if (quitter) b.querySelector("button").onclick = quitter;
    entete.appendChild(b);
    // Le nom de l'onglet aussi, même si la page le change (langue)
    const nommer = () => { const t = "TEST " + NOMS[role]; if (document.title !== t) document.title = t; };
    nommer(); if (document.querySelector("title")) new MutationObserver(nommer).observe(document.querySelector("title"), { childList: true });
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(h).getPropertyValue("--test").trim());
    if (window.lucide) lucide.createIcons();
    // Une seule fenêtre par rôle : la plus ancienne se ferme
    try {
      const canal = new BroadcastChannel("pd-fenetre-test"), moi = Math.random();
      canal.onmessage = (e) => {
        if (e.data?.role !== role || e.data.moi === moi) return;
        canal.close(); window.close();
        setTimeout(() => { document.body.innerHTML = `<p style="padding:32px;text-align:center">Ce test continue dans une autre fenêtre. Vous pouvez fermer celle-ci.</p>`; }, 400);
      };
      canal.postMessage({ role, moi });
    } catch {}
  }
  return { ouvrir, code, habiller };
})();
