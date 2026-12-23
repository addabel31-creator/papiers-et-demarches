/* =========================================================
   Pièces à fournir, version PRÉCISE, pour l'espace conseiller.
   Chaque liste vient de la page officielle indiquée (lue le 14/12/2026).
   source = la page officielle qui liste les pièces (lien affiché partout).
   docs vide = la page officielle ne donne pas la liste : on affiche alors
   la liste indicative de data.js, marquée « à vérifier ».
   Les règles changent : en cas de doute, le lien officiel fait foi.
   ========================================================= */
const SP = "https://www.service-public.gouv.fr/particuliers/vosdroits/";
const PIECES = {
  /* ---------- Séjour & nationalité ---------- */
  "cs-1an": {
    source: { label: "Service-public : carte de séjour « vie privée et familiale »", url: SP + "F2209" },
    docs: [
      "Passeport : pages avec l'état civil, la validité, le visa et le cachet d'entrée (ou titre de séjour en cours, ou attestation de dispense de visa)",
      "Copie intégrale de l'acte de naissance avec les mentions les plus récentes (pas demandée si la personne a déjà eu une carte de séjour)",
      "Justificatif de domicile de moins de 6 mois",
      "Code e-photo (photo faite chez un photographe ou dans une cabine agréée)",
      "Engagement à respecter les principes de la République, signé",
      "Conjoint de Français : preuve de la nationalité française du conjoint (CNI ou passeport valide, ou certificat de nationalité de moins de 6 mois), copie intégrale de l'acte de mariage, preuves d'au moins 6 mois de vie commune en France (bail, quittances, RIB communs…), déclaration sur l'honneur de non-polygamie si le pays l'autorise",
      "Parent d'enfant français : acte de naissance intégral de l'enfant, preuve de sa nationalité française, certificat de scolarité ou de crèche, preuves que le parent contribue à son entretien (pension, achats, attestations)",
      "Plus tard : timbre fiscal (au retrait de la carte) et certificat médical de l'OFII",
    ],
    note: "Les pièces changent selon le motif (salarié, étudiant, vie privée et familiale…) : vérifier la fiche du motif. Dépôt en ligne sur l'ANEF.",
  },
  "cs-pluri": {
    source: { label: "Service-public : carte de séjour pluriannuelle", url: SP + "F35799" },
    docs: [
      "Les pièces de la carte d'un an du même motif (vie privée et familiale, salarié, étudiant…)",
      "Preuve d'assiduité au contrat d'intégration républicaine (CIR), si la personne y est soumise",
      "Engagement à respecter les principes de la République, signé au dépôt",
      "Première carte pluriannuelle : attestation de français niveau A2 et attestation de réussite à l'examen civique (sauf plus de 65 ans)",
    ],
    voir: ["cir-volontaire"],
  },
  "cr-10ans": {
    source: { label: "Service-public : carte de résident de 10 ans", url: SP + "F2208" },
    docs: [
      "Titre de séjour ou visa long séjour en cours de validité",
      "Preuve de 3 ans de séjour régulier en France (anciennes cartes, attestations de renouvellement)",
      "Passeport (ou carte d'identité / attestation consulaire avec photo)",
      "Justificatif de domicile de moins de 6 mois",
      "Code e-photo",
      "Copie intégrale de l'acte de mariage (si marié à l'étranger : transcription sur les registres français)",
      "Conjoint de Français : preuve de la nationalité française du conjoint et preuves de vie commune (déclaration sur l'honneur commune, bail, quittances, RIB)",
      "Déclaration de non-polygamie si le pays l'autorise",
      "Première carte : attestation de français niveau B1 et réussite à l'examen civique (sauf plus de 65 ans)",
      "Engagement à respecter les principes de la République, signé",
      "Plus tard : certificat médical de l'OFII",
    ],
    note: "Liste du cas « conjoint de Français » ; d'autres cas (réfugié, regroupement familial…) sont sur la même page.",
  },
  "renouvellement": {
    source: { label: "Service-public : carte de séjour (rubrique renouvellement)", url: SP + "F2209" },
    docs: [
      "Titre de séjour actuel",
      "Les pièces du motif de la carte (vie privée et familiale, salarié, étudiant…)",
      "Justificatif de domicile de moins de 6 mois",
      "Code e-photo",
      "Engagement à respecter les principes de la République, signé",
      "Plus tard : timbre fiscal au retrait de la carte",
    ],
    note: "À déposer sur l'ANEF entre 4 et 2 mois avant la fin du titre. La préfecture peut demander d'autres pièces.",
  },
  "titre-voyage": {
    source: { label: "Service-public : asile, réfugiés, protection subsidiaire", url: SP + "N106" },
    docs: [],
    note: "Pas de liste officielle trouvée en ligne : la demande se fait sur l'ANEF, qui affiche les pièces selon la situation.",
  },
  "naturalisation": {
    source: { label: "Service-public : naturalisation par décret", url: SP + "F2213" },
    cerfa: [{ num: "12753", label: "Demande de naturalisation (2 exemplaires si envoi papier)" }],
    docs: [
      "Timbre fiscal de 255 €",
      "Copie recto-verso du titre de séjour en cours",
      "Passeport ou pièce d'identité officielle",
      "Actes d'état civil en copie intégrale et en original (un acte français doit avoir moins de 3 mois)",
      "Justificatifs de domicile",
      "Justificatifs de ressources et d'impôts",
      "Diplôme ou attestation de niveau de français",
      "Attestation de réussite à l'examen civique",
      "Selon la situation : pièces du couple, du divorce ou du veuvage, des enfants mineurs",
      "Si en France depuis moins de 10 ans : extrait de casier judiciaire du pays étranger",
      "Traduction par un traducteur agréé de chaque document étranger (original de la traduction)",
      "Envoi papier : 2 photos 35 x 45 mm (nom, prénom, date de naissance au dos)",
    ],
  },
  "nat-mariage": {
    source: { label: "Service-public : nationalité par mariage", url: SP + "F2726" },
    cerfa: [{ num: "15277", label: "Déclaration de nationalité par mariage (2 exemplaires)" }],
    docs: [
      "Formulaire 15277 en 2 exemplaires, signé par les deux époux, avec 2 photos d'identité",
      "Timbre fiscal de 255 €",
      "Copie de la pièce d'identité et du titre de séjour",
      "Justificatif de domicile récent",
      "Acte de naissance original (avec les noms des parents)",
      "Acte de mariage original de moins de 3 mois (mariage à l'étranger : transcription consulaire de moins de 3 mois)",
      "Si mariage précédent : actes et jugement de divorce ou acte de décès",
      "Preuve de la nationalité française du conjoint",
      "Preuves que la vie commune continue (avis d'impôt commun, actes de naissance des enfants, document récent aux deux noms)",
      "Marié depuis moins de 5 ans : preuve de 3 ans de résidence régulière en France depuis le mariage",
      "Diplôme ou attestation de niveau de français",
      "Traduction agréée de chaque document étranger",
    ],
  },
  "cnf": {
    source: { label: "Service-public : certificat de nationalité française", url: SP + "F1051" },
    cerfa: [{ num: "16237", label: "Demande de certificat de nationalité française" }],
    docs: [
      "Acte de naissance en copie intégrale et en original",
      "Pièce d'identité (copie lisible, original à montrer)",
      "Photo d'identité récente en couleur",
      "Justificatif de domicile : dernier avis d'impôt, ou facture (électricité, gaz, téléphone, internet) ou quittance de loyer de moins de 3 mois",
      "Hébergé : attestation d'hébergement signée, pièce d'identité et justificatif de domicile de l'hébergeant",
      "Preuves de la nationalité française selon le cas : actes de naissance des parents ou grands-parents nés en France, actes de mariage, décret ou déclaration de nationalité, jugement",
      "Traduction par un traducteur agréé ; légalisation ou apostille si besoin",
    ],
    note: "Démarche gratuite, au tribunal judiciaire du domicile.",
  },
  /* ---------- Famille & état civil ---------- */
  "regroupement": {
    source: { label: "Service-public : regroupement familial", url: SP + "F11166" },
    docs: [
      "Formulaire de demande (en ligne ou papier)",
      "Copie recto-verso du titre de séjour (au moins 1 an) ou attestation de demande de renouvellement",
      "Copies intégrales : acte de mariage, acte de naissance du demandeur, du conjoint et de chaque enfant",
      "Si le pays autorise la polygamie : jugements de divorce et déclaration de non-polygamie",
      "Enfants : jugements de garde ou d'autorité parentale, accord de l'autre parent (signature authentifiée), jugement d'adoption, livret de famille…",
      "Ressources des 12 derniers mois (salarié : avis d'impôt, contrat ou attestation de travail de moins de 3 mois, bulletins de salaire)",
      "Logement : justificatif de domicile de moins de 3 mois, bail et dernière quittance (ou acte de propriété)",
      "Traduction agréée des documents étrangers",
    ],
    note: "Les Algériens suivent des règles à part (même page).",
  },
  "etat-civil": {
    source: { label: "Service-public : acte de naissance", url: SP + "F1427" },
    docs: [
      "Né en France : demande en ligne gratuite ou à la mairie du lieu de naissance",
      "Né à l'étranger et Français : demande en ligne au Service central d'état civil (Nantes), environ 30 jours",
      "Informations à donner : nom, prénoms, date et lieu de naissance, noms et prénoms des parents",
      "Sur place : pièce d'identité",
    ],
    note: "Copie intégrale ou extrait avec filiation : seulement pour la personne, son conjoint, ses parents ou ses enfants.",
  },
  /* ---------- Identité & véhicules ---------- */
  "echange-permis": {
    source: { label: "Service-public : échange d'un permis hors Europe", url: SP + "F1460" },
    docs: [
      "Photo couleur recto-verso du permis étranger original",
      "Traduction du permis s'il n'est pas en français (traducteur habilité ou ambassade ; légalisée si faite à l'étranger)",
      "Pièce d'identité",
      "Justificatif de domicile de moins de 6 mois",
      "Titre de séjour (ou vignette OFII sur le passeport)",
      "Code photo-signature numérique",
      "Attestation des droits à conduire du pays du permis, de moins de 6 mois, traduite",
      "Si la personne n'a pas la nationalité du pays du permis : preuve qu'elle y vivait (contrat de travail, fiches de paie…)",
      "Timbre fiscal de 40 €",
    ],
    note: "Demande en ligne sur le site de l'ANTS.",
  },
  "carte-grise": {
    source: { label: "Service-public : immatriculer un véhicule d'occasion", url: SP + "F1050" },
    cerfa: [{ num: "13750", label: "Demande de certificat d'immatriculation" }, { num: "15776", label: "Certificat de cession (rempli par le vendeur et l'acheteur)" }],
    docs: [
      "Code de cession donné par le vendeur (sinon numéro de formule et date de la carte grise)",
      "Ancienne carte grise barrée « vendu le … », datée et signée par le vendeur",
      "Certificat de cession 15776 signé par le vendeur et l'acheteur",
      "Contrôle technique de moins de 6 mois (voiture de plus de 4 ans)",
      "Justificatif de domicile de moins de 6 mois",
      "Si on fait la démarche pour quelqu'un : mandat signé et sa pièce d'identité",
      "Carte bancaire pour payer les taxes",
    ],
  },
  "permis-perdu": {
    source: { label: "Service-public : perte du permis de conduire", url: SP + "F1727" },
    docs: [
      "Code photo-signature numérique",
      "Pièce d'identité",
      "Justificatif de domicile de moins de 6 mois",
      "Étranger hors Europe : titre de séjour en cours de validité",
      "Permis poids lourd (C ou D) : avis médical (cerfa 14880)",
      "Timbre fiscal de 25 €",
    ],
    note: "La déclaration de perte se fait en ligne sur l'ANTS en même temps. Vol ou permis abîmé : fiche différente.",
  },
  "cni-passeport": {
    source: { label: "Service-public : carte d'identité (majeur)", url: SP + "F1341" },
    extra: [{ label: "Passeport (première demande)", url: SP + "F14929" }, { label: "Renouvellement de carte d'identité", url: SP + "F21089" }, { label: "Renouvellement de passeport", url: SP + "F21091" }],
    docs: [
      "Photo d'identité de moins de 6 mois, aux normes",
      "Justificatif de domicile de moins d'1 an",
      "Numéro de pré-demande en ligne (si faite)",
      "Ancienne carte ou passeport (valide ou périmé depuis moins de 5 ans)",
      "Sinon : acte de naissance de moins de 3 mois (sauf si la mairie de naissance est dématérialisée) et preuve de nationalité française si besoin",
      "Passeport : timbre fiscal de 86 €",
    ],
    note: "Rendez-vous en mairie pour les empreintes.",
  },
  /* ---------- Justice ---------- */
  "casier": {
    source: { label: "Service-public : extrait de casier judiciaire (bulletin n°3)", url: SP + "F1420" },
    cerfa: [{ num: "10071", label: "Demande par courrier" }],
    docs: [
      "En ligne : rien à envoyer pour une personne née en France (avec FranceConnect)",
      "Sans FranceConnect ou né à l'étranger : copie de la pièce d'identité (carte ou passeport)",
      "Par courrier : formulaire 10071 + copie recto-verso de la pièce d'identité (né à l'étranger : de préférence un document avec la filiation)",
    ],
    note: "Gratuit. Réservé à la personne elle-même.",
  },
  "aide-juri": {
    source: { label: "Service-public : aide juridictionnelle", url: SP + "F18074" },
    cerfa: [{ num: "16146", label: "Demande d'aide juridictionnelle" }],
    docs: [
      "Justificatif de domicile de moins de 3 mois (hébergé : + attestation d'hébergement)",
      "Pièce d'identité (étranger : tout document prouvant l'identité et la résidence en France)",
      "Livret de famille à jour si enfants",
      "Dernier avis d'impôt",
      "Sans avis d'impôt ou si les revenus ont changé : justificatifs de revenus des 6 derniers mois",
      "Attestation de l'assurance (protection juridique) qu'elle ne prend pas en charge",
      "Épargne ou bien immobilier (hors résidence principale) : justificatif de la valeur",
      "Selon l'affaire : convocation, décision de justice, accord de l'avocat",
    ],
  },
  /* ---------- Travail & entreprise ---------- */
  "france-travail": {
    source: { label: "Service-public : s'inscrire à France Travail", url: SP + "R49998" },
    docs: [
      "Pièce d'identité",
      "Numéro de sécurité sociale (carte Vitale)",
      "Justificatif de domicile",
      "Étranger : titre de séjour qui autorise à travailler",
      "Adresse e-mail",
      "CV, diplômes, certificats de travail, attestation employeur, derniers bulletins de salaire",
      "RIB",
    ],
    note: "Pas besoin de refournir les documents si la dernière inscription a moins de 6 mois.",
  },
  "micro": {
    source: { label: "Service-public Entreprendre : créer une micro-entreprise", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F36746" },
    docs: [
      "Copie de la pièce d'identité",
      "Justificatif de l'adresse de l'entreprise (facture d'eau, d'électricité ou de gaz)",
      "Déclaration sur l'honneur de non-condamnation et de filiation, signée",
      "Activité réglementée : diplôme ou autorisation d'exercer",
      "Marié sous la communauté : attestation d'information sur les dettes professionnelles signée",
      "Conjoint qui travaille dans l'entreprise : attestation du statut choisi + acte de mariage ou de Pacs",
    ],
    note: "Démarche en ligne sur le guichet des formalités des entreprises, gratuite.",
  },
  "cv": { source: null, docs: [], note: "Pas une démarche officielle : liste des informations à demander au client." },
  "lettre-motiv": { source: null, docs: [], note: "Pas une démarche officielle : liste des informations à demander au client." },
  /* ---------- Santé, retraite, logement ---------- */
  "css": {
    source: { label: "Service-public : complémentaire santé solidaire", url: SP + "F10027" },
    cerfa: [{ num: "12504", label: "Demande par courrier" }],
    docs: [
      "Dernier avis d'impôt ou de situation déclarative (Asdir)",
      "Avis de taxe foncière et avis de taxe d'habitation (si concerné)",
      "A vécu à l'étranger dans les 12 derniers mois : justificatif de situation fiscale et sociale de chaque pays",
      "Demandeur du RSA : attestation de la CAF ou de la MSA",
    ],
    note: "Demande en ligne sur le compte Ameli ou par courrier.",
  },
  "retraite": {
    source: { label: "Service-public : je prépare ma retraite", url: SP + "F17904" },
    extra: [{ label: "Liste personnalisée des justificatifs (info-retraite)", url: "https://www.info-retraite.fr/portail-info/justificatifs-demarches" }],
    docs: [],
    note: "La liste dépend de la situation : la générer avec l'outil « Mes justificatifs » d'info-retraite. Demande au moins 5 mois avant le départ.",
  },
  "logement-social": {
    source: { label: "Service-public : demande de logement social", url: SP + "F10007" },
    cerfa: [{ num: "14069", label: "Demande de logement social" }],
    docs: [
      "Copie recto-verso de la carte d'identité ou du passeport (obligatoire)",
      "Étranger : titre de séjour ou récépissé (obligatoire)",
      "Pièces d'identité des autres personnes du foyer",
      "Avis d'impôt de chaque personne (si revenus en baisse d'au moins 10 % : justificatifs des 12 derniers mois)",
      "Bulletins de salaire",
      "Livret de famille ou actes de naissance des enfants",
      "Selon le cas : jugement de divorce, attestation de Pacs, certificat de grossesse, carte d'invalidité, quittance de loyer",
    ],
  },
  /* ---------- CAF ---------- */
  "caf-logement": {
    source: { label: "Service-public : aide au logement (ALS)", url: SP + "F1280" },
    docs: [
      "Copie recto-verso de la carte d'identité ou du passeport ; étranger : titre de séjour en cours de validité",
      "RIB au nom du demandeur",
      "Attestation de loyer remplie, datée et signée par le propriétaire (en foyer : par le gestionnaire)",
    ],
    note: "Demande en ligne sur caf.fr, pièces à scanner.",
  },
  "caf": {
    source: { label: "Service-public : RSA (25 ans et plus)", url: SP + "F19778" },
    extra: [{ label: "Faire la demande en ligne (CAF)", url: SP + "R50282" }],
    cerfa: [{ num: "15481", label: "Demande de RSA (salarié) — 15482 si non salarié, + 14130" }],
    docs: [
      "Justificatifs de toutes les ressources des 3 derniers mois",
    ],
    note: "La liste complète des pièces est en dernière page du formulaire 15481 (sur caf.fr). Étranger hors Europe : 5 ans de titre de séjour autorisant à travailler (ou carte de résident, réfugié…).",
  },
  "caf-prime": {
    source: { label: "Service-public : prime d'activité", url: SP + "F2882" },
    docs: [],
    note: "Pas de liste officielle de pièces : la demande se fait en ligne sur caf.fr, les ressources sont en partie préremplies.",
  },
  "caf-famille": {
    source: { label: "Service-public : je deviens parent", url: SP + "F16225" },
    extra: [{ label: "Demande d'allocations familiales (CAF)", url: SP + "R50656" }],
    docs: [
      "Grossesse : déclaration de grossesse (les 2 volets bleus à la CAF), avant la 14e semaine",
      "Naissance : déclaration de naissance en ligne à la CAF",
    ],
    note: "Pas de liste officielle de pièces pour les allocations familiales et l'allocation de rentrée scolaire.",
  },
  "caf-trimestrielle": {
    source: { label: "Service-public : vérifier sa déclaration trimestrielle", url: SP + "R50217" },
    docs: [
      "Rien à envoyer : la déclaration est préremplie (salaires, allocations, retraites)",
      "Ajouter les ressources qui manquent, par exemple une pension alimentaire",
    ],
    note: "Les mois pris en compte sont décalés (ex. déclaration de mars = novembre à janvier).",
  },
  "caf-changement": {
    source: { label: "Service-public : aide au logement (changement de situation)", url: SP + "F1280" },
    docs: [
      "Le document qui prouve le changement, à scanner dans l'espace CAF (ex. acte de naissance, décision de France Travail)",
      "Déménagement : déclaration de changement d'adresse en ligne",
    ],
  },
  "caf-trop-percu": {
    source: { label: "Service-public : RSA (trop-perçu, remise de dette)", url: SP + "F19778" },
    docs: [
      "Contester : recours dans les 2 mois, avec le motif et une copie de la décision",
      "Remise de dette : courrier à la commission de recours amiable de la CAF",
    ],
    note: "Pas de liste officielle de pièces : joindre ce qui prouve la situation (ressources, charges).",
  },
  "caf-controle": {
    source: null,
    docs: [],
    note: "Pas de page officielle qui liste les documents d'un contrôle CAF.",
  },
  /* ---------- Impôts ---------- */
  "impots": {
    source: { label: "Service-public : déclaration de revenus", url: SP + "F358" },
    cerfa: [{ num: "2042", label: "Déclaration de revenus (papier)" }],
    docs: [
      "Numéro fiscal et numéro d'accès en ligne (sur la dernière déclaration)",
      "Tous les revenus de l'année précédente : salaires, retraites, allocations chômage, pensions alimentaires reçues, revenus fonciers…",
      "Changements de situation : mariage, Pacs, naissance, séparation, déménagement",
      "Coordonnées bancaires",
      "Charges : pensions alimentaires versées, dons, frais de garde d'enfant de moins de 6 ans, emploi à domicile",
      "Frais réels si choisis : le détail des frais",
    ],
    note: "Les justificatifs se gardent 3 ans, ils ne s'envoient que sur demande.",
  },
  "impots-premiere": {
    source: { label: "impots.gouv : c'est ma première déclaration", url: "https://www.impots.gouv.fr/particulier/questions/cest-ma-premiere-declaration-que-dois-je-declarer" },
    docs: [
      "État civil, adresse, situation de famille",
      "Coordonnées bancaires",
      "Tous les revenus de l'année précédente (salaires, jobs étudiants, stages, allocations…)",
      "Charges : pensions versées, dons, frais de garde, emploi à domicile",
    ],
    note: "Première déclaration sur papier si la personne n'était pas rattachée au foyer de ses parents l'année d'avant.",
  },
  "impots-biens": {
    source: { label: "impots.gouv : informations à déclarer (biens immobiliers)", url: "https://www.impots.gouv.fr/particulier/questions/quelles-sont-les-informations-declarer-le-service-en-ligne-biens-immobiliers" },
    docs: [
      "Pour chaque logement, cave, garage : comment il est occupé (résidence principale, secondaire, loué, prêté, vide)",
      "Occupants : nom, prénom, date et lieu de naissance",
      "Logement vide : la raison",
      "Loyer mensuel hors charges (facultatif)",
    ],
  },
  "impots-source": {
    source: { label: "impots.gouv : baisser son taux de prélèvement", url: "https://www.impots.gouv.fr/particulier/questions/comment-puis-je-diminuer-mon-taux-de-prelevement-la-source-jusqua-quand-ce" },
    docs: [
      "Une estimation des revenus et des charges de l'année en cours",
    ],
    note: "Baisse possible seulement si l'écart est de plus de 5 %.",
  },
  "impots-reclamation": {
    source: { label: "impots.gouv : contester son impôt", url: "https://www.impots.gouv.fr/particulier/questions/comment-puis-je-contester-mon-impot-et-qui-dois-je-adresser-ma-demande" },
    docs: [
      "Les coordonnées du contribuable et le motif de la réclamation",
      "Les justificatifs qui prouvent l'erreur",
    ],
    note: "Impôt sur le revenu : jusqu'au 31 décembre de la 2e année après la mise en recouvrement. En ligne par la messagerie de l'espace Finances publiques.",
  },
  "impots-delai": {
    source: { label: "Service-public : délais de paiement", url: SP + "R79107" },
    extra: [{ label: "impots.gouv : remise gracieuse", url: "https://www.impots.gouv.fr/particulier/questions/comment-faire-une-demande-de-remise-gracieuse" }],
    docs: [
      "Délai : formulaire « difficultés de paiement » 4805-S-SD rempli + RIB",
      "Remise gracieuse : justificatifs des ressources de toutes les personnes du foyer",
      "Remise gracieuse : justificatifs des dépenses indispensables (loyer, nourriture, santé, assurances, transport)",
    ],
    note: "La demande de remise ne suspend pas le paiement.",
  },
  "impots-avis": {
    source: { label: "impots.gouv : obtenir une copie de l'avis", url: "https://www.impots.gouv.fr/particulier/questions/jai-perdu-mon-avis-dimpot-sur-le-revenu-puis-je-en-obtenir-une-copie" },
    docs: [
      "Rien à fournir : l'avis est dans l'espace Finances publiques, onglet « Documents »",
      "Il faut le numéro fiscal et le mot de passe de l'espace",
    ],
  },
  "impots-numero": {
    source: { label: "impots.gouv : créer son espace Finances publiques", url: "https://www.impots.gouv.fr/particulier/questions/comment-creer-mon-espace-finances-publiques" },
    docs: [
      "Numéro fiscal (13 chiffres, en haut de la déclaration ou de l'avis d'impôt)",
      "Numéro d'accès en ligne (sur la dernière déclaration)",
      "Revenu fiscal de référence du dernier avis",
      "Adresse e-mail",
      "Numéro fiscal perdu : lien « Numéro fiscal oublié » sur impots.gouv, ou téléphone 0 809 401 401",
      "Jamais déclaré : faire d'abord une première déclaration papier",
    ],
  },
};

/* Fiche de pièces pour une démarche : précise si possible, sinon indicative */
/* ---------- Fiches réservées à l'équipe ----------
   Demandées par les conseillers. Elles n'existent que dans « Outils » : pas de prix,
   rien côté client (ce fichier n'est chargé que dans l'espace conseiller).
   avant = à vérifier avant de commencer ; envoi = où envoyer ; voir = fiches liées ;
   mots = mots de recherche en plus ; message = texte à copier pour le client. */
const DEMARCHES_EQUIPE = [
  { id: "neph", cat: "identite", title: "Retrouver ou réactiver son numéro de permis (NEPH)",
    summary: "Le NEPH est le numéro de dossier du permis. Il faut l'avoir pour passer le code et la conduite.",
    delay: "de 1 à 5 jours, jusqu'à un mois si le dossier est incomplet", mots: "code de la route conduite auto-école examen ANTS numéro perdu" },
  { id: "rdv-empreintes-31", cat: "sejour", title: "Rendez-vous d'empreintes pour le titre de séjour (Haute-Garonne)",
    summary: "Après la pré-demande de titre de séjour, la préfecture envoie un e-mail : il faut prendre rendez-vous pour l'enregistrement biométrique. L'étude du dossier commence après.",
    delay: "selon les rendez-vous disponibles", mots: "biométrie biométrique préfecture Toulouse 31 pré-demande rdv convocation photo" },
  { id: "cir-volontaire", cat: "sejour", title: "Demander à signer le contrat d'intégration (CIR)",
    summary: "Pour une personne en règle qui n'a pas signé le contrat d'intégration républicaine à son arrivée et veut le faire maintenant.",
    delay: "non indiqué par l'OFII", mots: "OFII volontaire intégration républicaine formulaire" },
];
Object.assign(PIECES, {
  // Page officielle lue le 24/12/2026
  "neph": {
    titre: "Faire la demande en ligne",
    source: { label: "Ministère de l'Intérieur : communication ou réactivation du NEPH", url: "https://demarche.numerique.gouv.fr/commencer/https-www-demarches-simplifiees-fr-communication-r" },
    avant: [
      "Chercher d'abord le numéro sur le permis, l'attestation d'inscription de l'ANTS ou le livret numérique",
      "La personne doit s'être inscrite au permis il y a moins de 5 ans",
      "Jamais inscrite, ou permis annulé ou invalidé : ce n'est pas cette démarche, il faut une nouvelle inscription sur le site de l'ANTS",
    ],
    docs: ["Pièce d'identité, recto et verso", "Facultatif : un mandat, si quelqu'un fait la demande à la place de la personne", "Facultatif : tout document utile au dossier"],
    extra: [{ label: "ANTS : s'inscrire au permis de conduire", url: "https://ants.gouv.fr/" }],
    message: "Bonjour,\n\nPour retrouver votre numéro de permis (NEPH), j'ai besoin de votre pièce d'identité, recto et verso.\n\nVous pouvez la prendre en photo ici, dans la conversation.",
  },
  // E-mail type de la préfecture de la Haute-Garonne, liens vérifiés le 24/12/2026
  "rdv-empreintes-31": {
    titre: "Prendre le rendez-vous",
    source: { label: "Préfecture de la Haute-Garonne : rendez-vous d'enregistrement biométrique", url: "https://www.rdv-prefecture.interieur.gouv.fr/rdvpref/reservation/demarche/4347/" },
    avant: [
      "Seulement pour la Haute-Garonne : chaque préfecture a son propre lien",
      "La personne doit avoir reçu l'e-mail de la préfecture après sa pré-demande",
      "Un rendez-vous par personne, et chacun doit venir lui-même",
    ],
    docs: [
      "Passeport original (sinon : carte d'identité, carte consulaire, ou certificat consulaire de nationalité avec photo)",
      "Acte de naissance original, et le jugement supplétif s'il y en a un",
      "Deux photos d'identité de moins de 6 mois, sans lunettes, tête nue, sur fond gris clair ou bleu clair (le fond blanc est interdit)",
    ],
    note: "Il faut apporter les originaux, pas des copies.",
    extra: [{ label: "Service-public : règles de la photo d'identité", url: SP + "F10619" }],
    message: "Bonjour,\n\nLa préfecture de la Haute-Garonne vous demande de prendre rendez-vous pour vos empreintes. Chaque personne doit avoir son rendez-vous et venir elle-même.\n\nLe rendez-vous se prend ici : https://www.rdv-prefecture.interieur.gouv.fr/rdvpref/reservation/demarche/4347/\n\nÀ apporter, en original :\n- Votre passeport (sinon : carte d'identité, carte consulaire, ou certificat consulaire de nationalité avec photo)\n- Votre acte de naissance, et le jugement supplétif si vous en avez un\n- Deux photos d'identité de moins de 6 mois, sans lunettes, tête nue, sur fond gris clair ou bleu clair (pas de fond blanc)",
  },
  // Page et formulaire de l'OFII lus le 24/12/2026 ; adresse : annuaire service-public.gouv.fr
  "cir-volontaire": {
    titre: "Formulaire et page officielle",
    source: { label: "OFII : formulaire de demande de signature du CIR (PDF)", url: "https://www.ofii.fr/wp-content/uploads/2020/07/Formulaire_CIR_volontaire.pdf" },
    extra: [{ label: "OFII : conditions (partie « Vous souhaitez signer un CIR ? »)", url: "https://www.ofii.fr/procedure/accueil-integration/" }],
    avant: [
      "La personne n'a jamais été convoquée par l'OFII pour son premier titre de séjour",
      "Pas possible si le titre porte la mention visiteur, étudiant, stagiaire ou travailleur temporaire (CDD ou détachement)",
      "Pas possible non plus pour certains jeunes nés en France, avec une carte « vie privée et familiale » : voir la page de l'OFII",
    ],
    docs: ["Formulaire rempli, daté et signé par la personne", "Copie du titre de séjour, recto et verso"],
    envoi: {
      texte: "À l'OFII du lieu de résidence, pas à la préfecture. Pour la Haute-Garonne et les départements 09, 12, 32, 46, 65, 81 et 82 :",
      lignes: ["OFII – Direction territoriale de Toulouse", "Bureau de l'accueil et de l'intégration", "7 rue Arthur-Rimbaud, CS 40310", "31203 Toulouse Cedex 2"],
    },
    voir: ["cs-pluri"],
    message: "Bonjour,\n\nPour demander à signer le contrat d'intégration républicaine (CIR), j'ai besoin de votre titre de séjour, recto et verso.\n\nVous pouvez le prendre en photo ici, dans la conversation. Il y aura ensuite un formulaire à signer.",
  },
});

function piecesOf(d) {
  const p = PIECES[d.id] || {};
  const precise = (p.docs || []).length > 0;
  return {
    precise,
    docs: precise ? p.docs : d.docs,
    source: p.source === undefined ? (d.official || null) : p.source,
    extra: p.extra || [],
    cerfa: p.cerfa || d.cerfa || [],
    note: p.note || "",
    titre: p.titre || "", avant: p.avant || [], envoi: p.envoi || null, voir: p.voir || [], message: p.message || "",
  };
}
