import { plain, type Role } from '../../shared/models.ts'
import type { Topic } from '../../shared/guide.ts'

export const areas = [
  'Premiers pas',
  'Agenda et accueil',
  'Dossiers et soins',
  'Photos et 3D',
  'Équipe',
  'Familles',
  'Correspondants',
  'Finances',
  'Matériel',
  'Administration',
] as const
export type Area = (typeof areas)[number]

export type Guide = {
  id: string
  title: string
  area: Area
  tags: string
  steps: [string, string, string]
  tip: string
  cta: string
  to: `/app/${string}` | 'search'
  story?: Topic['slug']
  access?: 'owner' | 'clinical'
  account?: true
}

// Short, role-aware procedures. An action can open a screen, never submit a
// change. ":id" is resolved from the active record or an explicit selection.
const book: Guide[] = [
  {
    id: 'journee',
    title: 'Préparer sa journée',
    area: 'Premiers pas',
    tags: 'commencer découvrir démarrer accueil matin tableau bord ouverture routine soir fermeture',
    steps: [
      'Sur Aujourd’hui, sélectionnez une date dans la semaine pour retrouver la liste des rendez-vous.',
      'Ouvrez la liste d’ouverture du cabinet. Cochez les vérifications déjà faites avec l’équipe.',
      'Consultez les tâches en retard et la salle d’attente. En fin de journée, reprenez la liste de fermeture.',
    ],
    tip: 'Pour découvrir les écrans dans l’ordre, lancez la visite guidée. Vous pourrez l’arrêter à tout moment.',
    to: '/app/aujourdhui',
    cta: 'Voir ma journée',
    story: 'journee',
  },
  {
    id: 'plan',
    title: 'Explorer la maquette du cabinet',
    area: 'Premiers pas',
    tags: 'plan maquette fauteuils circulation attente occupation visite virtuelle 3d jour soir accueil',
    steps: [
      'Sur Aujourd’hui, utilisez le bouton en forme de cube. Choisissez une des quatre pièces sur le plan ou dans la liste.',
      'Chaque pièce donne accès à ses outils. Les nombres reprennent les passages du jour et les alertes du laboratoire et des stocks.',
      'Sous le plan, choisissez un passage pour ouvrir le rendez-vous. La liste affiche les numéros et horaires par défaut. Révélez les noms uniquement à l’abri des regards.',
    ],
    tip: 'La maquette illustre les fonctions du cabinet. Le nombre de fauteuils sous le plan suit vos paramètres. Les liens publics de visite restent indépendants de votre activité.',
    cta: 'Ouvrir le plan',
    to: '/app/plan',
  },
  {
    id: 'clavier',
    title: 'Gagner du temps au clavier',
    area: 'Premiers pas',
    tags: 'raccourcis retrouver recherche rapide barre commandes mac ctrl k f1 aide échap',
    steps: [
      'Appuyez sur Ctrl + K, ou ⌘ + K sur Mac. Sur téléphone, touchez la loupe en haut du cabinet.',
      'Essayez « Photos de Louise » ou « Contrôle Louise mardi à 14 h » avec les exemples. Utilisez les flèches pour choisir puis Entrée pour ouvrir.',
      'Vérifiez l’identité et les informations proposées. Une commande de création prépare un formulaire que vous devez encore valider.',
    ],
    tip: 'Échap ferme une fenêtre. Hors des champs de saisie, F1 ou la touche ? ouvre le guide de l’écran en cours.',
    to: 'search',
    cta: 'Essayer une commande',
  },
  {
    id: 'essai',
    title: 'Comprendre la version d’essai',
    area: 'Premiers pas',
    tags: 'limites hds test démo fictif confidentialité compte inscription sécurité données santé patient supprimer',
    steps: [
      'Utilisez des identités, des pièces jointes et des coordonnées entièrement fictives. L’hébergement de données de santé n’est pas validé.',
      'La démo sans inscription ouvre un cabinet temporaire pour deux heures au maximum. Repérez l’heure de fin dans le bandeau.',
      'Pour conserver de nouveaux essais, créez un compte personnel. Le contenu de la démo temporaire ne sera pas transféré.',
    ],
    tip: 'Les fichiers déjà téléchargés et les impressions restent sous votre contrôle après la fin de la démo.',
    to: '/app/parametres?onglet=cabinet',
    cta: 'Voir le cabinet',
  },
  {
    id: 'exemples',
    title: 'Charger les 16 dossiers fictifs',
    area: 'Premiers pas',
    tags: 'louise moreau jade martin photos démo exemple démarrage jeu test retirer',
    access: 'owner',
    steps: [
      'Dans Paramètres, ouvrez Cabinet puis descendez jusqu’à Cabinet de démonstration.',
      'Choisissez « Charger les exemples » et confirmez. Si les exemples sont déjà présents, le bouton propose de les retirer.',
      'Recherchez Louise Moreau dans Patients pour essayer la galerie, la consultation et les aligneurs.',
    ],
    tip: 'Retirer les exemples efface aussi les ajouts faits dans ces dossiers et rouvre les journées de caisse touchées.',
    to: '/app/parametres?onglet=cabinet',
    cta: 'Gérer les exemples',
    story: 'dossier',
  },
  {
    id: 'apparence',
    title: 'Personnaliser son espace',
    area: 'Premiers pas',
    tags: 'couleur thème ambiance bureau accueil cristal essentiel côte azur raccourcis barre latérale réduire favoris',
    steps: [
      'Sur Aujourd’hui, ouvrez « Personnaliser mon espace » depuis l’illustration d’accueil.',
      'Choisissez une ambiance et sélectionnez jusqu’à cinq raccourcis vers vos outils habituels.',
      'Réorganisez-les à votre convenance. Sur grand écran, repliez le menu latéral pour dégager de la place.',
    ],
    tip: 'L’apparence et les raccourcis restent propres à ce navigateur. Vos collègues conservent leurs préférences.',
    to: '/app/aujourdhui',
    cta: 'Personnaliser mon accueil',
  },
  {
    id: 'agenda',
    title: 'Planifier un rendez-vous',
    area: 'Agenda et accueil',
    tags: 'agenda rdv trouver place libre créneau après école réserver horaires fauteuil consultation',
    steps: [
      'Dans Agenda, choisissez une date, puis un espace libre ou « Nouveau rendez-vous ».',
      'Retrouvez le patient, précisez le motif, la durée et les ressources. Utilisez la recherche de créneaux pour essayer plusieurs jours.',
      'Vérifiez l’heure, le fauteuil et le praticien, puis cliquez sur « Planifier ». Si la place a été prise, choisissez une autre proposition.',
    ],
    tip: 'Utilisez les flèches gauche et droite pour changer de période et la touche Début pour revenir à aujourd’hui.',
    to: '/app/agenda?vue=jour',
    cta: 'Ouvrir l’agenda',
    story: 'agenda',
  },
  {
    id: 'motifs',
    title: 'Personnaliser les motifs de rendez-vous',
    area: 'Agenda et accueil',
    tags: 'temps motif durée couleur réglage préférences agenda rendez-vous minute catégorie type de séance personnaliser',
    access: 'owner',
    steps: [
      'Dans Paramètres, ouvrez Motifs. Sélectionnez un motif ou créez-en un avec un nom court, sans information sur un patient.',
      'Réglez la durée, la couleur et, si nécessaire, les passages du praticien par tranches de cinq minutes. Vérifiez l’aperçu puis enregistrez pour toute l’équipe.',
      'Choisissez ce motif dans l’agenda ou la liste d’attente. Vous pouvez ajuster la durée du rendez-vous. Avec Ctrl K, essayez « RDV » suivi du motif, du patient et du jour.',
    ],
    tip: 'Le changement de couleur est visible en mode Motif. Les rendez-vous pris gardent leurs horaires. Vous pouvez archiver et réactiver vos propres motifs. Les premières visites en ligne conservent leurs réglages dédiés.',
    to: '/app/parametres?onglet=motifs',
    cta: 'Régler les motifs',
    story: 'agenda',
  },
  {
    id: 'disponibilites',
    title: 'Comparer les disponibilités sur sept jours',
    area: 'Agenda et accueil',
    tags: 'trouver créneaux libres après école famille week-end comparatif horaires fauteuil praticien liste attente',
    steps: [
      'Depuis Agenda, ouvrez « Disponibilités ». Indiquez le motif, la durée et les ressources souhaitées. Sélectionnez un patient pour tenir compte de ses autres rendez-vous.',
      'Cliquez sur une case bleue pour comparer les départs possibles dans cette heure. Parcourez la grille avec les flèches du clavier.',
      'Planifiez le rendez-vous ou retenez jusqu’à trois horaires à proposer dans l’espace famille. Depuis la liste d’attente, « Voir la semaine » reprend toutes les préférences de la demande.',
    ],
    tip: 'Retenir une heure ne la réserve pas. Le cabinet vérifie encore sa disponibilité à la confirmation. Aucun message externe n’est envoyé.',
    to: '/app/disponibilites',
    cta: 'Voir les disponibilités',
    story: 'disponibilites',
  },
  {
    id: 'passages',
    title: 'Répartir le temps du praticien entre les fauteuils',
    area: 'Agenda et accueil',
    tags: 'temps praticien passage fractionner minutes partage décalage fauteuils simultanés chevauchement réservation',
    steps: [
      'Dans Disponibilités ou sur un rendez-vous avec un praticien désigné, ouvrez « Temps praticien ». Par défaut, le praticien est réservé sur toute la séance.',
      'Sélectionnez les tranches bleues de cinq minutes qui correspondent à ses passages. Vérifiez les heures. Si la durée de la séance change, le temps du praticien revient à la séance entière.',
      'Ouvrez « Passages » depuis l’agenda. Lancez la lecture ou choisissez une heure sur la frise. Vous pouvez essayer deux rendez-vous en parallèle avec « Essayer sur deux fauteuils ».',
    ],
    tip: 'Le patient et le fauteuil restent réservés du début à la fin. Le responsable peut enregistrer les passages dans les motifs. L’ordre de passage indique les horaires planifiés, même si les arrivées sont décalées.',
    to: '/app/passages',
    cta: 'Voir les passages',
    story: 'passages',
  },
  {
    id: 'departs',
    title: 'Accompagner un patient après le fauteuil',
    area: 'Agenda et accueil',
    tags: 'sortie départs retour accueil fin séance secrétariat vérifier règlement mémo carte rendez-vous QR code agenda',
    steps: [
      'Dans Salle d’attente, ouvrez Départs. Après la fin d’une séance, sélectionnez le passage et cliquez sur « Je m’en occupe » pour prévenir les autres postes.',
      'Vérifiez la prochaine date et les échéances. Vous pouvez planifier un contrôle, remettre une carte de rendez-vous ou enregistrer un règlement de démonstration.',
      'Cliquez sur « Finaliser le départ » pour relire le passage. Si une suite reste à organiser, choisissez éventuellement un rappel pour l’équipe. Confirmez le départ.',
    ],
    tip: 'Le QR code ajoute un horaire sans nom ni motif. Terminer un départ n’encaisse rien et n’envoie aucun message. Rouvrir le passage conserve le rendez-vous, les écritures et le rappel déjà créés.',
    to: '/app/departs',
    cta: 'Ouvrir les départs',
    story: 'departs',
  },
  {
    id: 'deplacer',
    title: 'Déplacer ou annuler une séance',
    area: 'Agenda et accueil',
    tags: 'modifier planning agenda reporter conflit glisser déposer patient absent absence rendez-vous rdv',
    steps: [
      'Dans la vue Jour, retrouvez la séance par fauteuil ou par praticien.',
      'Glissez le rendez-vous vers la nouvelle place ou ouvrez le détail pour le modifier au clavier. Vérifiez le changement avant de valider.',
      'Pour une annulation, utilisez le statut dans la fiche du rendez-vous. En cas d’absence, choisissez le statut correspondant.',
    ],
    tip: 'Après une annulation, consultez la liste d’attente pour proposer la place libérée.',
    to: '/app/agenda?vue=jour',
    cta: 'Retrouver une séance',
    story: 'agenda',
  },
  {
    id: 'serie',
    title: 'Préparer une série de rendez-vous',
    area: 'Agenda et accueil',
    tags: 'planifier récurrence répéter chaque semaine plusieurs contrôles rdv périodique planning',
    steps: [
      'Commencez un nouveau rendez-vous pour un patient. Fixez le premier créneau, sa durée et son fauteuil.',
      'Réglez le nombre de séances et l’intervalle en semaines. Relisez les dates proposées.',
      'Validez l’ensemble. Si une séance entre en conflit, corrigez la série avant de recommencer.',
    ],
    tip: 'Les séances sont créées ensemble. Un refus ne laisse aucune partie de la nouvelle série dans l’agenda.',
    to: '/app/agenda',
    cta: 'Planifier une série',
  },
  {
    id: 'mois',
    title: 'Voir les disponibilités du mois',
    area: 'Agenda et accueil',
    tags: 'vue agenda calendrier mois occupation liste imprimer export PDF Excel CSV ICS ical',
    steps: [
      'Affichez le mois dans Agenda. Utilisez les filtres de praticien et de fauteuil pour réduire la sélection.',
      'Repérez les jours chargés et les fermetures. Sélectionnez une date pour détailler les séances.',
      'Choisissez l’export dans les outils de l’agenda et vérifiez la période avant de télécharger le PDF, le CSV ou le calendrier ICS.',
    ],
    tip: 'Le calendrier ICS omet les noms. Il s’agit d’une copie à la date du téléchargement, sans synchronisation ultérieure.',
    to: '/app/agenda?vue=mois',
    cta: 'Voir le mois',
    story: 'agenda',
  },
  {
    id: 'horaires',
    title: 'Régler les horaires d’ouverture',
    area: 'Agenda et accueil',
    tags: 'heures plages semaine repos pause midi jours fériés fermer cabinet bloquer fauteuil congés',
    steps: [
      'Dans Horaires du cabinet, relisez chaque jour de la semaine habituelle.',
      'Le responsable peut découper une journée en plusieurs plages et laisser les jours fermés sans plage.',
      'Contrôlez les rendez-vous signalés avant d’enregistrer. Pour une fermeture ponctuelle, utilisez les outils de l’agenda.',
    ],
    tip: 'Une réduction des horaires ne déplace pas les rendez-vous déjà pris. Reprogrammez-les individuellement si nécessaire.',
    to: '/app/horaires',
    cta: 'Voir les horaires',
  },
  {
    id: 'presences',
    title: 'Gérer les présences et congés',
    area: 'Agenda et accueil',
    tags: 'absences absente vacances praticien présence temps partiel collaborateur horaires semaine indisponible',
    steps: [
      'Dans Horaires, ouvrez la vue de l’équipe, puis choisissez le professionnel concerné.',
      'Le responsable peut régler sa semaine habituelle ou renseigner une absence ponctuelle avec les dates et les heures.',
      'Examinez les séances concernées. Après confirmation, les nouvelles recherches de créneaux tiennent compte de ces indisponibilités.',
    ],
    tip: 'Un créneau doit tenir à la fois dans les heures du cabinet et dans les disponibilités du professionnel choisi.',
    to: '/app/horaires?vue=equipe',
    cta: 'Voir les présences',
  },
  {
    id: 'accueil',
    title: 'Accompagner une arrivée',
    area: 'Agenda et accueil',
    tags: 'réception salle attente arrivée retard accueil afficher installer fauteuil appel ticket transfert déplacer changer',
    steps: [
      'À l’arrivée, ouvrez le rendez-vous du jour et indiquez que la personne est en attente.',
      'Remettez-lui son numéro. Si nécessaire, choisissez un autre fauteuil disponible avant de l’appeler.',
      'Installez la personne, puis terminez la séance quand le fauteuil se libère. L’agenda suit ces changements.',
    ],
    tip: 'Le mode discret masque certains détails sur le poste de travail. Utilisez l’écran d’appel dédié pour la salle publique.',
    to: '/app/accueil',
    cta: 'Voir la salle d’attente',
    story: 'accueil',
  },
  {
    id: 'ecran',
    title: 'Installer l’écran d’appel',
    area: 'Agenda et accueil',
    tags: 'moniteur télévision tv ticket salle attente numéro accueil plein écran bip son carillon',
    steps: [
      'Dans Salle d’attente, ouvrez « Écran d’appel » et créez un lien temporaire.',
      'Ouvrez ce lien sur le téléviseur ou la tablette. Réglez le fond et le son puis activez le plein écran.',
      'Depuis le poste d’accueil, sélectionnez « Appeler » sur une arrivée. L’écran indique le numéro et le fauteuil.',
    ],
    tip: 'Le lien est temporaire. Le remplacer rend l’ancien écran inactif. Utilisez seulement le lien prévu pour l’affichage public.',
    to: '/app/accueil',
    cta: 'Installer un écran',
    story: 'accueil',
  },
  {
    id: 'patients',
    title: 'Créer et retrouver un patient',
    area: 'Dossiers et soins',
    tags: 'recherche nouveau ajouter ouvrir dossier identité date naissance doublon fiche créer inscription patientèle liste',
    steps: [
      'Dans Patients, vérifiez d’abord le nom, le prénom et la date de naissance pour éviter un doublon.',
      'Choisissez « Nouveau patient ». Renseignez une identité fictive, ses coordonnées et, si nécessaire, son responsable.',
      'Enregistrez puis conservez le numéro du dossier. Vous pouvez aussi rechercher ce numéro depuis la barre du cabinet.',
    ],
    tip: 'Avec plusieurs homonymes, vérifiez la date de naissance et le numéro avant de continuer.',
    to: '/app/patients',
    cta: 'Voir les patients',
    story: 'dossier',
  },
  {
    id: 'dossier',
    title: 'Retrouver les rubriques du dossier',
    area: 'Dossiers et soins',
    tags: 'fiche patient modifier coordonnées parents progression historique contact numéro journée changer suivant précédent flèche clavier défiler',
    steps: [
      'Ouvrez un dossier. Vérifiez le nom et le numéro en haut de la fiche avant toute modification.',
      'Choisissez « Modifier » pour les coordonnées ou ouvrez « Rubriques » pour voir les outils accessibles à votre rôle.',
      'Depuis les patients du jour, passez au dossier précédent ou suivant. La rubrique choisie reste ouverte.',
    ],
    tip: 'Les flèches font défiler les rubriques sans changer de vue. Au clavier, placez le focus sur une rubrique, utilisez les flèches ou Début et Fin, puis validez avec Entrée.',
    to: '/app/patients/:id',
    cta: 'Ouvrir le dossier',
    story: 'dossier',
  },
  {
    id: 'notes',
    title: 'Consigner une note ou un appel',
    area: 'Dossiers et soins',
    tags: 'administratif note libre téléphone courrier historique ajouter appel',
    steps: [
      'Dans le dossier, choisissez Notes puis « Nouvelle note ».',
      'Sélectionnez une catégorie disponible pour votre rôle. Pour un échange téléphonique, choisissez « Appel ».',
      'Saisissez le compte rendu, relisez les informations puis ajoutez la note au dossier.',
    ],
    tip: 'Pour organiser une relance à une date précise, ajoutez aussi une tâche liée au dossier.',
    to: '/app/patients/:id?onglet=notes',
    cta: 'Ouvrir les notes',
  },
  {
    id: 'dictee',
    title: 'Dicter un texte sur cet appareil',
    area: 'Dossiers et soins',
    tags: 'vocal micro microphone voix dictée reconnaissance vocale français langue navigateur chrome note',
    steps: [
      'Dans un champ muni du bouton de dictée, vérifiez si le navigateur prend en charge la reconnaissance locale en français.',
      'Si le pack de langue est proposé, installez-le, autorisez le micro et lancez la dictée.',
      'Relisez et corrigez le texte proposé avant de l’insérer. Enregistrez ensuite le formulaire.',
    ],
    tip: 'Si la reconnaissance locale est indisponible, utilisez le clavier. Super Orto n’envoie pas la dictée à un service distant.',
    to: '/app/patients/:id?onglet=notes',
    cta: 'Essayer dans une note',
  },
  {
    id: 'seance',
    title: 'Compléter une fiche de séance',
    area: 'Dossiers et soins',
    tags: 'au fauteuil acte note clinique rendez-vous terminer séance consultation protocole compte rendu',
    access: 'clinical',
    steps: [
      'Installez le patient du jour au fauteuil puis ouvrez « Fiche de séance » sur sa carte.',
      'Vérifiez le dossier. Saisissez les points abordés et les informations de suivi avec des données fictives.',
      'Relisez les changements proposés. Enregistrez la séance ou choisissez de la terminer en même temps.',
    ],
    tip: 'La fiche de séance est réservée aux praticiens et au responsable. En mode discret, affichez les détails avant de l’ouvrir.',
    to: '/app/accueil',
    cta: 'Retrouver la séance',
    story: 'accueil',
  },
  {
    id: 'chronologie',
    title: 'Relire la chronologie d’un dossier',
    area: 'Dossiers et soins',
    tags: 'chronologie historique frise dates journal du dossier transmission historique aligneurs repères suivi sélectionner événements synthèse PDF',
    steps: [
      'Ouvrez Historique dans un dossier ou utilisez Ctrl K avec « Chronologie Louise ». Le journal retrace les actions de l’équipe, la chronologie utilise la date de chaque élément.',
      'Touchez une période ou choisissez une rubrique. La recherche porte aussi sur le contenu des notes auxquelles vous avez accès. Ouvrez un événement pour retrouver sa source.',
      'Avec « Synthèse PDF », choisissez les lignes à imprimer. Lisez la sélection et décidez si le nom du patient et le texte des notes doivent figurer dans le document.',
    ],
    tip: 'Les dates importées peuvent être antérieures à l’ouverture du dossier. Les statuts affichés sont les statuts actuels. L’archive complète se télécharge séparément avec un compte responsable.',
    to: '/app/patients/:id?onglet=historique',
    cta: 'Voir la chronologie',
    story: 'chronologie',
  },
  {
    id: 'schema',
    title: 'Renseigner le schéma dentaire',
    area: 'Dossiers et soins',
    tags: 'dents arcade dentition temporaire permanente odontogramme historique repère fdi attache schéma 3d version comparer évolution relief',
    access: 'clinical',
    steps: [
      'Dans Schéma dentaire, choisissez la denture permanente ou temporaire. Gardez le plan ou passez en vue 3D.',
      'En 3D, faites tourner le modèle ou isolez une arcade. Cliquez sur les dents ou leurs numéros, vérifiez votre sélection et appliquez un repère.',
      'Ouvrez Versions pour revoir les repères à une date passée et les comparer aux repères actuels. Revenez à la version actuelle pour reprendre votre saisie.',
    ],
    tip: 'Le modèle est une illustration générique. Il montre les observations saisies au cabinet et ne propose aucun diagnostic.',
    to: '/app/patients/:id?onglet=schema',
    cta: 'Voir le schéma',
    story: 'schema',
  },
  {
    id: 'parcours',
    title: 'Suivre la remise des aligneurs',
    area: 'Dossiers et soins',
    tags: 'parcours traitement étapes aligneur gouttière progression remise lots séries décaler suivi',
    access: 'clinical',
    steps: [
      'Ouvrez Parcours dans le dossier. Repérez la série en cours ou préparez les étapes de la nouvelle série.',
      'Utilisez « Remettre un lot » et renseignez séparément les arcades concernées. Relisez les numéros et les dates.',
      'Validez la progression et choisissez si elle doit aussi mettre à jour le dossier. Contrôlez le résultat dans le journal.',
    ],
    tip: 'Le PDF du parcours récapitule la planification enregistrée. Les choix de traitement et les intervalles sont saisis par le praticien.',
    to: '/app/patients/:id?onglet=parcours',
    cta: 'Voir le parcours',
    story: 'parcours',
  },
  {
    id: 'archives',
    title: 'Archiver ou restaurer un dossier',
    area: 'Dossiers et soins',
    tags: 'supprimer restaurer archivage fermer patient inactif retrouver effacer doublon',
    access: 'clinical',
    steps: [
      'Ouvrez un dossier actif et vérifiez ses rendez-vous à venir. Traitez-les avant d’archiver.',
      'Choisissez « Archiver le dossier » et confirmez. Les accès familiaux concernés sont révoqués.',
      'Pour le retrouver, affichez les archives dans Patients. Ouvrez la fiche et choisissez « Restaurer ».',
    ],
    tip: 'La suppression définitive est une opération distincte, réservée au responsable. Elle est irréversible.',
    to: '/app/patients',
    cta: 'Consulter les dossiers',
  },
  {
    id: 'documents',
    title: 'Ajouter une pièce au dossier',
    area: 'Photos et 3D',
    tags: 'déposer fichier PDF JPEG PNG classement import pièces jointes administratif scan documents',
    steps: [
      'Ouvrez Documents depuis un dossier actif. Lancez l’ajout de fichier et sélectionnez une pièce fictive de moins de 8 Mo.',
      'Vérifiez la catégorie, le titre et la date. Les assistants ont accès aux pièces administratives.',
      'Validez l’ajout et contrôlez le résultat dans la liste des fichiers. Utilisez la recherche pour le retrouver par son titre.',
    ],
    tip: 'Évitez les noms et coordonnées réels, y compris dans le nom du fichier et dans le document lui-même.',
    to: '/app/patients/:id?onglet=documents',
    cta: 'Ouvrir les documents',
  },
  {
    id: 'photos',
    title: 'Comparer deux photos',
    area: 'Photos et 3D',
    tags: 'avant après images imagerie galerie curseur superposer photographies clichés radiographies',
    access: 'clinical',
    steps: [
      'Ouvrez Documents et vérifiez que le dossier contient deux photos. Les exemples de Louise et de Jade sont prêts à comparer.',
      'Choisissez « Comparer » et sélectionnez la paire à examiner. Vérifiez le sens de lecture et les dates.',
      'Déplacez le curseur pour dévoiler les deux clichés. Pour les montrer sans les autres rubriques du dossier, utilisez « Présenter ».',
    ],
    tip: 'Des cadrages ou des angles différents peuvent modifier l’impression de changement. La comparaison reste visuelle.',
    to: '/app/patients/:id?onglet=documents',
    cta: 'Comparer des images',
    story: 'imagerie',
  },
  {
    id: 'annotations',
    title: 'Annoter sans toucher à l’original',
    area: 'Photos et 3D',
    tags: 'dessiner tracer ajouter flèche crayon repère ellipse couleur annotation photos jpeg modifier révision version',
    access: 'clinical',
    steps: [
      'Dans Documents, choisissez une photo puis « Annoter ».',
      'Choisissez une couleur et un outil, placez votre tracé sur l’image et corrigez-le avec Annuler ou Rétablir.',
      'Relisez le résultat puis choisissez « Enregistrer une version ». Vous pourrez masquer les tracés, retrouver une version ou exporter le PDF.',
    ],
    tip: 'Les tracés enregistrés sont conservés à part. Le fichier original peut toujours être téléchargé séparément.',
    to: '/app/patients/:id?onglet=documents',
    cta: 'Choisir une photo',
  },
  {
    id: 'mesures',
    title: 'Placer une distance ou un angle',
    area: 'Photos et 3D',
    tags: 'mesurer millimètres mm calibrer échelle mesure longueur pixels angle points zoom repère photo estimation',
    access: 'clinical',
    steps: [
      'Dans Documents, ouvrez « Annoter » sur une photo puis passez à Mesurer. Zoomez si nécessaire.',
      'Pour une longueur en millimètres, placez les deux points d’un repère connu sur la photo et entrez sa longueur. Sinon, conservez les pixels.',
      'Placez deux points pour une distance ou trois pour un angle. Pour corriger un point, sélectionnez sa lettre puis sa nouvelle position.',
    ],
    tip: 'Ce sont des estimations sur l’image. Elles ne constituent ni un étalonnage de l’appareil ni une analyse clinique validée.',
    to: '/app/patients/:id?onglet=documents',
    cta: 'Voir les images',
  },
  {
    id: 'planche',
    title: 'Composer une planche photo',
    area: 'Photos et 3D',
    tags: 'imprimer PDF planche grille mosaïque photo fiche bilan export légende classer',
    access: 'clinical',
    steps: [
      'Dans Documents, ouvrez « Planche photo » et sélectionnez jusqu’à douze clichés.',
      'Réorganisez les photos, vérifiez les légendes et choisissez les tracés à inclure.',
      'Contrôlez la mise en page avant de télécharger le PDF. Pour le retrouver plus tard dans le dossier, choisissez aussi de le classer.',
    ],
    tip: 'Un PDF déjà téléchargé garde son contenu même si vous modifiez ensuite la galerie.',
    to: '/app/patients/:id?onglet=documents',
    cta: 'Voir la galerie',
  },
  {
    id: 'modele',
    title: 'Manipuler une empreinte en 3D',
    area: 'Photos et 3D',
    tags: 'modèle stl tourner arcade scanner empreinte visionneuse webgl zoom PNG démo import',
    access: 'clinical',
    steps: [
      'Dans Documents, ouvrez un modèle STL importé ou essayez « Démo 3D » avec l’arcade de démonstration.',
      'Faites glisser le modèle pour le tourner. Agrandissez une zone avec les boutons de zoom ou la molette.',
      'Utilisez la réinitialisation pour retrouver le cadrage initial. Exportez la vue en PNG si vous voulez garder cette orientation.',
    ],
    tip: 'Le bouton ci-dessous ouvre le modèle générique de démonstration. Pour voir votre propre fichier, revenez à la liste des documents.',
    to: '/app/patients/:id?onglet=documents&vue=3d',
    cta: 'Ouvrir la démo 3D',
    story: 'imagerie',
  },
  {
    id: 'couleurs',
    title: 'Choisir la couleur des élastiques',
    area: 'Photos et 3D',
    tags: 'atelier couleurs bagues élastiques ligatures attaches métal céramique palette QR code',
    access: 'clinical',
    steps: [
      'Ouvrez « Démo 3D » dans les documents, puis « Atelier des couleurs ». Vous pouvez aussi le lancer depuis l’arcade générique de la présentation au fauteuil.',
      'Essayez le métal ou la céramique. Touchez une dent puis une couleur, ou choisissez « Un sur deux » pour alterner deux séries. La vue éclatée montre les pièces séparément.',
      'Dans « Garder ma palette », scannez le QR code, copiez le lien ou téléchargez la carte illustrée.',
    ],
    tip: 'La palette contient la matière et douze choix de couleur sur une arcade fictive. Elle ne modifie aucun dossier. Les teintes et la disponibilité sont à vérifier au cabinet.',
    to: '/app/patients/:id?onglet=documents&vue=3d',
    cta: 'Ouvrir la démo 3D',
    story: 'imagerie',
  },
  {
    id: 'aligneur',
    title: 'Faire glisser un aligneur sur l’arcade',
    area: 'Photos et 3D',
    tags: 'aligneur translucide transparent gouttière démo simulation 3d placer écarter position',
    access: 'clinical',
    steps: [
      'Dans les documents, choisissez « Démo 3D », puis « Aligneur ». Cette option existe aussi dans la présentation avec l’arcade de démonstration.',
      'Faites glisser le curseur pour rapprocher les deux objets, ou touchez « Placer » et « Écarter » pour montrer tout le mouvement.',
      'Tournez la vue pour montrer un détail. En consultation, choisissez « Expliquer » pour figer la scène et entourer ce détail.',
    ],
    tip: 'Cette illustration utilise toujours la même arcade fictive. Elle ne s’applique jamais aux fichiers importés. Le téléchargement STL conserve uniquement l’arcade.',
    to: '/app/patients/:id?onglet=documents&vue=3d',
    cta: 'Essayer avec l’arcade de démonstration',
    story: 'imagerie',
  },
  {
    id: 'comparaison-stl',
    title: 'Comparer deux modèles en 3D',
    area: 'Photos et 3D',
    tags: 'stl zoom rotation ensemble lier synchroniser double superposer comparaison repère png',
    access: 'clinical',
    steps: [
      'Dans Documents, choisissez « Comparer en 3D » dès que deux fichiers STL sont visibles. Pour essayer sans fichier, ouvrez « Démo 3D », puis « Comparer deux vues d’exemple ».',
      'Choisissez les deux modèles. Tournez une vue pour orienter les deux, ou désactivez « Lier les vues » pour les manipuler séparément. Rétablir la liaison reprend l’angle de la vue active.',
      'Choisissez « Superposer » et glissez la barre. Le bouton PNG exporte la comparaison sans nom de fichier ni identité. Vérifiez le contenu des modèles eux-mêmes avant de partager l’image.',
    ],
    tip: 'Le cadrage ajuste chaque modèle séparément. Le repère commun conserve les coordonnées des fichiers. Utilisez-le seulement si les unités et les origines concordent. La comparaison ne réalise aucun recalage ni mesure.',
    to: '/app/patients/:id?onglet=documents',
    cta: 'Choisir les modèles du dossier',
    story: 'imagerie',
  },
  {
    id: 'presentation',
    title: 'Présenter un suivi au fauteuil',
    area: 'Photos et 3D',
    tags: 'consultation présentation montrer masquer famille patient écran images 3d synthèse PDF résumé diaporama',
    access: 'clinical',
    steps: [
      'Sur un dossier actif, choisissez « Présenter ». Composez votre sélection avec le parcours, les images, le modèle et la suite.',
      'Contrôlez les clichés et le texte du mémo. Cliquez sur « Présenter maintenant » avant de montrer l’écran.',
      'Passez d’une vue à l’autre avec les flèches. Appuyez sur Échap pour masquer les informations avant de revenir au cabinet.',
    ],
    tip: 'L’identité est masquée par défaut. Vérifiez aussi ce qui apparaît dans les images. Le résumé PDF ne reprend pas le modèle interactif.',
    to: '/app/patients/:id?vue=presentation',
    cta: 'Préparer une présentation',
    story: 'consultation',
  },
  {
    id: 'expliquer',
    title: 'Entourer un détail en consultation',
    area: 'Photos et 3D',
    tags: 'expliquer crayon tracé temporaire pointer pointeur cercle dessiner vue image effacer présentation au fauteuil modèle 3d',
    access: 'clinical',
    steps: [
      'Préparez une présentation avec des images ou un modèle 3D. Cadrez la vue, puis choisissez « Expliquer » ou le crayon en haut de l’écran.',
      'Déplacez le pointeur pour éclairer un détail. Avec le crayon, dessinez à main levée. Avec le cercle, touchez le centre puis faites glisser le doigt pour choisir sa taille.',
      'Utilisez les flèches d’annulation et de rétablissement pour corriger les tracés. Fermez les outils pour retrouver la rotation ou le curseur de comparaison.',
    ],
    tip: 'Les tracés sont temporaires. Fermer les outils, changer de vue ou masquer la présentation les efface. Pour conserver un dessin, utilisez plutôt « Annoter » dans Documents.',
    to: '/app/patients/:id?vue=presentation',
    cta: 'Préparer une présentation',
    story: 'consultation',
  },
  {
    id: 'briefing',
    title: 'Faire le point avant les séances',
    area: 'Équipe',
    tags: 'briefing réunion journée dossiers préparer manquant vérifier imprimer PDF',
    steps: [
      'Dans le briefing d’équipe, sélectionnez la journée, puis filtrez par praticien si nécessaire.',
      'Examinez les points signalés pour chaque rendez-vous. Ouvrez la rubrique indiquée pour consulter le détail.',
      'Cochez chaque préparation terminée. Téléchargez le récapitulatif si vous avez besoin d’un support de réunion.',
    ],
    tip: 'La préparation peut redevenir nécessaire si une séance est modifiée après relecture. Le récapitulatif utilise les numéros de dossier.',
    to: '/app/briefing',
    cta: 'Lancer le briefing',
  },
  {
    id: 'taches',
    title: 'Attribuer et suivre une tâche',
    area: 'Équipe',
    tags: 'kanban tableau travail colonnes rappel relance à faire en cours terminé répétition récurrente priorité',
    steps: [
      'Dans Tâches, choisissez « Nouvelle tâche ». Indiquez l’action, la personne chargée du suivi et l’échéance.',
      'Associez un patient si nécessaire. Pour une opération récurrente, préparez une série et relisez ses dates.',
      'Déplacez la carte dans le tableau ou utilisez ses commandes pour la passer en cours puis la terminer.',
    ],
    tip: 'Pour interrompre une série, vérifiez les occurrences encore à faire avant de confirmer l’arrêt.',
    to: '/app/taches',
    cta: 'Ouvrir les tâches',
    story: 'equipe',
  },
  {
    id: 'relances',
    title: 'Relancer un rendez-vous, un devis ou une échéance',
    area: 'Équipe',
    tags: 'relances rappel confirmer confirmation famille retard facture échéance devis préparer message SMS contact suspension',
    steps: [
      'Dans Tâches, ouvrez Relances. Choisissez un motif et, pour les rendez-vous, un horizon allant d’aujourd’hui à 30 jours.',
      'Cliquez sur Préparer. Pour une confirmation, sélectionnez un lien famille actif et affichez la demande. Pour un contact manuel, vérifiez le destinataire et consignez la démarche après simulation.',
      'Retrouvez les démarches dans le journal. Vous pouvez reporter une ligne ou suspendre les relances de tout un dossier. Les dossiers en pause sont accessibles dans En pause.',
    ],
    tip: 'Le lien famille ne montre que la demande de confirmation sur le rendez-vous concerné. Ni envoi automatique de SMS ou d’e-mail, ni partage des devis et montants.',
    to: '/app/taches?vue=reminders',
    cta: 'Préparer les relances',
  },
  {
    id: 'appels',
    title: 'Se répartir les appels de rappel',
    area: 'Équipe',
    tags: 'téléphone décrocher rappeler recontacter absent patient sans rendez-vous journal reporter relance',
    steps: [
      'Dans Tâches, ouvrez les patients à rappeler. Consultez le motif de la relance et le dernier contact.',
      'Choisissez « Prendre » pour indiquer à l’équipe que vous traitez cet appel. Effectuez vous-même l’appel de démonstration.',
      'Enregistrez le résultat et, si nécessaire, une date de reprise. Retrouvez ensuite les échanges dans le journal d’appels.',
    ],
    tip: 'La prise en charge est temporaire. Libérez le rappel si vous passez la main à un collègue.',
    to: '/app/taches?vue=recall',
    cta: 'Voir les rappels',
  },
  {
    id: 'liaison',
    title: 'Passer une consigne à l’équipe',
    area: 'Équipe',
    tags: 'message chat communication messagerie interne cahier liaison prioritaire consigne épingler non lu accusé réception',
    steps: [
      'Ouvrez le cahier de liaison et créez une discussion. Vérifiez ses destinataires et sa visibilité.',
      'Associez éventuellement un dossier, rédigez la consigne puis signalez son importance si nécessaire.',
      'Suivez les réponses et les confirmations de lecture. Clôturez la discussion lorsque le sujet est réglé.',
    ],
    tip: 'Pour une consigne non clinique qui demande une action datée, créez une tâche à partir de la discussion.',
    to: '/app/liaison',
    cta: 'Ouvrir le cahier',
  },
  {
    id: 'equipe',
    title: 'Inviter un collègue au cabinet',
    area: 'Équipe',
    tags: 'inviter équipe compte rôle droits autorisation accès praticien assistant invitation email collaborateur retirer rejoindre changer cabinet',
    account: true,
    steps: [
      'Dans Paramètres, ouvrez Équipe. Le responsable lance l’invitation en indiquant l’adresse du collègue et son rôle.',
      'Le destinataire se connecte avec l’adresse invitée, la vérifie puis accepte l’invitation.',
      'Pour passer d’un espace à l’autre, utilisez le nom du cabinet en haut du menu et vérifiez le rôle indiqué.',
    ],
    tip: 'Chaque personne doit utiliser son propre compte. Le responsable peut ajuster le rôle ou retirer un accès dans Équipe.',
    to: '/app/parametres?onglet=equipe',
    cta: 'Retrouver mon équipe',
  },
  {
    id: 'attente',
    title: 'Réattribuer un créneau libéré',
    area: 'Familles',
    tags: 'liste attente désistement annulation disponibilité motif place libre rendez-vous urgence rapprochement créneaux',
    steps: [
      'Lors de la création d’une tâche de liste d’attente, associez le dossier et renseignez ses disponibilités.',
      'Après une annulation, consultez les rapprochements proposés avec les personnes en attente.',
      'Sélectionnez le dossier à contacter. Planifiez le rendez-vous après accord ou préparez une proposition pour la famille.',
    ],
    tip: 'Un rapprochement ne réserve aucun créneau. La disponibilité est à nouveau vérifiée à la confirmation.',
    to: '/app/taches?vue=waiting',
    cta: 'Consulter la liste',
  },
  {
    id: 'offres',
    title: 'Proposer plusieurs créneaux',
    area: 'Familles',
    tags: 'disponibilité choisir places lien famille proposition attente offre alternative réservation',
    steps: [
      'Dans Familles, accédez aux propositions puis choisissez « Proposer des créneaux ».',
      'Vérifiez le dossier, le lien famille et le motif. Sélectionnez jusqu’à trois horaires puis la durée de validité.',
      'Utilisez le lien famille pour tester le choix. Contrôlez le rendez-vous retenu dans l’agenda et le statut de l’offre.',
    ],
    tip: 'La première confirmation disponible l’emporte. Retirer une offre garde ouverte la tâche d’attente associée.',
    to: '/app/familles?vue=offers',
    cta: 'Voir les propositions',
  },
  {
    id: 'familles',
    title: 'Traiter une demande familiale',
    area: 'Familles',
    tags: 'demande parent modifier reporter annuler confirmer rappel rendez-vous déplacer historique suivi',
    steps: [
      'Ouvrez Familles et consultez les demandes en attente. Identifiez la personne et la séance concernées.',
      'Choisissez la réponse appropriée. Pour un déplacement, examinez les disponibilités avant de fixer le nouvel horaire.',
      'Confirmez votre action. Retrouvez la décision dans l’historique puis vérifiez l’agenda.',
    ],
    tip: 'Une demande de déplacement ou d’annulation attend une décision du cabinet. La confirmation simple est possible depuis le lien famille.',
    to: '/app/familles',
    cta: 'Ouvrir les demandes',
    story: 'familles',
  },
  {
    id: 'foyers',
    title: 'Réunir les membres d’un foyer',
    area: 'Familles',
    tags: 'foyer parent fratrie frères sœurs enfants regrouper association compte famille ensemble',
    steps: [
      'Dans Familles, ouvrez Foyers et créez un groupe. Donnez-lui un nom reconnaissable par l’équipe.',
      'Sélectionnez les dossiers un par un et vérifiez les identités avant de valider.',
      'Retrouvez le groupe pour planifier ensemble, préparer un relevé ou créer un lien avec une sélection de dossiers.',
    ],
    tip: 'Aucun dossier n’est rapproché sur le seul nom de famille. Modifier le groupe révoque les liens créés à partir de ce foyer.',
    to: '/app/familles?vue=homes',
    cta: 'Voir les foyers',
    story: 'familles',
  },
  {
    id: 'fratrie',
    title: 'Planifier ensemble une fratrie',
    area: 'Familles',
    tags: 'foyer groupé simultané enchaîner consécutif parallèle rendez-vous frères sœurs plusieurs enfants fauteuils en même temps',
    steps: [
      'Dans Foyers, choisissez « Planifier ensemble » sur un groupe comportant plusieurs dossiers actifs.',
      'Sélectionnez les enfants, leur ordre, les motifs et les durées. Essayez des séances à la suite ou à la même heure.',
      'Vérifiez les affectations par fauteuil et par praticien. Confirmez toute la proposition en une fois.',
    ],
    tip: 'Pour le même horaire, prévoyez un fauteuil par patient. Un même praticien peut être affecté à deux séances si ses passages ne se chevauchent pas. Si une place manque, essayez les séances à la suite.',
    to: '/app/familles?vue=homes',
    cta: 'Choisir une fratrie',
    story: 'familles',
  },
  {
    id: 'liens',
    title: 'Créer un lien famille et son QR code',
    area: 'Familles',
    tags: 'partager accès portail parents agenda famille QR code lien scanner révoquer arrivée en ligne mobile',
    steps: [
      'Dans Familles, choisissez « Créer un lien famille ». Ajoutez seulement les dossiers à afficher ensemble.',
      'Vérifiez les noms affichés et choisissez une durée. Copiez le lien ou scannez son QR code avant de fermer la fenêtre.',
      'Ouvrez le lien sur un deuxième appareil pour tester la confirmation. Quand le test est fini, révoquez l’accès depuis le cabinet.',
    ],
    tip: 'Toute personne disposant du lien peut consulter les rendez-vous proposés. Ne le diffusez pas publiquement.',
    to: '/app/familles?vue=links',
    cta: 'Gérer les liens',
  },
  {
    id: 'palettes',
    title: 'Retrouver les couleurs choisies pour la séance',
    area: 'Familles',
    access: 'clinical',
    tags: 'atelier couleur palette 3d elastiques famille rendez-vous invitation choix métal céramique',
    steps: [
      'Ouvrez une séance à venir et choisissez « Couleurs ». Depuis Familles, onglet Couleurs, « Préparer les couleurs » permet aussi de sélectionner le dossier et la séance.',
      'Choisissez sur ce poste ou proposez l’atelier à la famille. Vérifiez le lien actif et l’alias avant de confirmer. La famille essaie les couleurs sur le modèle fictif puis transmet la palette.',
      'Dans « À découvrir », ouvrez la réponse. Tournez l’arcade et sélectionnez un numéro pour vérifier sa teinte. « Marquer comme lue » fige la réponse. Une palette classée reste dans l’historique.',
    ],
    tip: 'Les couleurs sont indicatives. Un déplacement du rendez-vous clôt l’invitation. Une palette choisie au cabinet reste privée.',
    to: '/app/familles?vue=couleurs',
    cta: 'Voir les palettes',
    story: 'couleurs',
  },
  {
    id: 'questionnaires',
    title: 'Recueillir un questionnaire',
    area: 'Familles',
    tags: 'formulaire réponses collecte renseigner QR code questionnaire modèle suivi famille',
    steps: [
      'Dans Questionnaires, choisissez le dossier et un modèle disponible pour votre rôle.',
      'Vérifiez les questions puis préparez l’accès par QR code ou lien famille. Utilisez seulement des réponses fictives.',
      'Après soumission, ouvrez la réponse dans le cabinet, relisez-la puis indiquez que vous l’avez traitée.',
    ],
    tip: 'Une fois soumis, le lien de réponse ne permet pas de relire les informations. Les formulaires cliniques sont réservés aux praticiens et au responsable.',
    to: '/app/familles?vue=forms',
    cta: 'Voir les questionnaires',
  },
  {
    id: 'reservation',
    title: 'Ouvrir les premières visites en ligne',
    area: 'Familles',
    tags: 'page publique prise rdv inscription en ligne réserver nouveau premier rendez-vous agenda demande site web réservation carte 3D QR code impression PDF',
    steps: [
      'Dans Premières visites, le responsable choisit un visuel et indique le nom public du cabinet, les horaires et les ressources.',
      'Après publication, choisissez « Créer une carte 3D ». Sur un autre appareil, scannez son QR code. Sélectionnez un horaire et « Utiliser un exemple » pour envoyer une demande fictive.',
      'Dans le cabinet, rapprochez la demande d’un dossier ou créez-en un. Confirmez la visite pour inscrire la séance à l’agenda.',
    ],
    tip: 'Si vous renouvelez l’adresse, remplacez les anciennes cartes. Une demande reste à confirmer par le cabinet. La fermeture de la page conserve les visites déjà confirmées.',
    to: '/app/familles/premiere-visite',
    cta: 'Voir les premières visites',
  },
  {
    id: 'annuaire',
    title: 'Relier un correspondant au dossier',
    area: 'Correspondants',
    tags: 'adresseur annuaire contact téléphone carte QR vcard favori praticien prescripteur npi dentiste',
    steps: [
      'Dans Correspondants, recherchez le professionnel ou la structure. Si le contact manque, ajoutez-le puis vérifiez ses coordonnées.',
      'Ouvrez une fiche patient en modification et associez le correspondant depuis l’annuaire.',
      'Retrouvez les dossiers associés depuis la fiche du contact. Ajoutez-le à vos favoris si vous le consultez souvent.',
    ],
    tip: 'Après un import, le responsable peut rapprocher les noms saisis en texte libre de la bonne fiche. Vérifiez les homonymes.',
    to: '/app/correspondants',
    cta: 'Ouvrir l’annuaire',
  },
  {
    id: 'courriers',
    title: 'Rédiger une lettre et suivre la réponse',
    area: 'Correspondants',
    tags: 'courrier modèle coordonnées adresseur document publipostage changement relance réponse remettre',
    access: 'clinical',
    steps: [
      'Dans Courriers, choisissez un dossier et son destinataire, puis préparez le texte avec le modèle qui convient.',
      'Relisez l’aperçu et les coordonnées avant de valider. Le document est alors figé et son PDF devient disponible.',
      'Une fois le courrier remis, consignez la date et le canal utilisés. Ajoutez une échéance puis notez la réponse à sa réception.',
    ],
    tip: 'La remise reste manuelle. Le suivi dans Super Orto n’expédie aucun courrier ni e-mail au correspondant.',
    to: '/app/correspondants/courriers',
    cta: 'Ouvrir les courriers',
  },
  {
    id: 'impression',
    title: 'Imprimer un lot de courriers',
    area: 'Correspondants',
    tags: 'impression étiquettes adresses enveloppe publipostage papier recto verso planche lot PDF',
    access: 'clinical',
    steps: [
      'Dans Courriers, constituez un lot de documents prêts. Vérifiez les destinataires et l’ordre des lettres.',
      'Choisissez le recto verso si nécessaire. Pour les étiquettes, indiquez la première case libre de la planche.',
      'Imprimez le PDF à taille réelle et vérifiez le résultat. Enregistrez les remises ensemble uniquement après les avoir effectuées.',
    ],
    tip: 'En recto verso, une page blanche peut séparer deux lettres pour que chaque destinataire commence sur une nouvelle feuille.',
    to: '/app/correspondants/courriers',
    cta: 'Préparer un lot',
  },
  {
    id: 'devis',
    title: 'Établir un devis et ses échéances',
    area: 'Finances',
    tags: 'honoraires tarif proposition devis finance contrat paiement mensualités échéancier acompte semestre',
    access: 'clinical',
    steps: [
      'Dans Finances, choisissez « Nouveau devis » puis le dossier. Partez d’un modèle ou saisissez les lignes du devis.',
      'Relisez les montants, les dates et la répartition des échéances. Enregistrez le brouillon et vérifiez son PDF.',
      'Reportez manuellement la décision. L’acceptation active l’échéancier et la saisie des règlements.',
    ],
    tip: 'Les montants des exemples servent à tester l’outil. Ils n’ont aucune valeur de barème professionnel.',
    to: '/app/finances',
    cta: 'Ouvrir les devis',
    story: 'finances',
  },
  {
    id: 'catalogue',
    title: 'Réutiliser un modèle de devis',
    area: 'Finances',
    tags: 'catalogue prix tarifs lignes honoraires modèle dupliquer prestation',
    access: 'clinical',
    steps: [
      'Dans Finances, ouvrez Catalogue pour voir les modèles de devis actifs.',
      'Le responsable peut enregistrer de nouveaux modèles, adapter les tarifs et archiver les anciennes versions.',
      'Ouvrez un nouveau devis à partir d’un modèle. Vérifiez les lignes, les dates et les montants pour ce dossier avant de l’enregistrer.',
    ],
    tip: 'Modifier un modèle conserve les montants et échéanciers des devis déjà créés.',
    to: '/app/finances?vue=catalogue',
    cta: 'Consulter le catalogue',
  },
  {
    id: 'factures',
    title: 'Établir une facture ou un avoir',
    area: 'Finances',
    tags: 'factures avoirs émettre facturation créditer corriger registre PDF destinataire',
    steps: [
      'Le praticien ouvre un devis accepté, choisit Facturer et vérifie le destinataire ainsi que la date de prestation.',
      'Choisissez une échéance, le solde ou une répartition par ligne. Vérifiez l’aperçu avant émission. La pièce numérotée conserve les coordonnées à cette date.',
      'Ouvrez une facture dans le registre pour la télécharger. Le praticien peut créer un avoir, indiquer un motif et corriger une ou plusieurs lignes, partiellement ou en totalité.',
    ],
    tip: 'Ces pièces de démonstration n’ont aucune valeur fiscale. Les règlements sont saisis séparément. Le registre exporte les lignes filtrées sans les noms.',
    to: '/app/finances?vue=bills',
    cta: 'Ouvrir le registre',
    story: 'finances',
  },
  {
    id: 'reglements',
    title: 'Enregistrer un règlement',
    area: 'Finances',
    tags: 'payer encaisser entrer saisir règlement montant paiement reçu argent chèque espèces carte virement solde partiel échéance',
    steps: [
      'Ouvrez le devis accepté et contrôlez le solde du dossier.',
      'Ajoutez le montant reçu, la date et le mode de règlement. Vérifiez ces éléments avant d’enregistrer.',
      'Contrôlez le reste à payer et le journal des règlements. Utilisez l’action « Reçu PDF » pour télécharger le justificatif de démonstration.',
    ],
    tip: 'La saisie consigne une opération fictive. Elle ne débite aucune carte et ne produit pas de feuille de soins.',
    to: '/app/finances?vue=dues',
    cta: 'Voir les échéances',
    story: 'finances',
  },
  {
    id: 'retards',
    title: 'Suivre les échéances en retard',
    area: 'Finances',
    tags: 'impayé dû relance reste à payer échéances échues créance solde rappel',
    steps: [
      'Dans Finances, ouvrez « En retard » et recherchez le dossier concerné.',
      'Vérifiez les échéances, le solde du devis et les mouvements déjà enregistrés.',
      'Préparez une tâche de suivi avec une échéance et un responsable. Après régularisation, contrôlez le solde actualisé.',
    ],
    tip: 'Cette liste sert au suivi interne. Aucun rappel de paiement n’est envoyé automatiquement.',
    to: '/app/finances?vue=late',
    cta: 'Voir les retards',
  },
  {
    id: 'comptes',
    title: 'Répartir un paiement familial',
    area: 'Finances',
    tags: 'payer famille regrouper foyer comptes relevé fratrie règlement groupé rapport familial répartir plusieurs solde',
    steps: [
      'Dans Comptes, sélectionnez les dossiers à regrouper. Ouvrez le relevé familial et vérifiez chaque identité.',
      'Choisissez « Répartir un règlement ». Entrez le total, puis vérifiez la répartition proposée ou saisissez vos parts.',
      'Assurez-vous que la somme des parts correspond au montant reçu. Enregistrez et contrôlez le nouveau relevé.',
    ],
    tip: 'La sélection de dossiers pour un relevé ponctuel ne crée aucun lien familial permanent.',
    to: '/app/finances?vue=accounts',
    cta: 'Ouvrir les comptes',
  },
  {
    id: 'caisse',
    title: 'Contrôler la caisse du jour',
    area: 'Finances',
    tags: 'journal caisse clôturer fermeture rouvrir balance opérations espèces paiements correction PDF',
    steps: [
      'Ouvrez Caisse et choisissez la date à vérifier.',
      'Rapprochez les écritures des totaux par mode de règlement. Téléchargez le PDF si nécessaire.',
      'Le responsable peut ensuite clôturer la journée. Pour corriger une journée déjà clôturée, il devra d’abord la rouvrir.',
    ],
    tip: 'La clôture empêche de saisir un règlement à cette date. Elle est distincte de la liste de fermeture du cabinet.',
    to: '/app/finances?vue=cash',
    cta: 'Vérifier la caisse',
  },
  {
    id: 'remises',
    title: 'Préparer et pointer une remise',
    area: 'Finances',
    tags: 'remise rapprochement bancaire dépôt chèque banque bordereau pointer contestation',
    access: 'owner',
    steps: [
      'Dans Remises, choisissez le mode de règlement puis les encaissements concernés.',
      'Vérifiez le total et l’intégralité des règlements répartis sur plusieurs dossiers. Enregistrez le lot et téléchargez le bordereau.',
      'Comparez la remise au relevé de test. Pointez-la si tout concorde ou signalez un écart pour l’examiner.',
    ],
    tip: 'Le rapprochement est manuel. Aucune opération n’est transmise à une banque.',
    to: '/app/finances?vue=deposits',
    cta: 'Gérer les remises',
  },
  {
    id: 'tresorerie',
    title: 'Prévoir les dépenses du cabinet',
    area: 'Finances',
    tags: 'trésorerie sortie coût facture fournisseur récurrente charge échéance mois prévision justificatif',
    access: 'owner',
    steps: [
      'Dans Trésorerie, choisissez le mois puis ajoutez une dépense ponctuelle ou récurrente.',
      'Indiquez le fournisseur, le montant et la date. Ajoutez au besoin un justificatif fictif.',
      'Marquez les dépenses réglées au fil du mois. Comparez les prévisions aux montants enregistrés et exportez votre relevé.',
    ],
    tip: 'Pour éviter les doubles saisies, partez de la commande fournisseur si vous avez déjà enregistré l’achat dans Stock.',
    to: '/app/finances?vue=treasury',
    cta: 'Voir la trésorerie',
  },
  {
    id: 'accords',
    title: 'Suivre une demande d’accord préalable',
    area: 'Finances',
    tags: 'dap dep entente préalable sécurité sociale sécu ameli assurance maladie carte vitale sesam télétransmission remboursement tiers payant S3150 S3155',
    steps: [
      'Dans Prise en charge, choisissez « Suivre une demande ». Sélectionnez le dossier et indiquez la période.',
      'Reportez le statut, les dates disponibles et la prochaine vérification. Les formulaires officiels sont accessibles depuis cet écran.',
      'Après vérification auprès de l’organisme, renseignez manuellement la décision et la date correspondante.',
    ],
    tip: 'Un rappel ne vaut pas accord. Aucune décision automatique, lecture de carte Vitale ou télétransmission n’est active dans cette version.',
    to: '/app/accords',
    cta: 'Suivre les demandes',
  },
  {
    id: 'activite',
    title: 'Lire le bilan d’activité',
    area: 'Finances',
    tags: 'activité stats statistiques chiffres bilan rapport graphique chiffre d’affaires synthèse pilotage planning fréquentation présence',
    steps: [
      'Dans Activité, sélectionnez une période et vérifiez ses dates exactes.',
      'Passez du cabinet à un praticien pour étudier les séances qui lui sont affectées. Parcourez les graphiques pour voir le détail.',
      'Revenez à la vue du cabinet pour les indicateurs communs. Le responsable peut exporter le bilan en PDF ou CSV.',
    ],
    tip: 'Lisez la période de chaque indicateur. Un solde à ce jour peut inclure des devis antérieurs à la période affichée.',
    to: '/app/activite',
    cta: 'Voir mon activité',
    story: 'bilan',
  },
  {
    id: 'laboratoire',
    title: 'Suivre un travail de laboratoire',
    area: 'Matériel',
    tags: 'labo prothésiste atelier travail commande dispositif lot numéro série traçabilité date livraison réception retard',
    steps: [
      'Dans Laboratoire, créez un travail pour un patient. Précisez l’atelier, le délai et la séance concernée.',
      'Mettez le statut à jour au fil des échanges. Contrôlez les retards avant la prochaine visite.',
      'À la réception, vérifiez la référence, indiquez les numéros de lot ou de série disponibles puis enregistrez.',
    ],
    tip: 'L’historique conserve les modifications apportées au travail. Retrouvez aussi les demandes depuis la rubrique Laboratoire du patient.',
    to: '/app/laboratoire',
    cta: 'Voir le laboratoire',
    story: 'atelier',
  },
  {
    id: 'envoi',
    title: 'Grouper un envoi au laboratoire',
    area: 'Matériel',
    tags: 'expédition suivi envoi groupé bordereau colis atelier laboratoire numéro transporteur PDF',
    steps: [
      'Dans Laboratoire, choisissez « Préparer un envoi » et l’atelier de destination.',
      'Sélectionnez les travaux prêts pour cet atelier. Contrôlez les numéros de dossier sur le bordereau.',
      'Après expédition, reportez le suivi et marquez l’envoi. Contrôlez chaque travail à réception.',
    ],
    tip: 'Le bordereau rassemble les travaux sélectionnés. L’acheminement et les échanges avec le laboratoire restent à organiser par le cabinet.',
    to: '/app/laboratoire',
    cta: 'Préparer un envoi',
  },
  {
    id: 'stock',
    title: 'Suivre les lots et les seuils',
    area: 'Matériel',
    tags: 'stock inventaire article référence produit date péremption rupture entrée sortie quantité seuil QR étiquette',
    steps: [
      'Dans Stock, retrouvez un lot ou créez sa fiche avec la référence, la quantité et le seuil.',
      'Consignez les entrées et sorties. Vérifiez les lots au seuil et les dates à surveiller.',
      'Imprimez les étiquettes si nécessaire. Scannez le QR code puis connectez-vous pour retrouver le lot dans son cabinet.',
    ],
    tip: 'Le QR code donne un raccourci vers le lot. Il ne rend pas les informations du stock publiques.',
    to: '/app/stock',
    cta: 'Voir l’inventaire',
    story: 'stock',
  },
  {
    id: 'comptage',
    title: 'Faire un comptage physique',
    area: 'Matériel',
    tags: 'inventaire quantité physique écart compter corriger ajuster régulariser stock historique',
    steps: [
      'Sélectionnez les lots à compter depuis l’inventaire. Lancez le comptage et saisissez les quantités constatées.',
      'Vérifiez les écarts avant de valider. Si un lot a changé entre-temps, revérifiez-le à partir des données à jour.',
      'Retrouvez le compte rendu dans Comptages et téléchargez le PDF ou le CSV pour contrôler les ajustements.',
    ],
    tip: 'Chaque différence validée crée un mouvement. N’utilisez pas un comptage à la place d’une livraison fournisseur.',
    to: '/app/stock?vue=counts',
    cta: 'Voir les comptages',
  },
  {
    id: 'achats',
    title: 'Commander et réceptionner un achat',
    area: 'Matériel',
    tags: 'stock réassort achat fournisseur bon livraison partielle réception reliquat commande dépense',
    steps: [
      'Depuis les achats ou un lot à réapprovisionner, préparez un bon pour un fournisseur. Vérifiez quantités et prix.',
      'Téléchargez le PDF. Lorsque vous avez effectué l’envoi, indiquez-le dans la commande.',
      'À chaque réception, renseignez seulement les quantités livrées et leurs lots. Laissez le reliquat ouvert ou annulez-le avec un motif.',
    ],
    tip: 'Une réception crédite le stock. Le responsable peut ensuite préparer la dépense correspondante dans Trésorerie.',
    to: '/app/stock?vue=orders',
    cta: 'Gérer les achats',
  },
  {
    id: 'cabinet',
    title: 'Configurer le cabinet et les fauteuils',
    area: 'Administration',
    tags: 'paramètres réglages nom nombre fauteuils arrivée autonome enregistrer check in signaler accueil',
    access: 'owner',
    steps: [
      'Ouvrez Cabinet dans Paramètres. Vérifiez le nom et les coordonnées fictives utilisés sur les documents.',
      'Réglez le nombre de fauteuils et enregistrez avant de poursuivre avec les horaires par jour.',
      'Si vous souhaitez tester l’arrivée autonome, autorisez le signalement depuis les liens famille et enregistrez.',
    ],
    tip: 'Avec cette option, une famille peut signaler son arrivée de 30 minutes avant à 20 minutes après le rendez-vous.',
    to: '/app/parametres?onglet=cabinet',
    cta: 'Configurer le cabinet',
  },
  {
    id: 'compte',
    title: 'Sécuriser son compte et ses appareils',
    area: 'Administration',
    tags: 'connexion double authentification 2FA MFA TOTP codes secours sécurité vérification appareil sessions mot de passe déconnexion',
    account: true,
    steps: [
      'Dans Paramètres, ouvrez Compte et vérifiez votre adresse e-mail.',
      'Activez la double authentification. Suivez les étapes avec votre application, conservez vos codes de secours en lieu sûr et validez l’activation.',
      'Consultez la liste de vos appareils et fermez les sessions que vous n’utilisez plus.',
    ],
    tip: 'Les codes de secours sont à usage unique. Vous pouvez les remplacer depuis votre compte. Ne les transmettez à personne.',
    to: '/app/parametres?onglet=compte',
    cta: 'Ouvrir mon compte',
  },
  {
    id: 'modeles',
    title: 'Préparer un modèle de note',
    area: 'Administration',
    tags: 'trame texte note séance personnaliser raccourci modèle type',
    access: 'clinical',
    steps: [
      'Dans Paramètres, choisissez Modèles et créez un modèle de note.',
      'Donnez-lui un nom, une catégorie et un titre. Rédigez une trame générique sans information propre à un patient.',
      'Enregistrez le modèle puis retrouvez-le dans une nouvelle note. Complétez et vérifiez le texte avant de l’ajouter au dossier.',
    ],
    tip: 'Les notes déjà créées restent dans les dossiers même si le modèle est retiré.',
    to: '/app/parametres?onglet=modeles',
    cta: 'Gérer les modèles',
  },
  {
    id: 'reprise',
    title: 'Reprendre les dossiers d’un ancien logiciel',
    area: 'Administration',
    tags: 'assistant migration changement transfert importer CSV excel colonnes doublons dossiers patients contacts numéros références ancien orthoadvance orthalis',
    access: 'owner',
    steps: [
      'Dans Reprise, téléchargez le modèle CSV des dossiers. Préparez un petit lot de test entièrement fictif, avec une référence distincte par dossier.',
      'Importez le fichier ou collez le tableau. Associez les colonnes, vérifiez l’aperçu et traitez les erreurs et doublons.',
      'Confirmez les lignes retenues et vérifiez les nouvelles fiches. Gardez le tableau de correspondance des anciens et nouveaux numéros.',
    ],
    tip: 'Le chargement est limité à 500 lignes par lot. Les dossiers existants ne sont jamais remplacés par cet import.',
    to: '/app/reprise',
    cta: 'Ouvrir la reprise',
    story: 'reprise',
  },
  {
    id: 'reprise-documents',
    title: 'Reprendre les photos, PDF et modèles 3D',
    area: 'Administration',
    tags: 'migration fichiers documents originaux anciens dossiers image STL archive empreinte ZIP copie démonstration',
    access: 'owner',
    steps: [
      'Dans Reprise, ouvrez Documents. Importez les dossiers fictifs avant leurs pièces. « Essayer avec 3 documents » prépare un petit lot de démonstration.',
      'Choisissez une copie Super Orto avec les originaux, un tableau documents.csv accompagné des fichiers ou un dossier comportant un sous-dossier par référence. Vérifiez les correspondances et les aperçus.',
      'Cochez les pièces à classer. Le lot est limité à 30 fichiers, 8 Mo maximum par pièce et 16 Mo au total. Confirmez les destinations, puis ouvrez le lot dans l’historique.',
    ],
    tip: 'Le ZIP est lu sur votre appareil. Seuls les originaux choisis sont envoyés. Les annotations et les autres données de la copie restent hors de cet import.',
    to: '/app/reprise?vue=files',
    cta: 'Préparer les documents',
    story: 'reprise',
  },
  {
    id: 'historique',
    title: 'Importer des notes et rendez-vous',
    area: 'Administration',
    tags: 'historique migration dossier planning rdv reprise agenda anciennes notes import référence CSV',
    access: 'owner',
    steps: [
      'Chargez d’abord les dossiers. Dans Reprise, sélectionnez les notes ou les rendez-vous et téléchargez le modèle correspondant.',
      'Préparez les lignes fictives avec les références des dossiers. Vérifiez les auteurs, les dates et, pour les séances, les ressources et le statut.',
      'Vérifiez les correspondances dans l’aperçu. Corrigez les conflits ou retirez les lignes concernées avant de valider.',
    ],
    tip: 'Préférez une référence unique. Le rapprochement par nom, prénom et date de naissance ne peut pas départager deux fiches identiques.',
    to: '/app/reprise',
    cta: 'Préparer un import',
  },
  {
    id: 'export',
    title: 'Télécharger une archive du cabinet',
    area: 'Administration',
    tags: 'sauvegarde zip export réversibilité données CSV télécharger JSON pièces dossier manifest fichiers copie',
    access: 'owner',
    steps: [
      'Dans Paramètres, ouvrez Données pour préparer l’archive du cabinet. Pour un seul patient, ouvrez plutôt l’historique de son dossier.',
      'Vérifiez le périmètre et les pièces incluses. Confirmez le téléchargement sur un appareil sous votre contrôle.',
      'Ouvrez le guide de lecture du ZIP et vérifiez les fichiers. Rangez la copie à un emplacement protégé.',
    ],
    tip: 'L’archive téléchargée n’est pas chiffrée. Elle permet de consulter et récupérer les contenus exportés, sans restauration automatique du cabinet.',
    to: '/app/parametres?onglet=donnees',
    cta: 'Voir les données',
  },
  {
    id: 'journal',
    title: 'Retrouver une action du cabinet',
    area: 'Administration',
    tags: 'journal activité qui traçabilité modification utilisateur dernière opération historique audit',
    access: 'owner',
    steps: [
      'Dans Paramètres, ouvrez Journal pour consulter les dernières actions enregistrées au cabinet.',
      'Repérez l’opération à partir de sa date, de son type et du membre indiqué.',
      'Lorsque l’action concerne un dossier, consultez aussi son historique et l’état actuel de la rubrique concernée.',
    ],
    tip: 'Le journal indique les opérations enregistrées. Il ne permet pas de revenir à une version précédente du cabinet.',
    to: '/app/parametres?onglet=journal',
    cta: 'Ouvrir le journal',
  },
  {
    id: 'connexion',
    title: 'Reprendre après une coupure',
    area: 'Administration',
    tags: 'hors ligne perte réseau erreur actualiser rafraîchir connexion connexion lente déconnecté synchronisation en direct panne interruption',
    steps: [
      'Si une alerte réseau apparaît pendant une saisie, gardez la fenêtre ouverte. Les informations visibles peuvent dater du dernier rafraîchissement.',
      'Rétablissez la connexion et relancez l’actualisation. Contrôlez l’état du dossier et les opérations déjà enregistrées.',
      'Avant de valider à nouveau une action interrompue, assurez-vous qu’elle n’est pas déjà passée. Vérifiez son résultat à l’écran.',
    ],
    tip: 'Il n’y a pas d’envoi différé automatique. Une saisie non enregistrée peut disparaître si vous fermez la fenêtre ou si la session expire.',
    to: '/app/aujourdhui',
    cta: 'Revenir à ma journée',
  },
]

export function guidesFor(role: Role, demo: boolean) {
  return book.filter(
    (g) =>
      !(g.account && demo) &&
      (g.access === 'owner' ? role === 'owner' : g.access === 'clinical' ? role !== 'assistant' : true),
  )
}

const stop = new Set(
  'a au aux avec c ca ce cette comment veux voudrais aimerais besoin doit faut peux d de des dois du elle en est et faire il j je l la le les m ma me mes mon n on ou par peut pour puis qu quand que quel quelle quels quelles qui s sa se son sur un une utiliser voir vous'.split(
    ' ',
  ),
)
function words(text: string) {
  return plain(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

// Match accented French and several keywords in any order. Prefer the actual
// title to a term that just happens to occur in an instruction or aside.
const index = new Map(
  book.map((g) => [
    g,
    [words(g.title), words(g.tags), words(g.area), words([...g.steps, g.tip].join(' '))],
  ]),
)
export function searchGuides(list: Guide[], query: string) {
  const all = words(query.slice(0, 120))
  const useful = all.filter((w) => !stop.has(w))
  const terms = Array.from(new Set(useful.length ? useful : all))
  if (!terms.length) return list
  const hits: { guide: Guide; score: number }[] = []
  for (const guide of list) {
    const groups = index.get(guide)!
    let score = 0
    for (const term of terms) {
      const stem = term.length > 4 ? term.replace(/s$/, '') : term
      const root = stem.length >= 6 && stem.endsWith('er') ? stem.slice(0, -2) : stem
      let relevance = 0
      for (const [i, tokens] of groups.entries()) {
        const weight = [24, 17, 8, 2][i]
        if (weight <= relevance) break
        if (tokens.some((w) => w === term || w === stem)) relevance = weight
        else if (tokens.some((w) => w.startsWith(root))) relevance = Math.max(relevance, weight / 2)
      }
      if (!relevance) {
        score = 0
        break
      }
      score += relevance
    }
    if (score) hits.push({ guide, score })
  }
  return hits.sort((a, b) => b.score - a.score).map((hit) => hit.guide)
}

// A specific destination beats the generic route. Ignore parameters that
// only affect the chosen day, search, density or identity of a patient.
export function currentGuide(list: Guide[], path: string, params: URLSearchParams) {
  const fallback = list[0]
  const byId = (id: string) => list.find((g) => g.id === id)
  const article = (id: string | null) => (id ? byId(id) : null)
  if (path === '/app/aide') return article(params.get('sujet')) ?? fallback
  const screen = path.replace(/^(\/app\/patients)\/[^/]+$/, '$1/:id')
  const view = params.get('vue'),
    section = params.get('onglet')
  if (screen === '/app/patients/:id') {
    if (view === 'presentation') return byId('presentation') ?? byId('dossier')!
    if (section === 'finances' && view === 'bills') return byId('factures')!
    if (view === '3d' && section === 'schema') return byId('schema') ?? byId('dossier')!
    if (view === '3d') return byId('modele') ?? byId('documents')!
    const patientAreas: Record<string, string> = {
      documents: byId('photos') ? 'photos' : 'documents',
      rdv: 'agenda',
      finances: byId('devis') ? 'devis' : 'reglements',
      famille: view === 'couleurs' && byId('palettes') ? 'palettes' : 'liens',
      courriers: 'courriers',
      taches: 'taches',
      laboratoire: 'laboratoire',
      accords: 'accords',
      historique: 'chronologie',
    }
    const id = Object.hasOwn(patientAreas, section ?? '') ? patientAreas[section!] : undefined
    if (id) return byId(id) ?? byId('dossier')!
  }
  if (screen === '/app/parametres' && (!section || section === 'cabinet'))
    return (!section && byId('compte')) || byId('cabinet') || byId('essai')!
  if (screen === '/app/finances' && (!view || view === 'quotes'))
    return byId('devis') ?? byId('reglements')!
  let best: Guide | undefined,
    specificity = -1
  for (const guide of list) {
    const [page, query] = guide.to.split('?')
    if (page !== screen) continue
    const keys = new URLSearchParams(query)
    if (keys.size > specificity && [...keys].every(([key, v]) => params.get(key) === v)) {
      best = guide
      specificity = keys.size
    }
  }
  return best ?? (screen === '/app/agenda' ? byId('agenda')! : fallback)
}
