/* Connexion à la base Supabase.
   Ces deux valeurs sont PUBLIQUES (faites pour être dans le site) :
   la sécurité vient des règles de la base (chacun ne voit que ses données).
   Ne jamais mettre ici la clé « secret » / « service_role ». */
const SUPABASE_URL = "https://esrqtjlrksyejrraifxe.supabase.co";
const SUPABASE_KEY = "sb_publishable_nYdzIYS4GJZ4X45evUYKSQ_KcIoM1WF";

/* Offres payantes (formules, panier, tarifs, rendez-vous payants, offre entreprises).
   false = cachées partout : le site est entièrement gratuit pour l'instant. */
const PAID_OFFERS = false;
/* Bouton « Faire un devis » des conseillers : caché tant que les clés Stripe ne sont pas en place
   (sinon le client accepterait un devis qu'il ne peut pas payer). Mettre true quand Stripe est prêt. */
const DEVIS_ACTIF = false;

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
