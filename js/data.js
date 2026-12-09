/* =========================================================
   Données de l'application : marque, catégories, démarches,
   tarifs, modèles de courriers, rendez-vous.
   Tous les prix sont des valeurs d'exemple, modifiables
   depuis le back-office (#/admin).
   ========================================================= */

/* Vrai si une coordonnée est encore un exemple à remplacer */
const isPlaceholder = (v) => /exemple|00 00 00|à compléter|votre-domaine|000 000/i.test(String(v));

const BRAND = {
  name: "Papiers & Démarches",
  short: "P&D",
  tagline: "Votre conseiller pour toutes vos démarches administratives",
  phone: "05 00 00 00 00",
  email: "contact@votre-domaine.fr",
  address: "12 rue Exemple, 31000 Toulouse",
  siret: "000 000 000 00000",
  hours: "Horaires : à compléter",
};

/* Catégories par thème, chacune avec ses sous-catégories.
   Chaque démarche porte cat (catégorie) et sub (sous-catégorie). */
const CATEGORIES = [
  { id: "sejour", label: "Séjour & nationalité", icon: "globe", desc: "Titres de séjour, renouvellements, naturalisation.",
    subs: [{ id: "titres", label: "Titres de séjour", icon: "id-card" }, { id: "nationalite", label: "Nationalité française", icon: "badge-check" }] },
  { id: "famille", label: "Famille & état civil", icon: "users", desc: "Regroupement familial, actes de naissance, de mariage.",
    subs: [{ id: "regroupement", label: "Regroupement familial", icon: "users" }, { id: "etat-civil", label: "État civil", icon: "scroll-text" }] },
  { id: "identite", label: "Identité & véhicules", icon: "id-card", desc: "Carte d'identité, passeport, permis, carte grise.",
    subs: [{ id: "papiers", label: "Carte d'identité & passeport", icon: "book-user" }, { id: "permis", label: "Permis de conduire", icon: "car" }, { id: "vehicule", label: "Carte grise", icon: "car-front" }] },
  { id: "emploi", label: "Travail & emploi", icon: "briefcase", desc: "CV, lettre de motivation, France Travail.",
    subs: [{ id: "candidature", label: "CV & candidature", icon: "file-user" }, { id: "france-travail", label: "France Travail", icon: "briefcase" }] },
  { id: "caf", label: "CAF", icon: "hand-coins", desc: "Aide au logement, RSA, prime d'activité, allocations, trop-perçu.",
    subs: [{ id: "aides", label: "Demander une aide", icon: "hand-coins" }, { id: "suivi", label: "Déclarer, signaler un changement", icon: "refresh-cw" }, { id: "litige", label: "La CAF me réclame de l'argent", icon: "triangle-alert" }] },
  { id: "impots", label: "Impôts", icon: "receipt", desc: "Déclaration, prélèvement à la source, réclamation, délai de paiement.",
    subs: [{ id: "declarer", label: "Déclarer", icon: "file-pen-line" }, { id: "payer", label: "Payer, contester, demander un délai", icon: "receipt" }, { id: "documents", label: "Documents et numéro fiscal", icon: "file-text" }] },
  { id: "social", label: "Santé & retraite", icon: "heart-pulse", desc: "Complémentaire santé solidaire, retraite.",
    subs: [{ id: "sante", label: "Santé", icon: "heart-pulse" }, { id: "retraite", label: "Retraite", icon: "calendar-clock" }] },
  { id: "logement", label: "Logement", icon: "house", desc: "Demande de logement social.",
    subs: [{ id: "logement", label: "Logement", icon: "house" }] },
  { id: "justice", label: "Justice", icon: "scale", desc: "Casier judiciaire, aide juridictionnelle.",
    subs: [{ id: "casier", label: "Casier judiciaire", icon: "scale" }, { id: "aide", label: "Aide juridictionnelle", icon: "hand-helping" }] },
  { id: "entreprise", label: "Créer son activité", icon: "store", desc: "Micro-entreprise et création d'entreprise.",
    subs: [{ id: "creation", label: "Création d'entreprise", icon: "store" }] },
];

/* Formules proposées pour chaque démarche :
   - gratuit : liste des pièces + lien officiel
   - verif   : vérification du dossier préparé par le client
   - complet : prise en charge complète par un conseiller          */
const FORMULAS = {
  gratuit: { label: "Gratuit", desc: "Liste des pièces à fournir, formulaires CERFA et lien vers le site officiel." },
  verif: { label: "Vérification de votre dossier", pitch: "Vous préparez, nous vérifions.",
    desc: "Vous préparez votre dossier. Un conseiller vérifie qu'il correspond bien à votre situation et à la bonne demande, puis vous appelle pour vous dire quoi corriger. Vous déposez ensuite la demande vous-même.",
    you: ["Préparer le dossier (pièces et formulaires)", "Déposer la demande"],
    us: ["Vérifier que le dossier correspond à votre situation et à la bonne demande", "Vous appeler pour vous dire quoi corriger"],
    note: "Si vous choisissez ensuite la prise en charge complète, le prix de la vérification est déduit." },
  complet: { label: "Prise en charge complète", pitch: "Nous nous occupons du dossier pour vous.",
    desc: "Vous envoyez vos pièces. Un conseiller remplit les formulaires, dépose la demande et suit votre dossier jusqu'à la décision.",
    you: ["Envoyer vos pièces depuis votre espace client"],
    us: ["Remplir les formulaires", "Déposer la demande", "Suivre le dossier jusqu'à la décision"] },
};

/* Démarches. price: { verif, complet } en euros TTC. */
const DEMARCHES = [
  // --- Séjour
  { id: "cs-1an", cat: "sejour", sub: "titres", title: "Carte de séjour temporaire (1 an)",
    summary: "Première demande ou renouvellement d'une carte de séjour temporaire (salarié, vie privée et familiale, étudiant…).",
    official: { label: "ANEF – Administration numérique pour les étrangers", url: "https://administration-etrangers-en-france.interieur.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "2 à 4 mois",
    docs: ["Passeport en cours de validité", "Justificatif de domicile de moins de 6 mois", "3 photos d'identité récentes (norme ISO)", "Acte de naissance (avec traduction si nécessaire)", "Justificatifs liés au motif (contrat de travail, inscription, mariage…)", "Timbre fiscal (montant selon le titre)"],
    price: { verif: 49, complet: 149 } },
  { id: "cs-pluri", cat: "sejour", sub: "titres", title: "Carte de séjour pluriannuelle (2 à 4 ans)",
    summary: "Demande de carte pluriannuelle après un premier titre d'un an.",
    official: { label: "ANEF", url: "https://administration-etrangers-en-france.interieur.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "2 à 4 mois",
    docs: ["Titre de séjour actuel", "Passeport", "Justificatif de domicile", "Photos d'identité", "Attestation de suivi du contrat d'intégration républicaine (CIR)", "Justificatifs de ressources"],
    price: { verif: 59, complet: 169 } },
  { id: "cr-10ans", cat: "sejour", sub: "titres", title: "Carte de résident (10 ans)",
    summary: "Demande de carte de résident de 10 ans (résidence régulière, conjoint de Français, parent d'enfant français…).",
    official: { label: "ANEF", url: "https://administration-etrangers-en-france.interieur.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "3 à 6 mois",
    docs: ["Titre de séjour actuel", "Passeport", "Justificatif de domicile", "Photos d'identité", "Justificatifs de ressources stables (3 dernières années)", "Attestation de niveau de français", "Avis d'imposition"],
    price: { verif: 69, complet: 199 } },
  { id: "renouvellement", cat: "sejour", sub: "titres", title: "Renouvellement de titre de séjour",
    summary: "Renouveler votre titre avant expiration (à faire 2 à 4 mois avant la fin de validité).",
    official: { label: "ANEF", url: "https://administration-etrangers-en-france.interieur.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "1 à 3 mois",
    docs: ["Titre de séjour actuel", "Passeport", "Justificatif de domicile", "Photos d'identité", "Justificatifs liés au motif de séjour"],
    price: { verif: 39, complet: 119 } },

  // --- Nationalité
  { id: "naturalisation", cat: "sejour", sub: "nationalite", title: "Naturalisation par décret",
    summary: "Demande d'acquisition de la nationalité française par décret (résidence de 5 ans en principe).",
    official: { label: "Démarche en ligne – Naturalisation", url: "https://administration-etrangers-en-france.interieur.gouv.fr/" },
    officialFree: false, feeNote: "Droit de timbre de 55 € dû à l'État.",
    cerfa: [{ num: "12753", label: "Demande d'acquisition de la nationalité française" }], delay: "12 à 18 mois",
    docs: ["Pièce d'identité et titre de séjour", "Acte de naissance intégral (traduit)", "Justificatif de domicile", "Diplôme ou attestation de niveau de français B1", "Avis d'imposition des 3 dernières années", "Justificatifs d'activité professionnelle", "Actes de naissance des enfants mineurs", "Timbre fiscal de 55 €"],
    price: { verif: 89, complet: 349 } },
  { id: "nat-mariage", cat: "sejour", sub: "nationalite", title: "Nationalité par mariage",
    summary: "Déclaration de nationalité après 4 ans de mariage avec un(e) Français(e).",
    official: { label: "Service-Public.fr", url: "https://www.service-public.fr/particuliers/vosdroits/F2726" },
    officialFree: false, feeNote: "Droit de timbre de 55 € dû à l'État.",
    cerfa: [{ num: "15277", label: "Déclaration de nationalité française à raison du mariage" }], delay: "12 mois environ",
    docs: ["Acte de mariage de moins de 3 mois", "Preuve de communauté de vie", "Attestation de niveau de français B1", "Acte de naissance", "Justificatif de nationalité française du conjoint", "Timbre fiscal de 55 €"],
    price: { verif: 79, complet: 299 } },
  { id: "cnf", cat: "sejour", sub: "nationalite", title: "Certificat de nationalité française",
    summary: "Obtenir un certificat de nationalité française auprès du tribunal judiciaire.",
    official: { label: "Service-Public.fr", url: "https://www.service-public.fr/particuliers/vosdroits/F1051" },
    officialFree: true, cerfa: [{ num: "15584", label: "Demande de certificat de nationalité française" }], delay: "3 à 12 mois",
    docs: ["Pièce d'identité", "Acte de naissance", "Actes de naissance et de mariage des parents", "Justificatif de domicile"],
    price: { verif: 39, complet: 129 } },

  // --- Famille
  { id: "regroupement", cat: "famille", sub: "regroupement", title: "Regroupement familial",
    summary: "Faire venir votre conjoint et vos enfants mineurs en France (demande auprès de l'OFII).",
    official: { label: "Service-Public.fr – Regroupement familial", url: "https://www.service-public.fr/particuliers/vosdroits/F11166" },
    officialFree: false, feeNote: "Taxe OFII à la charge du demandeur à l'arrivée de la famille.",
    cerfa: [{ num: "11436", label: "Demande de regroupement familial" }], delay: "6 mois en moyenne",
    docs: ["Titre de séjour (18 mois de résidence régulière minimum)", "Justificatifs de ressources des 12 derniers mois", "Bail ou titre de propriété du logement", "Actes d'état civil de la famille (traduits)", "Passeports des membres de la famille", "Justificatif de surface du logement"],
    price: { verif: 99, complet: 399 } },
  { id: "etat-civil", cat: "famille", sub: "etat-civil", title: "Actes d'état civil",
    summary: "Demande d'acte de naissance, de mariage ou de décès (France ou étranger via le SCEC de Nantes).",
    official: { label: "Service-Public.fr", url: "https://www.service-public.fr/particuliers/vosdroits/F1427" },
    officialFree: true, cerfa: [], delay: "1 à 3 semaines",
    docs: ["Nom, prénoms, date et lieu de l'événement", "Noms des parents"],
    price: { verif: 0, complet: 29 } },

  // --- Justice
  { id: "casier", cat: "justice", sub: "casier", title: "Extrait de casier judiciaire (bulletin n°3)",
    summary: "Obtenir votre extrait de casier judiciaire, souvent demandé pour un emploi.",
    official: { label: "Casier judiciaire national", url: "https://casier-judiciaire.justice.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "Immédiat à quelques jours",
    docs: ["Pièce d'identité", "Adresse e-mail", "Pour les personnes nées à l'étranger : acte de naissance"],
    price: { verif: 0, complet: 19 } },
  { id: "aide-juri", cat: "justice", sub: "aide", title: "Aide juridictionnelle",
    summary: "Demande de prise en charge des frais de justice et d'avocat selon vos ressources.",
    official: { label: "Service-Public.fr", url: "https://www.service-public.fr/particuliers/vosdroits/F18074" },
    officialFree: true, cerfa: [{ num: "16146", label: "Demande d'aide juridictionnelle" }], delay: "1 à 3 mois",
    docs: ["Pièce d'identité", "Avis d'imposition", "Justificatifs de ressources", "Documents relatifs à la procédure"],
    price: { verif: 29, complet: 79 } },

  // --- Transport
  { id: "echange-permis", cat: "identite", sub: "permis", title: "Échange de permis étranger",
    summary: "Échanger votre permis de conduire étranger contre un permis français (délai d'un an après le premier titre de séjour).",
    official: { label: "ANTS", url: "https://ants.gouv.fr/" },
    officialFree: true, cerfa: [{ num: "14879", label: "Demande d'échange de permis de conduire" }], delay: "3 à 12 mois",
    docs: ["Permis étranger original + traduction officielle", "Titre de séjour", "Justificatif de domicile", "Photo d'identité numérique (code ePhoto)", "Attestation de droits à conduire du pays d'origine"],
    price: { verif: 49, complet: 129 } },
  { id: "carte-grise", cat: "identite", sub: "vehicule", title: "Carte grise (certificat d'immatriculation)",
    summary: "Changement de titulaire, changement d'adresse, duplicata.",
    official: { label: "ANTS", url: "https://ants.gouv.fr/" },
    officialFree: false, feeNote: "Taxe régionale selon le véhicule.",
    cerfa: [{ num: "13750", label: "Demande de certificat d'immatriculation" }, { num: "15776", label: "Déclaration de cession d'un véhicule" }], delay: "1 à 2 semaines",
    docs: ["Ancienne carte grise barrée", "Certificat de cession", "Contrôle technique de moins de 6 mois", "Pièce d'identité", "Justificatif de domicile", "Attestation d'assurance"],
    price: { verif: 19, complet: 39 } },
  { id: "permis-perdu", cat: "identite", sub: "permis", title: "Permis perdu, volé ou détérioré",
    summary: "Déclaration et demande de nouveau permis de conduire.",
    official: { label: "ANTS", url: "https://ants.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "2 à 4 semaines",
    docs: ["Pièce d'identité", "Justificatif de domicile", "Photo numérique (code ePhoto)", "Déclaration de vol (si vol)"],
    price: { verif: 0, complet: 39 } },

  // --- Identité
  { id: "cni-passeport", cat: "identite", sub: "papiers", title: "Carte d'identité / Passeport",
    summary: "Pré-demande en ligne et prise de rendez-vous en mairie.",
    official: { label: "ANTS – Pré-demande", url: "https://ants.gouv.fr/" },
    officialFree: false, feeNote: "Passeport : timbre fiscal de 86 € (adulte). CNI gratuite sauf perte/vol (25 €).",
    cerfa: [], delay: "2 à 8 semaines",
    docs: ["Photo d'identité de moins de 6 mois", "Justificatif de domicile", "Ancien titre", "Timbre fiscal si nécessaire"],
    price: { verif: 0, complet: 29 } },
  { id: "titre-voyage", cat: "sejour", sub: "titres", title: "Titre de voyage pour étranger",
    summary: "Document de circulation pour étranger mineur (DCEM) ou titre de voyage réfugié.",
    official: { label: "ANEF", url: "https://administration-etrangers-en-france.interieur.gouv.fr/" },
    officialFree: false, feeNote: "Timbre fiscal selon le titre.",
    cerfa: [], delay: "1 à 3 mois",
    docs: ["Titre de séjour", "Justificatif de domicile", "Photos", "Acte de naissance"],
    price: { verif: 39, complet: 99 } },

  // --- Emploi
  { id: "cv", cat: "emploi", sub: "candidature", title: "Création de CV professionnel",
    summary: "Un CV clair et moderne, rédigé avec un conseiller ou généré depuis notre outil.",
    official: null, officialFree: false, cerfa: [], delay: "24 à 48 h",
    docs: ["Parcours scolaire et diplômes", "Expériences professionnelles", "Compétences et langues"],
    price: { verif: 15, complet: 49 } },
  { id: "lettre-motiv", cat: "emploi", sub: "candidature", title: "Lettre de motivation",
    summary: "Rédaction personnalisée pour une offre ou une candidature spontanée.",
    official: null, officialFree: false, cerfa: [], delay: "24 h",
    docs: ["Offre d'emploi visée", "Votre CV"],
    price: { verif: 10, complet: 29 } },
  { id: "france-travail", cat: "emploi", sub: "france-travail", title: "Inscription France Travail",
    summary: "Inscription comme demandeur d'emploi et actualisation.",
    official: { label: "France Travail", url: "https://www.francetravail.fr/" },
    officialFree: true, cerfa: [], delay: "Immédiat",
    docs: ["Pièce d'identité / titre de séjour", "Numéro de sécurité sociale", "RIB", "CV", "Attestations employeur"],
    price: { verif: 0, complet: 29 } },

  // --- Social
  { id: "css", cat: "social", sub: "sante", title: "Complémentaire santé solidaire",
    summary: "Demande de mutuelle gratuite ou à moins de 1 €/jour.",
    official: { label: "ameli.fr", url: "https://www.ameli.fr/" },
    officialFree: true, cerfa: [{ num: "12504", label: "Demande de Complémentaire santé solidaire" }], delay: "2 mois",
    docs: ["Pièce d'identité", "Justificatifs de ressources des 12 derniers mois", "Attestation de carte Vitale"],
    price: { verif: 0, complet: 29 } },
  { id: "retraite", cat: "social", sub: "retraite", title: "Demande de retraite",
    summary: "Demande unique de retraite de base et complémentaire.",
    official: { label: "info-retraite.fr", url: "https://www.info-retraite.fr/" },
    officialFree: true, cerfa: [], delay: "4 à 6 mois",
    docs: ["Relevé de carrière", "Pièce d'identité", "RIB", "Avis d'imposition", "Livret de famille"],
    price: { verif: 49, complet: 149 } },

  // --- Logement
  { id: "logement-social", cat: "logement", sub: "logement", title: "Demande de logement social",
    summary: "Dépôt et renouvellement annuel de la demande de logement social.",
    official: { label: "demande-logement-social.gouv.fr", url: "https://www.demande-logement-social.gouv.fr/" },
    officialFree: true, cerfa: [{ num: "14069", label: "Demande de logement social" }], delay: "Variable selon la commune",
    docs: ["Pièce d'identité / titre de séjour", "Avis d'imposition N-1 et N-2", "Justificatifs de ressources", "Justificatif de situation familiale"],
    price: { verif: 0, complet: 39 } },

  // --- CAF
  { id: "caf-logement", cat: "caf", sub: "aides", title: "Aide au logement (APL, ALF, ALS)",
    summary: "Demander l'aide de la CAF pour payer son loyer, en location ou en foyer.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [{ num: "10840", label: "Demande d'aide au logement" }, { num: "10842", label: "Attestation de loyer (remplie par le propriétaire)" }], delay: "1 à 2 mois",
    docs: ["Pièce d'identité / titre de séjour", "Bail de location", "Attestation de loyer signée par le propriétaire", "RIB", "Numéro de sécurité sociale"],
    price: { verif: 0, complet: 39 } },
  { id: "caf", cat: "caf", sub: "aides", title: "RSA (revenu de solidarité active)",
    summary: "Demander le RSA quand on a peu ou pas de revenus.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [{ num: "15481", label: "Demande de RSA" }], delay: "1 mois",
    docs: ["Pièce d'identité / titre de séjour", "RIB", "Justificatifs de ressources des 3 derniers mois", "Justificatif de domicile", "Livret de famille si enfants"],
    price: { verif: 0, complet: 39 } },
  { id: "caf-prime", cat: "caf", sub: "aides", title: "Prime d'activité",
    summary: "Un complément de revenu pour les personnes qui travaillent avec un petit salaire.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [], delay: "1 mois",
    docs: ["Fiches de paie des 3 derniers mois", "RIB", "Numéro allocataire (si vous en avez un)", "Pièce d'identité / titre de séjour"],
    price: { verif: 0, complet: 29 } },
  { id: "caf-famille", cat: "caf", sub: "aides", title: "Allocations familiales et naissance",
    summary: "Allocations familiales, prime de naissance, garde d'enfant, allocation de rentrée scolaire.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [], delay: "1 à 2 mois",
    docs: ["Livret de famille ou actes de naissance", "Déclaration de grossesse (pour la prime de naissance)", "Pièce d'identité / titre de séjour", "RIB", "Avis d'imposition"],
    price: { verif: 0, complet: 29 } },
  { id: "caf-trimestrielle", cat: "caf", sub: "suivi", title: "Déclaration trimestrielle de ressources",
    summary: "Tous les 3 mois, déclarer ses revenus pour garder le RSA ou la prime d'activité.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [], delay: "À faire tous les 3 mois",
    docs: ["Numéro allocataire et code", "Fiches de paie ou montants reçus des 3 derniers mois", "Indemnités France Travail ou pensions"],
    price: { verif: 0, complet: 19 } },
  { id: "caf-changement", cat: "caf", sub: "suivi", title: "Signaler un changement de situation",
    summary: "Déménagement, naissance, mariage, séparation, nouveau travail : à déclarer vite pour éviter un trop-perçu.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [], delay: "Dès le changement",
    docs: ["Numéro allocataire et code", "Justificatif du changement (bail, acte, contrat…)", "Nouveau RIB si besoin"],
    price: { verif: 0, complet: 19 } },
  { id: "caf-trop-percu", cat: "caf", sub: "litige", title: "Trop-perçu CAF : contester ou demander un étalement",
    summary: "La CAF vous réclame de l'argent : vérifier, contester devant la commission de recours amiable, ou demander une remise ou un échéancier.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [], delay: "Recours dans les 2 mois après la lettre",
    docs: ["La lettre de la CAF (notification de dette)", "Numéro allocataire", "Justificatifs de ressources et de charges", "Tout document qui prouve votre situation"],
    price: { verif: 0, complet: 39 } },
  { id: "caf-controle", cat: "caf", sub: "litige", title: "Contrôle CAF : se préparer",
    summary: "Un contrôleur vient ou vous demande des papiers : savoir quoi rassembler et quoi répondre.",
    official: { label: "caf.fr", url: "https://www.caf.fr/" },
    officialFree: true, cerfa: [], delay: "Selon la date du contrôle",
    docs: ["La lettre de contrôle", "Bail et quittances de loyer", "Relevés bancaires", "Fiches de paie et justificatifs de ressources"],
    price: { verif: 0, complet: 39 } },

  // --- Impôts
  { id: "impots", cat: "impots", sub: "declarer", title: "Déclaration de revenus",
    summary: "La déclaration de chaque printemps, en ligne ou sur papier.",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [{ num: "10330", label: "Déclaration des revenus (2042)" }], delay: "Avril à juin",
    docs: ["Numéro fiscal et mot de passe", "Attestations de salaires, pensions, indemnités", "Justificatifs de charges (pension alimentaire, garde d'enfant, dons…)"],
    price: { verif: 19, complet: 49 } },
  { id: "impots-premiere", cat: "impots", sub: "declarer", title: "Première déclaration de revenus",
    summary: "Vous n'avez jamais déclaré en France : la première se fait sur papier, puis vous recevez votre numéro fiscal.",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [{ num: "10330", label: "Déclaration des revenus (2042)" }], delay: "Avril à juin",
    docs: ["Pièce d'identité / titre de séjour", "Justificatif de domicile", "Attestations de salaires ou de revenus"],
    price: { verif: 19, complet: 49 } },
  { id: "impots-biens", cat: "impots", sub: "declarer", title: "Déclarer ses biens immobiliers",
    summary: "Propriétaires : indiquer qui occupe le logement (vous, un locataire, personne).",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "Avant le 1er juillet en cas de changement",
    docs: ["Numéro fiscal et mot de passe", "Acte de propriété ou taxe foncière", "Nom du locataire et date du bail si loué"],
    price: { verif: 0, complet: 29 } },
  { id: "impots-source", cat: "impots", sub: "payer", title: "Prélèvement à la source : changer son taux",
    summary: "Baisse de revenus, mariage, naissance, séparation : adapter le montant prélevé sur votre salaire.",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "Pris en compte en 1 à 3 mois",
    docs: ["Numéro fiscal et mot de passe", "Estimation de vos revenus de l'année", "Justificatif du changement (acte de mariage, naissance…)"],
    price: { verif: 0, complet: 19 } },
  { id: "impots-reclamation", cat: "impots", sub: "payer", title: "Contester un impôt (réclamation)",
    summary: "Une erreur sur votre avis d'impôt ou de taxe : faire une réclamation, en ligne ou par courrier.",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "Jusqu'au 31 décembre de la 2e année après l'avis",
    docs: ["L'avis d'imposition contesté", "Numéro fiscal", "Justificatifs qui prouvent l'erreur"],
    price: { verif: 0, complet: 39 } },
  { id: "impots-delai", cat: "impots", sub: "payer", title: "Délai de paiement ou remise gracieuse",
    summary: "Vous ne pouvez pas payer d'un coup : demander un étalement, ou une réduction si votre situation est difficile.",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "Réponse en 2 mois environ",
    docs: ["L'avis d'imposition ou la lettre de relance", "Justificatifs de ressources", "Justificatifs de charges (loyer, crédits, enfants)"],
    price: { verif: 0, complet: 39 } },
  { id: "impots-avis", cat: "impots", sub: "documents", title: "Obtenir son avis d'imposition",
    summary: "Récupérer son avis d'impôt ou de non-imposition, souvent demandé par la CAF, un bailleur ou une banque.",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "Immédiat en ligne",
    docs: ["Numéro fiscal et mot de passe", "Ou : pièce d'identité pour le demander au centre des impôts"],
    price: { verif: 0, complet: 15 } },
  { id: "impots-numero", cat: "impots", sub: "documents", title: "Retrouver son numéro fiscal, créer son espace",
    summary: "Numéro fiscal perdu ou jamais reçu, mot de passe oublié, créer son espace particulier.",
    official: { label: "impots.gouv.fr", url: "https://www.impots.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "Quelques jours (par courrier)",
    docs: ["Pièce d'identité", "Un ancien avis d'imposition si vous en avez un", "Adresse e-mail"],
    price: { verif: 0, complet: 15 } },

  // --- Entreprise
  { id: "micro", cat: "entreprise", sub: "creation", title: "Création de micro-entreprise",
    summary: "Immatriculation sur le guichet unique de l'INPI.",
    official: { label: "Guichet unique – INPI", url: "https://formalites.entreprises.gouv.fr/" },
    officialFree: true, cerfa: [], delay: "1 à 4 semaines",
    docs: ["Pièce d'identité / titre de séjour autorisant l'activité", "Justificatif de domicile", "Attestation de non-condamnation", "Description de l'activité"],
    price: { verif: 39, complet: 129 } },
];

/* ---- Courriers ---- */
/* Courriers.
   - Gratuit : la personne rédige elle-même avec nos modèles et imprime. Aucun envoi par nos soins.
   - Rédaction par un conseiller (payant) : questionnaire sur le site, puis le conseiller écrit la lettre.
     Envoi par e-mail compris ; envoi postal = supplément + tarif La Poste en vigueur.
   price / fee à null = « à définir » (modifiable dans le back-office). */
const LETTER_SERVICE = { label: "Rédaction par un conseiller", price: null };
const LETTER_TARIFS = {
  email:       { label: "Par e-mail", fee: 0, postal: false, desc: "Compris dans le prix de la rédaction." },
  simple:      { label: "Lettre simple", fee: null, postal: true, desc: "Impression et envoi par nos soins." },
  suivie:      { label: "Lettre suivie", fee: null, postal: true, desc: "Envoi avec numéro de suivi." },
  recommandee: { label: "Recommandé avec accusé de réception", fee: null, postal: true, desc: "Preuve de dépôt et de réception." },
};
/* Libellé d'un mode d'envoi, y compris pour les anciens courriers enregistrés */
const letterMode = (k) => LETTER_TARIFS[k] || { label: k === "pdf" ? "Imprimée par vous" : "—" };
/* Prix ou « à définir » */
const priceOr = (p, fallback = "à définir") => p == null ? fallback : euro(p);

const RECIPIENT_TYPES = [
  { id: "mairie", label: "Mairie", title: "Monsieur le Maire / Madame la Maire", scope: "commune", ref: "Numéro de demande (si vous en avez un)" },
  { id: "prefecture", label: "Préfecture", title: "Monsieur le Préfet / Madame la Préfète", scope: "dept", ref: "Numéro de dossier (ou n° étranger)" },
  { id: "sous_pref", label: "Sous-préfecture", title: "Monsieur le Sous-Préfet / Madame la Sous-Préfète", scope: "dept", ref: "Numéro de dossier (ou n° étranger)" },
  { id: "caf", label: "CAF", title: "Madame, Monsieur le Directeur", scope: "commune", ref: "Numéro d'allocataire" },
  { id: "cpam", label: "CPAM (Assurance maladie)", title: "Madame, Monsieur le Directeur", scope: "commune", ref: "Numéro de sécurité sociale" },
  { id: "france_travail", label: "France Travail", title: "Madame, Monsieur le Directeur", scope: "commune", ref: "Identifiant France Travail" },
  { id: "sip", label: "Centre des impôts (SIP)", title: "Madame, Monsieur le Responsable", scope: "commune", ref: "Numéro fiscal" },
  { id: "ofii", label: "OFII", title: "Madame, Monsieur le Directeur territorial", scope: "dept", ref: "Numéro de dossier OFII" },
  { id: "tgi", label: "Tribunal judiciaire", title: "Madame, Monsieur le Président", scope: "dept", ref: "Numéro de dossier (RG)" },
  { id: "urssaf", label: "URSSAF", title: "Madame, Monsieur le Directeur", scope: "dept", ref: "Numéro de cotisant ou SIRET" },
  { id: "carsat", label: "CARSAT (retraite)", title: "Madame, Monsieur le Directeur", scope: "dept", ref: "Numéro de sécurité sociale" },
  { id: "autre", label: "Autre destinataire (saisie libre)", title: "Madame, Monsieur", scope: "none", ref: "Numéro de contrat / référence" },
];

const LETTER_MOTIFS = [
  { id: "rdv-pref", for: ["prefecture","sous_pref"], label: "Demande de rendez-vous en préfecture",
    object: "Demande de rendez-vous pour le dépôt de mon dossier de titre de séjour",
    body: "Je me permets de vous solliciter afin d'obtenir un rendez-vous pour le dépôt de mon dossier de {{precision}}.\n\nMalgré plusieurs tentatives sur la plateforme de prise de rendez-vous, je n'ai pu obtenir aucun créneau disponible. Mon titre de séjour actuel arrive à expiration prochainement et je souhaite éviter toute rupture de droits.\n\nJe vous serais reconnaissant(e) de bien vouloir m'indiquer une date de rendez-vous ou la marche à suivre." },
  { id: "recours-gracieux", for: ["prefecture","sous_pref","mairie","caf","cpam","france_travail","sip","ofii","urssaf","carsat"], label: "Recours gracieux contre une décision",
    object: "Recours gracieux contre la décision du {{date_decision}}",
    body: "Par la présente, je forme un recours gracieux contre la décision du {{date_decision}} relative à {{precision}}.\n\nJ'estime que cette décision ne tient pas compte de l'ensemble de ma situation, pour les raisons suivantes :\n{{details}}\n\nJe vous prie de bien vouloir réexaminer mon dossier et vous joins les pièces justificatives correspondantes." },
  { id: "relance-dossier", for: "*", label: "Relance d'un dossier en attente",
    object: "Relance concernant mon dossier n° {{reference}}",
    body: "J'ai déposé un dossier le {{date_decision}} concernant {{precision}}, enregistré sous la référence {{reference}}.\n\nÀ ce jour, je n'ai reçu aucune réponse. Je vous serais reconnaissant(e) de bien vouloir m'informer de l'état d'avancement de mon dossier." },
  { id: "maire-logement", for: ["mairie"], label: "Écrire au maire : logement",
    object: "Demande d'appui pour ma demande de logement social",
    body: "Je me permets de vous écrire afin de solliciter votre soutien concernant ma demande de logement social, enregistrée sous le numéro {{reference}}.\n\n{{details}}\n\nJe reste à votre disposition pour tout complément d'information." },
  { id: "maire-general", for: ["mairie"], label: "Écrire au maire : signalement / demande",
    object: "{{precision}}",
    body: "Je souhaite porter à votre attention la situation suivante :\n\n{{details}}\n\nJe vous remercie par avance de l'attention que vous porterez à ma demande." },
  { id: "resiliation", for: [], label: "Résiliation d'un contrat / abonnement",
    object: "Résiliation du contrat n° {{reference}}",
    body: "Par la présente, je vous informe de ma volonté de résilier le contrat n° {{reference}} relatif à {{precision}}, conformément aux conditions générales et à la réglementation en vigueur.\n\nJe vous remercie de bien vouloir m'adresser une confirmation écrite de cette résiliation." },
  { id: "contestation", for: ["caf","cpam","france_travail","sip","urssaf","carsat"], label: "Contester une décision ou un montant",
    object: "Contestation – dossier n° {{reference}}",
    body: "Je conteste la décision / le montant qui m'a été notifié(e) le {{date_decision}} concernant {{precision}}.\n\nMotifs de ma contestation :\n{{details}}\n\nJe vous prie de bien vouloir procéder à un nouvel examen de ma situation." },
  { id: "carsat-carriere", for: ["carsat"], label: "Régulariser ma carrière (trimestres manquants)",
    object: "Demande de régularisation de mon relevé de carrière – n° {{reference}}",
    body: "Après consultation de mon relevé de carrière, je constate que certaines périodes n'y figurent pas ou sont incomplètes :\n{{details}}\n\nJe vous adresse ci-joint les justificatifs correspondants (bulletins de salaire, certificats de travail…) et vous prie de bien vouloir procéder à la régularisation de mon relevé." },
  { id: "carsat-depart", for: ["carsat"], label: "Préparer mon départ à la retraite",
    object: "Demande d'information sur mon départ à la retraite – n° {{reference}}",
    body: "J'envisage de faire valoir mes droits à la retraite à compter du {{date_decision}}.\n\nJe vous serais reconnaissant(e) de bien vouloir m'indiquer les démarches à accomplir et les pièces à fournir, ainsi qu'une estimation du montant de ma pension.\n\n{{details}}" },
  { id: "changement-situation", for: ["caf","cpam","france_travail","carsat"], label: "Déclarer un changement de situation",
    object: "Déclaration de changement de situation – n° {{reference}}",
    body: "Je vous informe du changement de situation suivant, intervenu le {{date_decision}} :\n{{details}}\n\nJe vous remercie de bien vouloir mettre à jour mon dossier en conséquence." },
  { id: "remise-dette", for: ["caf","cpam","france_travail","sip","urssaf","carsat"], label: "Demander une remise de dette ou un échéancier",
    object: "Demande de remise gracieuse ou d'échéancier – n° {{reference}}",
    body: "J'ai reçu une notification de somme à rembourser en date du {{date_decision}}.\n\nMa situation financière ne me permet pas de régler cette somme en une seule fois :\n{{details}}\n\nJe sollicite donc une remise gracieuse ou, à défaut, un échéancier de paiement adapté à mes ressources." },
  { id: "ft-absence", for: ["france_travail"], label: "Justifier une absence à un rendez-vous",
    object: "Absence au rendez-vous du {{date_decision}} – identifiant {{reference}}",
    body: "Je n'ai pas pu me présenter au rendez-vous du {{date_decision}} pour la raison suivante :\n{{details}}\n\nJe vous joins les justificatifs et reste à votre disposition pour fixer un nouveau rendez-vous." },
  { id: "tj-copie", for: ["tgi"], label: "Demander la copie d'un jugement",
    object: "Demande de copie d'une décision – dossier n° {{reference}}",
    body: "Je sollicite la délivrance d'une copie de la décision rendue le {{date_decision}} dans l'affaire enregistrée sous le numéro {{reference}}.\n\n{{details}}" },
  { id: "libre", for: "*", label: "Courrier libre",
    object: "{{precision}}",
    body: "{{details}}" },
];

/* ---- Rendez-vous ---- */
const RDV_TYPES = [
  { id: "tel", label: "Par téléphone", icon: "phone", desc: "Un conseiller vous appelle au créneau choisi." },
];
const RDV_DURATIONS = [
  { id: "30", label: "30 min – Conseil / orientation", price: 25 },
  { id: "60", label: "1 h – Montage de dossier", price: 45 },
  { id: "90", label: "1 h 30 – Dossier complexe (naturalisation, regroupement…)", price: 65 },
];
const ADVISORS = [
  { id: "a1", name: "Conseiller 1", spec: "Titres de séjour & nationalité" },
  { id: "a2", name: "Conseiller 2", spec: "Famille, social & logement" },
  { id: "a3", name: "Conseiller 3", spec: "Emploi, entreprises & permis" },
];
const RDV_HOURS = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00"];

/* Entreprises : exactement les mêmes services que pour les particuliers,
   seuls les forfaits changent. Contenu et prix à définir par le gérant. */
const PLANS_B2B = [
  { id: "b2b-1", name: "Forfait Essentiel", price: null, period: "", features: ["Les mêmes services que pour les particuliers", "Un nombre de dossiers inclus (à définir)", "Facture au nom de l'entreprise"] },
  { id: "b2b-2", name: "Forfait Plus", price: null, period: "", features: ["Les mêmes services que pour les particuliers", "Plus de dossiers inclus (à définir)", "Courriers recommandés inclus (à définir)", "Facture au nom de l'entreprise"] },
  { id: "b2b-3", name: "Sur mesure", price: null, period: "", features: ["Les mêmes services, selon votre volume", "Facturation mensuelle"] },
];

/* Rendez-vous : uniquement par téléphone. Les anciens types (agence, visio) retombent sur le téléphone. */
const rdvType = (id) => RDV_TYPES.find(t => t.id === id) || RDV_TYPES[0];
