/* =========================================================
   Mode d'emploi de l'équipe, dans l'espace conseiller.
   Chacun voit celui de son rôle ; l'administrateur peut lire les deux.
   Quatre vues : ce que je peux faire, qui fait quoi (conseiller / gérant), alertes, questions.
   Route : #/admin/aide[/<vue>]
   À tenir à jour quand un droit, un bouton ou une règle d'alerte change.
   ========================================================= */
const Guide = (() => {
  const C = "conseiller", G = "gerant";

  /* Ce que je peux faire : [titre, icône, rôles, étapes, écran, nom de l'écran] */
  const FICHES = [
    ["Les clients", [
      ["Prendre une nouvelle demande", "inbox", [C, G], ["Ouvrez « Demandes » : les nouvelles demandes y arrivent.", "Touchez la demande pour la lire.", "Touchez « Accepter la demande ».", "Vous devenez le responsable du dossier : le client peut vous écrire."], "chat", "Demandes"],
      ["Écrire au client", "message-circle", [C, G], ["Ouvrez son dossier.", "Écrivez dans la case du bas, puis touchez la flèche.", "« ✓ Envoyé » s'affiche sous votre message : il est bien parti.", "L'icône avec un petit texte propose des messages tout prêts."], "chat", "Demandes"],
      ["Voir et recadrer un document reçu", "crop", [C, G], ["Ouvrez le dossier, puis « Documents ».", "Touchez « Ouvrir » pour le voir en grand.", "« Recadrer » permet de refaire le cadrage. Si la photo d'origine a été gardée, vous repartez de la photo entière.", "« Refuser » demande au client d'en envoyer un nouveau."], "chat", "Demandes"],
      ["Envoyer un document au client", "paperclip", [C, G], ["Dans le dossier, touchez le trombone.", "Choisissez un PDF ou prenez une photo.", "Vérifiez l'aperçu, puis touchez « Envoyer »."], "chat", "Demandes"],
      ["Proposer un appel téléphonique", "phone", [C, G], ["Dans le dossier, touchez l'icône du téléphone.", "Indiquez vos disponibilités.", "Le client choisit l'heure et confirme son numéro."], "chat", "Demandes"],
      ["Remplir la fiche d'un client", "id-card", [C, G], ["Touchez les initiales du client, ou « Fiche client » dans son dossier.", "Notez ses numéros utiles et vos commentaires.", "Toute l'équipe peut lire cette fiche. Le client ne la voit jamais."], "clients", "Clients"],
      ["Passer un dossier à un collègue", "forward", [C, G], ["Ouvrez le dossier dont vous êtes responsable.", "Touchez « Transférer à… » et choisissez le collègue.", "Il devient le responsable à votre place."], "chat", "Demandes"],
      ["Clôturer un dossier", "lock", [C, G], ["Quand le travail est fini, touchez « Clôturer le dossier ».", "Le client peut relire la conversation, mais plus y écrire.", "Vous pouvez le rouvrir plus tard avec « Rouvrir le dossier »."], "chat", "Demandes"],
    ]],
    ["Les prix et les paiements", [
      ["Faire un devis", "file-text", [C, G], ["Dans le dossier, touchez l'icône du devis.", "Cochez les prestations : les prix sont déjà fixés.", "Touchez « Voir et envoyer », vérifiez, puis envoyez.", "Le devis reste « En attente de l'accord du client » jusqu'à sa réponse."], "chat", "Demandes"],
      ["Demander un prix qui manque", "tag", [C], ["Ouvrez « Faire un devis », puis descendez à « Une prestation manque ? ».", "Écrivez la prestation, puis touchez « Demander un tarif au gérant ».", "La demande s'affiche « en attente de la réponse du gérant » : ne la renvoyez pas.", "Sa réponse arrive dans le dossier. Rouvrez le devis : le prix accordé y est."], "chat", "Demandes"],
      ["Répondre à une demande de prix", "tag", [G], ["Ouvrez le dossier : la demande est au-dessus de la zone d'écriture.", "Écrivez le prix.", "Choisissez : pour tous les clients (ajouté à la liste) ou pour ce client seulement.", "Touchez « Accorder ce tarif » ou « Refuser ». Le conseiller est prévenu."], "chat", "Demandes"],
      ["Changer les prix", "badge-euro", [G], ["Ouvrez « Tarifs ».", "Modifiez un prix, ou ajoutez une prestation.", "Les conseillers voient le nouveau prix dans leurs prochains devis."], "tarifs", "Tarifs"],
      ["Demander un paiement", "credit-card", [C, G], ["Dans le dossier, touchez l'icône de la carte bancaire.", "Indiquez le montant et la démarche concernée.", "Le client voit un bouton « Payer ». Vous êtes prévenu quand il a payé."], "chat", "Demandes"],
      ["Répondre à une demande de remboursement", "undo-2", [C, G], ["Ouvrez le dossier : la demande est sur la carte du paiement, dans la conversation.", "Pour accepter, touchez « Rembourser dans Stripe » : le remboursement se fait là-bas. Il faut un accès au compte Stripe de l'agence.", "Pour refuser, touchez « Refuser la demande ». Le client est prévenu.", "L'alerte reste tant que ce n'est ni remboursé ni refusé."], "chat", "Demandes"],
    ]],
    ["L'équipe", [
      ["Demander de l'aide à mon gérant", "shield-question", [C], ["Ouvrez le dossier concerné.", "Touchez « Demander à mon gérant ».", "Choisissez « Un prix qui manque » ou « De l'aide ».", "Vous restez responsable du client."], "chat", "Demandes"],
      ["Écrire à un collègue", "users-round", [C, G], ["Ouvrez « Équipe ».", "Écrivez au groupe, ou touchez « Nouvelle conversation » pour parler à une seule personne.", "Les clients ne voient jamais ces messages."], "messages", "Équipe"],
      ["Demander l'avis d'un collègue", "message-circle-question", [C, G], ["Ouvrez le dossier.", "Touchez « Demander l'avis d'un collègue » et choisissez la personne.", "Elle reçoit le lien du dossier et peut le lire. Vous restez responsable du client."], "chat", "Demandes"],
      ["Demander à l'administrateur", "hand-helping", [G], ["Touchez « Demander à l'administrateur » dans le menu, sur l'écran qui pose problème.", "Expliquez ce qui ne va pas. Vous pouvez joindre une capture d'écran.", "Suivez sa réponse dans « Écrire à l'administrateur »."], "support", "Mes demandes"],
      ["Réattribuer ou reprendre un dossier", "users", [G], ["Ouvrez n'importe quel dossier de l'équipe.", "« Réattribuer à… » le donne à un autre conseiller.", "« Reprendre le dossier » vous en rend responsable."], "chat", "Demandes"],
      ["Gérer les comptes des conseillers", "user-plus", [G], ["Ouvrez « Équipe », puis « Membres ».", "Vous pouvez ajouter un conseiller, changer son mot de passe ou sa couleur, le désactiver ou le supprimer.", "Le compte d'un autre gérant ne peut être modifié que par l'administrateur."], "equipe", "Membres"],
    ]],
    ["L'agence", [
      ["Traiter les dépôts en boutique", "store", [C, G], ["Ouvrez « Boutique » : les documents envoyés avec le QR code y arrivent.", "Ouvrez, enregistrez ou imprimez les documents.", "Touchez « Marquer comme traité » quand c'est fini."], "depots", "Boutique"],
      ["Trouver un formulaire ou écrire un courrier", "wrench", [C, G], ["Ouvrez « Outils ».", "Vous y trouvez les pièces à fournir, les lettres types, l'annuaire, les formulaires CERFA et le générateur de CV."], "outils", "Outils"],
      ["Trouver un avocat", "scale", [C, G], ["Ouvrez « Outils », puis « Avocats ».", "Choisissez le domaine, puis touchez le numéro ou l'e-mail.", "Ce ne sont pas des partenaires : vérifiez avant de les conseiller à un client."], "outils/avocats", "Avocats"],
      ["Imprimer votre QR code de conseiller", "qr-code", [C], ["Ouvrez « Boutique », puis touchez « Mon QR code ».", "Touchez « Voir et imprimer », puis affichez la feuille en boutique.", "Le client qui le scanne vous écrit directement. Sans réponse de votre part pendant 24 heures, ou s'il le demande, un collègue peut le prendre."], "depots", "Boutique"],
      ["Imprimer le QR code d'un conseiller", "qr-code", [G], ["Ouvrez « Boutique », puis touchez « QR code de chaque conseiller ».", "Choisissez le conseiller, puis touchez « Voir et imprimer ».", "Le client qui le scanne écrit directement à ce conseiller. Vous voyez aussi la demande."], "depots", "Boutique"],
      ["Reprendre le dossier d'un collègue absent", "hand", [C, G], ["Un dossier sans réponse depuis 24 heures apparaît en haut de « Demandes », dans « À reprendre », avec le nom de celui qui le suivait.", "Touchez « Prendre le relais ». Le client et votre collègue sont prévenus."], "chat", "Demandes"],
      ["Trouver un traducteur assermenté", "languages", [C, G], ["Ouvrez « Outils », puis « Traducteurs assermentés ».", "Choisissez la langue, puis touchez le numéro ou l'e-mail.", "La mention « Partenaire » montre ceux qui travaillent avec l'agence sur le site."], "outils/traducteurs", "Traducteurs"],
      ["Proposer un partenariat à un traducteur", "handshake", [C], ["Ouvrez « Outils », puis « Traducteurs assermentés ».", "Touchez son nom, puis « Proposer comme partenaire ».", "Votre gérant valide, puis l'e-mail part. La fiche affiche « Partenaire » quand le traducteur a accepté."], "outils/traducteurs", "Traducteurs"],
      ["Inviter un traducteur partenaire", "handshake", [G], ["Ouvrez « Outils », puis « Traducteurs assermentés ».", "Touchez son nom, puis « Inviter comme partenaire », ou « Valider et inviter » si un conseiller l'a proposé.", "L'e-mail présente l'agence et explique le partenariat : pas besoin d'appeler. Il lit les conditions et choisit son mot de passe.", "« Arrêter le partenariat » lui retire l'accès à son espace."], "outils/traducteurs", "Traducteurs"],
      ["Écrire à un traducteur et lui envoyer un fichier", "messages-square", [C, G], ["Ouvrez « Outils », puis « Traducteurs assermentés », et touchez son nom.", "Écrivez dans « Discussion », ou touchez « Joindre un fichier ».", "Choisissez le fichier entier ou l'aperçu seulement.", "Pour le papier d'un client, demandez-lui d'abord son accord, ou passez par « Faire traduire » dans son dossier."], "outils/traducteurs", "Traducteurs"],
      ["Comparer les tarifs des traducteurs", "scale", [C, G], ["Ouvrez « Outils », puis « Traducteurs assermentés ».", "Touchez « Comparer les tarifs » et choisissez la langue : l'arabe et l'espagnol ne sont jamais mélangés.", "Ce sont les prix à annoncer au client, tout compris. Le moins cher est marqué.", "Le bouton apparaît quand un traducteur a donné ses tarifs."], "outils/traducteurs", "Traducteurs"],
      ["Faire traduire un document", "languages", [C, G], ["Le client peut demander une traduction depuis l'accueil : tout arrive déjà rempli dans son dossier.", "Pendant une discussion, touchez « Demande de traduction », au-dessus de la zone d'écriture. S'il n'y a pas encore de document, le client reçoit la demande avec le tarif habituel et ajoute son papier.", "Touchez « Choisir le traducteur ». S'il a demandé lui-même la traduction, le traducteur est prévenu tout de suite. Sinon, le client donne d'abord son accord.", "Le traducteur confirme son tarif et son délai.", "Touchez « Faire le devis » : le prix du client est déjà calculé. Le client accepte ou refuse.", "Après le paiement, le traducteur travaille puis dépose la traduction.", "Ouvrez-la, relisez-la, puis touchez « Envoyer au client » ou « Demander une correction ».", "Touchez « Remercier et demander la facture » : le traducteur est remercié et vous envoie sa facture."], "chat", "Demandes"],
      ["Recevoir l'original papier d'une traduction", "mail", [C, G], ["Dans le dossier du client, au-dessus de la zone d'écriture, touchez « Demander l'original papier ».", "Remplissez le nom, la rue, le code postal et la ville, puis envoyez : le traducteur voit l'adresse en entier dans sa demande et sous votre message."], "chat", "Demandes"],
      ["Compléter les coordonnées de l'agence sur les factures", "building-2", [G], ["Ouvrez « Outils », puis « Traducteurs assermentés ».", "Remplissez « Coordonnées de l'agence sur les factures ». Sans elles, les traducteurs ne peuvent pas facturer."], "outils/traducteurs", "Traducteurs"],
      ["Régler la commission et payer un traducteur", "wallet", [G], ["La commission se règle en bas de la page « Tarifs ». Elle s'ajoute toute seule au prix du traducteur.", "Les sommes dues sont dans « Outils », puis « Traducteurs assermentés ».", "Le traducteur envoie sa facture depuis son espace. Elle s'affiche là, avec son IBAN.", "Touchez « Nom », « IBAN », « Montant » et « Référence » pour les copier, et collez-les dans l'appli de votre banque.", "Une fois le virement fait, touchez « Noter payé ». Le traducteur reçoit un e-mail de confirmation.", "Pour revoir ce qui est payé ou non, touchez le nom du traducteur : ses factures et les reçus de paiement sont dans sa fiche."], "outils/traducteurs", "Traducteurs"],
      ["Ajouter un lien utile pour l'équipe", "link", [C, G], ["Ouvrez « Outils », puis touchez « Ajouter un lien ».", "Collez l'adresse https, écrivez un titre et choisissez la section.", "Toute l'équipe le voit tout de suite. Les clients ne le voient jamais."], "outils", "Outils"],
      ["Régler les horaires et les congés", "calendar-clock", [G], ["Ouvrez « Ouverture ».", "Indiquez les horaires de chaque jour et les périodes de congés.", "Les clients sont prévenus sur le site. Les alertes ne sonnent pas pendant la fermeture."], "ouverture", "Ouverture"],
      ["Sauvegarder les dossiers sur mon ordinateur", "hard-drive-download", [G], ["Sur un ordinateur, avec Chrome ou Edge, ouvrez « Équipe », puis « Membres ».", "Touchez « Choisir le dossier ».", "Les changements sont ensuite recopiés tout seuls, tant que l'espace est ouvert."], "equipe", "Membres"],
      ["Effacer un document, une demande ou un client", "trash-2", [G], ["Ouvrez le dossier, puis « Supprimer… », ou « Effacer » sous un document.", "Attention : l'effacement est définitif."], "chat", "Demandes"],
    ]],
  ];

  /* Qui fait quoi : [action, conseiller, gérant]. true = oui, false = non, texte = oui avec une limite */
  const DROITS = [
    ["Dossiers", [
      ["Accepter une nouvelle demande", true, true],
      ["Lire les dossiers", "Les siens et ceux sans responsable", "Tous"],
      ["Écrire au client", "Dans ses dossiers", "Dans tous"],
      ["Transférer un dossier", "Les siens", "Tous"],
      ["Reprendre le dossier d'un collègue", false, true],
      ["Clôturer ou rouvrir un dossier", "Les siens et ceux sans responsable", "Tous"],
      ["Effacer définitivement", "Seulement un document qu'il a envoyé", true],
    ]],
    ["Prix", [
      ["Faire traduire un document", "Dans ses dossiers", "Dans tous"],
      ["Lire la discussion avec un traducteur", "Ses messages et les réponses pour lui", "Toute la discussion"],
      ["Valider un traducteur partenaire", "Peut le proposer", true],
      ["Voir et régler la commission, noter un traducteur payé", false, true],
      ["Faire un devis", "Dans ses dossiers", "Dans tous"],
      ["Demander un prix qui manque", true, "Il le fixe lui-même"],
      ["Fixer ou changer un prix", false, true],
      ["Répondre à une demande de remboursement", "Dans ses dossiers", "Dans tous"],
    ]],
    ["Alertes", [
      ["Voir les alertes", "Celles de ses dossiers et celles de toute l'équipe", "Toutes"],
      ["Prendre une alerte en charge", true, true],
      ["Effacer des alertes à la main", false, true],
      ["Choisir ses sonneries", true, true],
    ]],
    ["Équipe et agence", [
      ["Ajouter un lien dans les Outils", true, true],
      ["Modifier ou supprimer un lien", "Seulement les siens", "Tous"],
      ["Écrire à un collègue", true, true],
      ["Écrire à l'administrateur", "Non, il passe par son gérant", true],
      ["Ajouter ou modifier un compte conseiller", false, true],
      ["Modifier le compte d'un gérant", false, "Non, seul l'administrateur le peut"],
      ["Changer les horaires et les congés", false, true],
      ["Sauvegarder les dossiers sur son ordinateur", false, true],
    ]],
  ];

  const ENTRE = {
    conseiller: { titre: "Vous et votre gérant", demande: ["Lui demander un prix qui manque.", "Lui demander de l'aide ou un avis sur un dossier.", "Lui transférer un dossier.", "Lui écrire à tout moment dans « Équipe »."],
      recoit: ["Il répond à vos demandes de prix.", "Il peut lire vos dossiers et écrire au client à votre place.", "Il peut vous confier un dossier, ou en reprendre un.", "Il gère votre compte : mot de passe, couleur, accès."], t1: "Ce que vous pouvez lui demander", t2: "Ce qu'il peut faire pour vous" },
    gerant: { titre: "Vous et vos conseillers", demande: ["Répondre à leurs demandes de prix et d'aide.", "Lire leurs dossiers et y écrire.", "Leur confier un dossier, le réattribuer ou le reprendre.", "Créer et gérer leur compte."],
      recoit: ["Ils peuvent vous demander un prix ou de l'aide.", "Ils peuvent vous transférer un dossier.", "Ils ne peuvent pas changer les prix ni effacer un dossier.", "Ils ne peuvent pas écrire à l'administrateur : c'est vous qui faites le lien."], t1: "Ce que vous pouvez faire", t2: "Ce qu'eux peuvent faire" },
  };

  const FAQ = [
    [[C, G], "Comment savoir si mon message est parti ?", "« ✓ Envoyé » s'affiche dessous. S'il n'est pas parti, un message rouge le dit et votre texte reste dans la case."],
    [[C, G], "J'ai déjà fait une demande. Dois-je la renvoyer ?", "Non. Elle reste affichée « en attente » jusqu'à la réponse."],
    [[C], "Pourquoi je ne vois pas tous les dossiers ?", "Vous voyez vos dossiers et ceux qui n'ont pas encore de responsable. Ceux de vos collègues restent chez eux. Le gérant voit tout."],
    [[C], "Le client veut une prestation sans prix. Que faire ?", "Ouvrez « Faire un devis », puis « Demander un tarif au gérant ». Vous ne pouvez pas inventer un prix dans un devis."],
    [[C], "Je serai absent. Que faire de mes dossiers ?", "Transférez-les à un collègue, ou prévenez votre gérant : il peut les réattribuer."],
    [[C], "Le site a un problème. À qui le dire ?", "À votre gérant. C'est lui qui prévient l'administrateur."],
    [[G], "Un conseiller est absent. Que devient son client ?", "Ouvrez le dossier, puis « Réattribuer à… » ou « Reprendre le dossier »."],
    [[G], "Où arrivent les demandes de prix ?", "Dans vos alertes et dans « Équipe ». La réponse se donne dans le dossier, au-dessus de la zone d'écriture."],
    [[G], "Pourquoi je ne peux pas modifier un autre gérant ?", "Seul l'administrateur nomme les gérants et gère leur compte."],
    [[C, G], "Un client a un badge « Prioritaire ». Pourquoi ?", "Il attend une réponse depuis plus de 24 heures. Le badge disparaît dès que l'équipe répond."],
    [[C, G], "Le client parle une autre langue. Que faire ?", "Écrivez en français. S'il a choisi une autre langue, vos messages sont traduits automatiquement."],
    [[C, G], "J'ai oublié mon mot de passe.", "Sur l'écran de connexion, touchez « Mot de passe oublié ? ». Si vous avez un identifiant court, sans adresse e-mail, demandez-en un nouveau à votre responsable."],
  ];

  /* Comment marchent les alertes : [groupe, [[rôles, question, réponse]]].
     Règles : supabase/alertes-24h.sql, ouverture.sql, tarif-alertes.sql, remboursement-alertes.sql, functions/notifier */
  const ALERTES = [
    ["Quand une alerte disparaît", [
      [[C], "J'ouvre le dossier. Que devient l'alerte ?", "Elle s'efface, si vous êtes le responsable du dossier ou si personne ne l'est encore. Si vous donnez seulement votre avis à un collègue, ses alertes restent."],
      [[G], "J'ouvre un dossier. Que devient l'alerte ?", "Elle s'efface pour toute l'équipe, même si le dossier est à un conseiller. Si vous avez juste regardé, dites-le-lui : il n'aura plus l'alerte."],
      [[C, G], "Quelles alertes restent, même si j'ouvre le dossier ?", "Celles qui attendent une décision. Une demande de remboursement reste jusqu'à ce qu'elle soit remboursée ou refusée. Une demande de prix reste jusqu'à la réponse du gérant."],
      [[C, G], "Et un dépôt en boutique ?", "Son alerte reste jusqu'à ce que quelqu'un touche « Je m'en occupe » ou « Voir »."],
      [[C, G], "Que se passe-t-il si personne n'ouvre le dossier ?", "Tant que le client attend une réponse, l'alerte revient toutes les 24 heures. Le dossier porte aussi le badge « Prioritaire »."],
      [[C, G], "À quoi sert « Je m'en occupe » ?", "À dire à l'équipe que vous prenez l'alerte. Elle passe dans « Prises en charge par moi », puis s'efface au bout de 24 heures. « Voir » fait pareil et ouvre l'écran. Pour devenir responsable du client, il faut toucher « Accepter la demande » dans le dossier."],
      [[C, G], "Le client a écrit cinq fois. Pourquoi une seule alerte ?", "Son nouveau message remplace l'alerte du précédent. Tous ses messages sont bien dans le dossier."],
      [[G], "Puis-je effacer des alertes moi-même ?", "Oui. Dans « Alertes », cochez-les puis touchez « Effacer la sélection », ou « Tout effacer les alertes ». Elles s'effacent pour toute l'équipe. Les dossiers et les messages restent."],
    ]],
    ["Recevoir les alertes", [
      [[C, G], "Comment être prévenu sur mon téléphone ?", "Dans « Demandes », touchez « Activer » dans l'encadré « Activer les alertes ». Sur iPhone, installez d'abord l'appli : bouton Partager, puis « Sur l'écran d'accueil ». À faire sur chaque appareil."],
      [[C, G], "Qui est prévenu, et de quoi ?", "Une nouvelle demande et un paiement : toute l'équipe. Si le client a choisi un conseiller avec son QR code, lui seul est prévenu de la demande. Un message de client : le responsable du dossier, ou toute l'équipe s'il n'y en a pas. Un client sans réponse depuis 24 heures : toute l'équipe."],
      [[C], "Suis-je prévenu si on me confie un dossier ?", "Oui, et aussi si on vous en reprend un. Vous recevez une alerte, et un e-mail si votre adresse d'alerte est remplie."],
      [[G], "Suis-je prévenu quand un dossier change de responsable ?", "Oui, à chaque transfert ou reprise dans l'équipe, sauf si c'est vous qui l'avez fait."],
      [[G], "Pourquoi je vois des alertes qui n'ont pas sonné ?", "Vous voyez celles de toute l'équipe. Un message dans le dossier d'un conseiller ne sonne que chez lui."],
      [[C, G], "Comment changer la sonnerie ?", "Ouvrez « Alertes », puis « Mes sonneries » en bas. Vous choisissez un son pour chaque type d'alerte. Le choix vaut pour cet appareil seulement."],
      [[C, G], "Que veut dire le chiffre rouge dans le menu ?", "C'est le nombre de choses à voir ou à traiter. Il baisse tout seul quand c'est fait."],
    ]],
    ["Quand l'agence est fermée", [
      [[C, G], "Les alertes sonnent-elles ?", "Pas pour les demandes et les messages des clients. À la réouverture, tout ce qui attend revient. Les messages entre collègues arrivent quand même."],
      [[C, G], "Le client reçoit-il une réponse ?", "Oui, un message automatique lui dit que vous rouvrez « à partir de » telle heure, et que la réponse peut prendre un peu de temps. Ne lui promettez pas d'heure précise. Ce message n'est pas répété à chaque fois."],
    ]],
    ["Ce que reçoit le client", [
      [[C, G], "Est-il prévenu quand je lui écris ?", "Oui, sur son téléphone s'il a activé les alertes. S'il n'a pas lu au bout de 10 minutes, il reçoit aussi un e-mail, au plus un par heure pour chaque dossier. Votre message n'est jamais recopié dedans."],
      [[C, G], "Qui reçoit les rappels d'un appel prévu ?", "Le conseiller qui a proposé l'appel : 12 heures, 1 heure et 15 minutes avant. Le client : la veille à 19 heures, puis 1 heure avant."],
      [[C, G], "Un client demande un renouvellement trop tôt. Que faire ?", "Dans son dossier, touchez « Trop tôt : programmer un rappel ». Choisissez le document et sa date d'expiration : les dates de rappel se proposent toutes seules. Le dossier passe « En attente » et garde ses documents."],
      [[C, G], "Comment part un rappel de renouvellement ?", "Tout seul, à partir de 9 heures, aux dates choisies : sur le compte du client, par e-mail, et sur son téléphone s'il a activé les alertes. Vous recevez une alerte en même temps. La liste complète est dans « Outils », puis « Renouvellements à venir »."],
      [[C, G], "Que change « Commencer le travail » ?", "Le client est prévenu, et il ne peut plus demander de remboursement. Touchez ce bouton seulement quand vous commencez vraiment."],
    ]],
  ];

  const VUES = [["faire", "list-checks", "Ce que je peux faire"], ["qui", "users-round", "Qui fait quoi"], ["alertes", "bell", "Alertes"], ["questions", "circle-help", "Questions"]];
  const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let lu = C; // administrateur : le guide qu'il lit

  function mount(pane, sub) {
    const admin = Store.isAdmin(), role = admin ? lu : Store.isGerant() ? G : C;
    const vue = VUES.some(v => v[0] === sub) ? sub : "faire";
    const nom = role === G ? "gérant" : "conseiller";
    const fiche = ([titre, icone, , etapes, ecran, lib]) => `<details class="gd-item" data-gd><summary>${ico(icone)}<span>${esc(titre)}</span>${ico("chevron-down")}</summary>
      <div class="gd-corps"><ol>${etapes.map(e => `<li>${esc(e)}</li>`).join("")}</ol>${admin ? "" : `<a class="btn btn-ghost btn-sm" href="#/admin/${ecran}">${ico("arrow-right")} Ouvrir « ${esc(lib)} »</a>`}</div></details>`;
    const cas = (v) => { const non = v === false || /^Non/.test(v); return `<span class="gd-cas ${non ? "non" : "oui"}">${ico(non ? "x" : "check")} <span>${v === true ? "Oui" : v === false ? "Non" : esc(v)}</span></span>`; };
    const questions = (xs) => xs.filter(q => q[0].includes(role)).map(([, q, r]) => `<details class="gd-item" data-gd><summary><span>${esc(q)}</span>${ico("chevron-down")}</summary><div class="gd-corps"><p>${esc(r)}</p></div></details>`).join("");
    let corps;
    if (vue === "faire") corps = FICHES.map(([titre, xs]) => { const ys = xs.filter(x => x[2].includes(role)); return ys.length ? `<section data-gd-groupe><h3>${esc(titre)}</h3>${ys.map(fiche).join("")}</section>` : ""; }).join("");
    else if (vue === "questions") corps = `<section data-gd-groupe>${questions(FAQ)}</section>`;
    else if (vue === "alertes") corps = ALERTES.map(([titre, xs]) => `<section data-gd-groupe><h3>${esc(titre)}</h3>${questions(xs)}</section>`).join("");
    else {
      const e = ENTRE[role], liste = (t, xs) => `<div><h4>${esc(t)}</h4><ul>${xs.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
      corps = `<section><h3>${e.titre}</h3><div class="gd-entre">${liste(e.t1, e.demande)}${liste(e.t2, e.recoit)}</div>
          <p class="gd-chaine">${ico("arrow-right")} <span>Pour l'aide, l'ordre est toujours le même : <strong>conseiller, puis gérant, puis administrateur</strong>.</span></p></section>
        ${DROITS.map(([titre, xs]) => `<section data-gd-groupe><h3>${esc(titre)}</h3><table class="gd-table"><thead><tr><th scope="col">Action</th><th scope="col"${role === C ? ' class="moi"' : ""}>Conseiller</th><th scope="col"${role === G ? ' class="moi"' : ""}>Gérant</th></tr></thead>
          <tbody>${xs.map(([a, c, g]) => `<tr data-gd><th scope="row">${esc(a)}</th><td>${cas(c)}</td><td>${cas(g)}</td></tr>`).join("")}</tbody></table></section>`).join("")}`;
    }
    pane.innerHTML = `<div class="card guide">
      <div class="gd-tete"><h2>${ico("book-open")} Mode d'emploi du ${nom}</h2>
        ${admin ? `<div class="gd-role" role="group" aria-label="Quel mode d'emploi ?">${[[C, "Conseiller"], [G, "Gérant"]].map(([k, l]) => `<button type="button" class="btn btn-sm ${k === role ? "btn-primary" : "btn-ghost"}" data-gd-role="${k}" aria-pressed="${k === role}">${l}</button>`).join("")}</div>` : ""}</div>
      <nav class="segs gd-segs" aria-label="Mode d'emploi">${VUES.map(([k, i, l]) => `<a class="seg ${k === vue ? "on" : ""}" href="#/admin/aide/${k}"${k === vue ? ' aria-current="page"' : ""}>${ico(i)} ${l}</a>`).join("")}</nav>
      <div class="field gd-cherche"><label for="gdQ">Chercher</label><input id="gdQ" type="search" autocomplete="off" placeholder="Ex. : devis, transférer, mot de passe"></div>
      ${vue === "faire" ? `<a class="btn btn-ghost gd-trad" href="traducteurs.html">${ico("languages")} Travailler avec un traducteur : tout voir en images</a>` : ""}
      <div class="gd-liste">${corps}</div>
      <p class="muted" data-gd-rien hidden>Rien trouvé ici. Essayez un autre mot${role === C ? ", ou demandez à votre gérant" : ""}.</p>
      <p class="small muted" style="margin:18px 0 0">${version()}</p></div>`;
    if (window.lucide) lucide.createIcons();
    pane.querySelectorAll("[data-gd-role]").forEach(b => b.onclick = () => { lu = b.dataset.gdRole; mount(pane, sub); });
    pane.querySelector("#gdQ").oninput = (ev) => {
      const q = norm(ev.target.value.trim()); let n = 0;
      pane.querySelectorAll("[data-gd]").forEach(x => { const ok = !q || norm(x.textContent).includes(q); x.hidden = !ok; if (ok) n++; });
      pane.querySelectorAll("[data-gd-groupe]").forEach(g => { g.hidden = !g.querySelector("[data-gd]:not([hidden])"); });
      pane.querySelector("[data-gd-rien]").hidden = n > 0;
    };
  }
  // Pour savoir si un téléphone a bien la dernière version : « Version du 24/12/2026 à 00:31 »
  function version() {
    const m = (document.querySelector('meta[name="version"]')?.content || "").match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/);
    return m ? `Version du ${m[3]}/${m[2]}/${m[1]} à ${m[4]}:${m[5]}` : "Version d'essai";
  }
  return { mount };
})();
