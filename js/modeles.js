/* =========================================================
   Messages tout prêts du conseiller.
   {prenom} = prénom du client, {conseiller} = prénom du conseiller.
   Les [crochets] sont des passages à compléter : ils sont
   sélectionnés tout seuls pour être remplacés en tapant.
   Pour ajouter un message : copier une ligne { titre, texte }.
   ========================================================= */
const MODELES = [
  { groupe: "Accueil", icone: "hand", messages: [
    { titre: "Prise en charge du dossier", texte:
`Bonjour {prenom},

Je suis {conseiller}, votre conseiller chez Papiers & Démarches. J'ai bien reçu votre demande et je m'occupe de votre dossier.

Je reviens vers vous très vite avec la marche à suivre. Vous pouvez m'écrire ici à tout moment.` },
  ]},
  { groupe: "Pièces", icone: "files", messages: [
    { titre: "Liste des pièces à fournir", texte:
`Bonjour {prenom},

Pour avancer sur votre dossier, j'ai besoin des documents suivants :
- [pièce d'identité (recto et verso)]
- [justificatif de domicile de moins de 3 mois]
- [autre document]

Vous pouvez simplement les prendre en photo avec le bouton appareil photo, ici dans la conversation : ils seront redressés comme un scan.` },
    { titre: "Document illisible", texte:
`Bonjour {prenom},

Merci pour votre envoi. Malheureusement, le document [nom du document] n'est pas assez lisible.

Pouvez-vous le reprendre en photo, posé bien à plat, à la lumière du jour et sans reflet ? Merci beaucoup.` },
    { titre: "Document bien reçu", texte:
`Merci {prenom}, j'ai bien reçu votre document. Je l'ajoute à votre dossier.` },
    { titre: "Il manque encore des pièces", texte:
`Bonjour {prenom},

Votre dossier avance bien. Il me manque encore :
- [document manquant]

Dès que je l'ai, je peux continuer la démarche.` },
  ]},
  { groupe: "Démarches", icone: "file-pen", messages: [
    { titre: "Je prépare le formulaire (CERFA)", texte:
`Bonjour {prenom},

J'ai tout ce qu'il me faut. Je prépare maintenant le formulaire [numéro ou nom du CERFA] et je vous l'envoie ici dès qu'il est prêt.` },
    { titre: "Document à signer", texte:
`Bonjour {prenom},

Je vous envoie ici le document à signer.

Il suffit de l'imprimer, de le signer à l'endroit indiqué, puis de m'envoyer la photo ici. Si vous n'avez pas d'imprimante, dites-le-moi : nous trouverons une solution.` },
    { titre: "Dossier envoyé à l'organisme", texte:
`Bonne nouvelle {prenom} : votre dossier a été envoyé à [nom de l'organisme] le [date].

Je vous préviens ici dès que nous avons une réponse. Si vous recevez un courrier de leur part entre-temps, envoyez-m'en simplement la photo.` },
    { titre: "En attente de réponse", texte:
`Bonjour {prenom},

Votre dossier est bien en cours de traitement chez [nom de l'organisme]. Le délai de réponse habituel est d'environ [délai].

Je reste attentif et je vous tiens au courant. Vous n'avez rien à faire pour le moment.` },
    { titre: "Proposer un rendez-vous", texte:
`Bonjour {prenom},

Pour avancer plus vite, je vous propose un rendez-vous [téléphonique / en agence] le [jour] à [heure].

Cela vous convient-il ? Sinon, indiquez-moi vos disponibilités.` },
  ]},
  { groupe: "Paiement", icone: "wallet", messages: [
    { titre: "Tarif de la démarche", texte:
`Bonjour {prenom},

Pour cette démarche, notre tarif est de [montant] €. Il comprend [ce qui est compris].

Si vous êtes d'accord, je commence dès que vous me le confirmez.` },
    { titre: "Acompte avant de commencer", texte:
`Bonjour {prenom},

Pour lancer votre dossier, nous demandons un acompte de [montant] €. Le reste, [montant] €, sera à régler [à la fin de la démarche].

Dès réception de l'acompte, je commence le travail.` },
    { titre: "Paiement bien reçu", texte:
`Merci {prenom}, j'ai bien reçu votre paiement de [montant] €. Je m'occupe de votre dossier.` },
  ]},
  { groupe: "Suivi et fin", icone: "flag", messages: [
    { titre: "Relance (pas de nouvelles)", texte:
`Bonjour {prenom},

Je n'ai pas eu de nouvelles de votre part depuis quelques jours. Avez-vous pu [rassembler les documents demandés] ?

Si vous avez une difficulté, dites-le-moi : je suis là pour vous aider.` },
    { titre: "Dossier terminé", texte:
`Bonjour {prenom},

Votre démarche est terminée : [résultat de la démarche].

Je vais clôturer ce dossier. Vous pourrez toujours relire cette conversation, et si vous avez une nouvelle démarche, il suffit de faire une nouvelle demande.

Merci de votre confiance, et à bientôt.
{conseiller}` },
  ]},
];
