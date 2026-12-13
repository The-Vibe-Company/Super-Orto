import type { Topic } from '../../shared/guide'
type Highlight = [label: string, detail: string, x: number, y: number, phoneX: number, phoneY: number]
export type Story = {
  title: [string, string]
  description: string
  parts: [Highlight, Highlight, Highlight]
}

export const stories: Record<Topic['slug'], Story> = {
  journee: {
    title: ['La journée,', 'en un regard.'],
    description:
      'Camille ouvre le cabinet. Les arrivées, la séance en cours et les rappels de l’équipe l’attendent sur un seul écran.',
    parts: [
      [
        'L’essentiel du matin',
        'Ouvrez directement les rendez-vous, la salle d’attente ou les rappels depuis les compteurs.',
        55,
        40,
        47,
        37,
      ],
      [
        'La séance en cours',
        'Retrouvez la fiche du patient au fauteuil et consignez la suite de son traitement.',
        90,
        59,
        84,
        60,
      ],
      [
        'Le fil des rendez-vous',
        'Sélectionnez un jour, puis un patient pour préparer sa visite.',
        50,
        70,
        78,
        79,
      ],
    ],
  },
  agenda: {
    title: ['Un agenda,', 'plusieurs fauteuils.'],
    description:
      'Un rendez-vous se décale pendant que le téléphone sonne. Retrouvez une place qui convient au patient et à l’équipe.',
    parts: [
      [
        'Une place se libère',
        'Consultez la liste d’attente et proposez les créneaux compatibles à une famille.',
        59,
        23,
        82,
        28,
      ],
      [
        'Chacun sa vue',
        'Affichez la journée par fauteuil ou par praticien. Ouvrez « Passages » pour suivre les interventions prévues entre les fauteuils.',
        55,
        36,
        71,
        52,
      ],
      [
        'Un changement de dernière minute',
        'Déplacez une séance ou modifiez-la depuis sa fiche. Le planning vérifie les conflits avant de valider.',
        70,
        60,
        67,
        81,
      ],
    ],
  },
  passages: {
    title: ['Un praticien,', 'deux fauteuils.'],
    description:
      'Jade et Zoé ont rendez-vous à la même heure. Le praticien commence avec Jade, rejoint Zoé, puis revient au premier fauteuil.',
    parts: [
      [
        'Le passage de 9 h 10',
        'Lancez la lecture ou choisissez une heure pour voir à quel fauteuil le praticien est attendu.',
        35,
        36,
        76,
        19,
      ],
      [
        'Un fauteuil reste réservé',
        'Le socle s’allume pendant le passage. Le premier fauteuil reste réservé à Jade même lorsque le praticien est avec Zoé.',
        64,
        43,
        69,
        48,
      ],
      [
        'La journée en détail',
        'Sélectionnez un passage sur la frise. La couleur vive marque le passage, le fond clair la séance complète.',
        48,
        77,
        46,
        78,
      ],
    ],
  },
  disponibilites: {
    title: ['Sept jours,', 'une place.'],
    description:
      'Après l’école et avant la fermeture du cabinet, quelle place reste-t-il pour un contrôle de vingt minutes ?',
    parts: [
      [
        'À la sortie de l’école',
        'Choisissez « Après 16 h ». La recherche tient compte des horaires de l’équipe, des pauses et des absences.',
        35,
        44,
        81,
        12,
      ],
      [
        'Une semaine en couleurs',
        'Chaque case donne le premier départ de l’heure. Plus le bleu est soutenu, plus il y a de choix.',
        46,
        82,
        43,
        65,
      ],
      [
        'Le rendez-vous qui convient',
        'Choisissez une heure et un fauteuil. Réservez ou proposez jusqu’à trois créneaux à la famille depuis le dossier sélectionné.',
        79,
        70,
        30,
        36,
      ],
    ],
  },
  accueil: {
    title: ['De l’arrivée', 'au fauteuil.'],
    description:
      'Repérez les familles qui attendent, appelez un numéro et ouvrez « Départs » pour les rendez-vous et les échéances de fin de séance.',
    parts: [
      [
        'Les temps d’attente',
        'Repérez les familles qui attendent et consultez la durée moyenne depuis leur arrivée.',
        41,
        29,
        79,
        34,
      ],
      [
        'L’appel par numéro',
        'Ouvrez un écran dédié à la salle d’attente et appelez le ticket sans afficher le nom du patient.',
        74,
        15,
        74,
        20,
      ],
      [
        'Le passage en séance',
        'Installez le patient au fauteuil prévu ou réaffectez-le si une autre place est disponible.',
        64,
        70,
        67,
        96,
      ],
    ],
  },
  departs: {
    title: ['Après la séance,', 'le départ.'],
    description:
      'Jade quitte le fauteuil. Au secrétariat, un membre de l’équipe prend le relais pour vérifier son prochain rendez-vous et les échéances.',
    parts: [
      [
        'Prévenir ses collègues',
        'Choisissez le passage de Jade, puis « Je m’en occupe ». Les autres postes voient aussitôt qui suit son départ.',
        54,
        88,
        28,
        90,
      ],
      [
        'Remettre une date',
        'Remettez la carte du prochain rendez-vous. Son code QR permet d’ajouter l’heure à un agenda sans indiquer le nom ni le motif.',
        64,
        64,
        59,
        52,
      ],
      [
        'Finaliser le départ',
        'Vérifiez les échéances, puis relisez le départ. S’il reste une date à trouver, vous pouvez créer un rappel pour l’équipe.',
        90,
        89,
        79,
        84,
      ],
    ],
  },
  equipe: {
    title: ['Une équipe,', 'un tableau.'],
    description:
      'Le secrétariat et les praticiens se partagent les tâches, du rappel d’une famille au suivi d’un retour du labo.',
    parts: [
      [
        'La priorité du jour',
        'Repérez ce qui attend une réponse et ce qui a déjà été traité.',
        45,
        35,
        34,
        38,
      ],
      [
        'La liste d’attente',
        'Renseignez les disponibilités de chaque patient pour retrouver des candidats après une annulation.',
        87,
        34,
        83,
        39,
      ],
      [
        'Du premier appel à la clôture',
        'Attribuez les actions, suivez leur avancement et programmez les tâches récurrentes.',
        53,
        74,
        85,
        83,
      ],
    ],
  },
  dossier: {
    title: ['Le dossier', 'de Louise.'],
    description:
      'Avant que Louise entre, retrouvez en quelques secondes son appareil, sa progression et les notes de l’équipe.',
    parts: [
      [
        'D’un patient au suivant',
        'Parcourez les patients du jour sans perdre la rubrique que vous consultez.',
        90,
        11,
        81,
        10,
      ],
      [
        'Les étapes du traitement',
        'Ouvrez le parcours pour retrouver les aligneurs remis et les contrôles à venir.',
        48,
        52,
        54,
        55,
      ],
      [
        'La fiche de séance',
        'Consignez une note, actualisez la progression et préparez une tâche de suivi au même endroit.',
        83,
        19,
        45,
        26,
      ],
    ],
  },
  parcours: {
    title: ['Le traitement,', 'étape par étape.'],
    description:
      'Louise passe à son huitième aligneur. Toute l’équipe peut retrouver les remises, les dates et les étapes déjà validées.',
    parts: [
      [
        'La progression',
        'Visualisez le numéro en cours parmi les étapes définies par le praticien.',
        39,
        40,
        43,
        43,
      ],
      [
        'Les remises',
        'Sélectionnez le prochain lot et indiquez les arcades concernées, la référence et la date.',
        36,
        68,
        70,
        73,
      ],
      [
        'Le plan de traitement',
        'Consultez les dates prévues et préparez un récapitulatif PDF à remettre au patient.',
        36,
        85,
        55,
        85,
      ],
    ],
  },
  imagerie: {
    title: ['Le modèle,', 'sous tous les angles.'],
    description:
      'Faites pivoter une arcade de démonstration. Dans le dossier, comparez deux photos ou annotez une copie en conservant l’original.',
    parts: [
      [
        'Une vue en volume',
        'Tournez l’arcade, zoomez et passez d’une vue de face à un profil.',
        64,
        47,
        62,
        41,
      ],
      [
        'Le rendu au choix',
        'Passez de la couleur au plâtre ou affichez le maillage du modèle.',
        81,
        74,
        65,
        74,
      ],
      [
        'Un repère sur l’arcade',
        'Sélectionnez un numéro pour situer une dent sur le modèle fictif. Cette illustration est destinée à la découverte.',
        50,
        81,
        50,
        83,
      ],
    ],
  },
  schema: {
    title: ['Chaque dent,', 'son histoire.'],
    description:
      'Retrouvez les repères de Louise sur le plan et sur le modèle en relief. Comparez les versions à deux moments du suivi.',
    parts: [
      [
        'Un même schéma',
        'Affichez les dents permanentes ou temporaires. La sélection suit le passage entre le plan et la vue en volume.',
        34,
        20,
        43,
        25,
      ],
      [
        'Des repères en relief',
        'Tournez le modèle illustratif ou isolez une arcade. Touchez une dent ou son numéro pour y associer un repère.',
        46,
        41,
        56,
        42,
      ],
      [
        'La relecture',
        'Ouvrez Versions et parcourez les annotations passées. Les changements apparaissent à côté du schéma.',
        61,
        20,
        85,
        25,
      ],
    ],
  },
  chronologie: {
    title: ['Le dossier,', 'au fil du temps.'],
    description:
      'Une photo, un rendez-vous, une note du mois dernier… Reconstituez le fil du suivi de Louise et préparez une synthèse.',
    parts: [
      [
        'Revenir à une période',
        'Choisissez une barre pour relire un mois. Basculez sur les événements à venir pour préparer la suite.',
        81,
        32,
        69,
        48,
      ],
      [
        'Retrouver un détail',
        'Filtrez par rubrique ou cherchez un mot. Rouvrez une photo annotée ou un schéma 3D dans sa version de l’époque.',
        44,
        49,
        49,
        65,
      ],
      [
        'Préparer un relais',
        'Cochez les événements utiles à la transmission. Le nom, la date de naissance et le texte des notes sont facultatifs.',
        91,
        18,
        59,
        26,
      ],
    ],
  },
  consultation: {
    title: ['Le suivi', 'en grand.'],
    description:
      'Tournez l’écran vers la famille. Montrez le parcours, comparez deux clichés et explorez une arcade en trois dimensions.',
    parts: [
      [
        'Un suivi lisible',
        'Le nombre d’aligneurs et les dates viennent du dossier. Vous choisissez si le prénom apparaît.',
        33,
        55,
        72,
        35,
      ],
      [
        'Des vues à la carte',
        'Choisissez jusqu’à six images, un modèle, trois rendez-vous et un message à retenir.',
        49,
        91,
        42,
        86,
      ],
      [
        'Une pause en un geste',
        'Masquez la présentation avant de reprendre le dossier. Un résumé PDF reprend uniquement votre sélection, hors 3D.',
        87,
        10,
        78,
        9,
      ],
    ],
  },
  familles: {
    title: ['Un seul trajet', 'pour la fratrie.'],
    description:
      'Jade et Zoé ont toutes les deux un contrôle après l’école. Retrouvez leur foyer et réservez les deux rendez-vous en une fois.',
    parts: [
      [
        'Un contact commun',
        'Regroupez les dossiers de votre choix et gardez les coordonnées et préférences au cabinet.',
        51,
        36,
        53,
        60,
      ],
      [
        'Des visites groupées',
        'Choisissez l’ordre, la durée et les motifs. Les visites peuvent se suivre ou commencer ensemble sur deux fauteuils.',
        49,
        56,
        28,
        83,
      ],
      [
        'Un agenda privé',
        'Remettez un lien temporaire pour les dossiers choisis. Les notes et les règlements restent masqués.',
        66,
        56,
        73,
        83,
      ],
    ],
  },
  couleurs: {
    title: ['La palette', 'de la séance.'],
    description:
      'Au cabinet, un enfant choisit ses couleurs. Le jour du rendez-vous, l’équipe retrouve ses préférences sur une arcade 3D fictive.',
    parts: [
      [
        'La bonne séance',
        'Dans Familles, ouvrez Couleurs et sélectionnez une palette. Vérifiez le dossier et l’heure du rendez-vous.',
        59,
        23,
        70,
        21,
      ],
      [
        'Les attaches en détail',
        'Faites tourner le modèle et choisissez « Séparer » pour voir chaque élastique à côté de son attache.',
        43,
        35,
        34,
        32,
      ],
      [
        'Une teinte par position',
        'Sélectionnez un numéro pour lire le nom de la couleur. La palette exprime une préférence. Le praticien confirme le matériel en séance.',
        56,
        62,
        68,
        60,
      ],
    ],
  },
  finances: {
    title: ['Les comptes,', 'au fil des visites.'],
    description:
      'Du devis au règlement, retrouvez les échéances et vérifiez les totaux de la journée avant la clôture de caisse.',
    parts: [
      [
        'Le devis en quelques gestes',
        'Partez d’un modèle du cabinet, ajustez les lignes et répartissez les échéances.',
        92,
        14,
        31,
        20,
      ],
      [
        'Le solde à régler',
        'Retrouvez les devis acceptés, les montants à régler et les dates dépassées.',
        79,
        28,
        82,
        42,
      ],
      [
        'La caisse du jour',
        'Comptabilisez les règlements saisis par mode de paiement. La démo ne réalise aucun débit.',
        34,
        28,
        49,
        29,
      ],
    ],
  },
  atelier: {
    title: ['Le laboratoire,', 'à temps.'],
    description:
      'Un dispositif est attendu pour la prochaine séance. Vérifiez la commande, le colis et sa réception depuis le même écran.',
    parts: [
      [
        'Les envois',
        'Regroupez les commandes pour un même laboratoire et préparez le bordereau PDF.',
        38,
        31,
        49,
        33,
      ],
      [
        'Les délais à surveiller',
        'Retrouvez les retours attendus et les séances à préparer avant l’arrivée du patient.',
        61,
        29,
        23,
        47,
      ],
      [
        'Le suivi par dossier',
        'Conservez les références de lot, le numéro de suivi et l’historique des changements.',
        46,
        71,
        79,
        85,
      ],
    ],
  },
  stock: {
    title: ['Les réserves,', 'sous contrôle.'],
    description:
      'Retrouvez un lot avec son QR code, faites le point sur les quantités et préparez la commande du prochain réassort.',
    parts: [
      [
        'Le comptage',
        'Comparez le stock attendu au comptage physique et conservez un relevé des ajustements.',
        33,
        33,
        49,
        34,
      ],
      [
        'Les alertes',
        'Vérifiez les lots proches du seuil fixé ou dont la date approche.',
        61,
        29,
        48,
        48,
      ],
      [
        'Les mouvements',
        'Tracez les entrées, les sorties et les réceptions partielles des commandes.',
        83,
        61,
        72,
        88,
      ],
    ],
  },
  reprise: {
    title: ['Vos pièces,', 'bien classées.'],
    description:
      'Le cabinet change de logiciel. Retrouvez une arcade 3D, une photo et un PDF dans les dossiers qui leur correspondent.',
    parts: [
      [
        'Un premier aperçu',
        'Ouvrez la première ligne du lot d’essai pour faire tourner le modèle en 3D.',
        36,
        48,
        70,
        47,
      ],
      [
        'Vérifier le dossier',
        'Comparez le nom, la référence et la nature de chaque pièce. Décochez ce qui ne doit pas être repris.',
        51,
        56,
        52,
        66,
      ],
      [
        'Relire le lot',
        '« Vérifier le lot » regroupe les pièces par patient. Relisez les accès avant de confirmer l’import.',
        84,
        78,
        82,
        94,
      ],
    ],
  },
  bilan: {
    title: ['L’activité,', 'dans le détail.'],
    description:
      'À la fin du mois, faites le point sur les séances réalisées, les absences et les sommes enregistrées par le cabinet.',
    parts: [
      [
        'La période à comparer',
        'Choisissez une période et filtrez par praticien. Les indicateurs se comparent à la période précédente.',
        40,
        23,
        56,
        31,
      ],
      [
        'Les variations au jour le jour',
        'Passez des séances aux encaissements ou aux absences sur le graphique.',
        52,
        66,
        55,
        86,
      ],
      [
        'Le bilan à emporter',
        'Conservez les chiffres en PDF ou téléchargez les données au format CSV.',
        91,
        14,
        77,
        22,
      ],
    ],
  },
}
