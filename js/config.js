/* Connexion à la base Supabase.
   Ces deux valeurs sont PUBLIQUES (faites pour être dans le site) :
   la sécurité vient des règles de la base (chacun ne voit que ses données).
   Ne jamais mettre ici la clé « secret » / « service_role ». */
const SUPABASE_URL = "https://esrqtjlrksyejrraifxe.supabase.co";
const SUPABASE_KEY = "sb_publishable_nYdzIYS4GJZ4X45evUYKSQ_KcIoM1WF";

/* Offres payantes (formules, panier, tarifs, rendez-vous payants, offre entreprises).
   false = cachées partout : le site est entièrement gratuit pour l'instant. */
const PAID_OFFERS = false;

/* Adresse publique du site (pour le QR code du back-office) */
const SITE_URL = "https://addabel31-creator.github.io/papiers-et-demarches/";
