import { findTopic, guidePath, type Topic } from '../../shared/guide.ts'
import type { PatientSummary } from '../../shared/models.ts'

type Exercise = {
  topic: Topic['slug']
  target: string
  title: string
  instruction: string
  result: string
}

export const workshops = [
  {
    slug: 'accueil',
    label: 'À l’accueil',
    description:
      'Un parent appelle. Cherchez une place après l’école et préparez deux visites pour une fratrie fictive.',
    steps: [
      {
        topic: 'agenda',
        target: 'week',
        title: 'Voir toute la semaine',
        instruction: 'Passez du jour à « Semaine » pour repérer les journées les plus chargées.',
        result: 'Vous pouvez cliquer sur une date pour retrouver le détail de ses fauteuils.',
      },
      {
        topic: 'disponibilites',
        target: 'late',
        title: 'Trouver une place après l’école',
        instruction: 'Sélectionnez « Après 16 h » pour comparer les prochains créneaux libres.',
        result:
          'Plus le bleu est soutenu, plus il y a de choix. Vous pouvez proposer jusqu’à trois horaires à la famille.',
      },
      {
        topic: 'accueil',
        target: 'chair',
        title: 'Suivre un fauteuil',
        instruction: 'Touchez « Fauteuil 1 » pour isoler ses passages dans la salle d’attente.',
        result:
          'La file suit ce fauteuil. Vous pouvez revenir à l’ensemble en touchant de nouveau sa carte.',
      },
      {
        topic: 'familles',
        target: 'family',
        title: 'Accueillir une fratrie',
        instruction:
          'Ouvrez « Planifier ensemble » et regardez les horaires proposés. Fermez sans réserver.',
        result:
          'Avec deux fauteuils et des passages décalés, les deux enfants peuvent arriver ensemble. Vous pouvez aussi les recevoir à la suite.',
      },
    ],
  },
  {
    slug: 'soins',
    label: 'Au fauteuil',
    description:
      'Découvrez le dossier fictif de Louise. Relisez son schéma 3D, comparez deux photos et préparez sa consultation.',
    steps: [
      {
        topic: 'schema',
        target: 'versions',
        title: 'Remonter le temps en 3D',
        instruction: 'Sur le schéma de Louise, ouvrez « Versions » pour revoir ses anciens repères.',
        result:
          'Déplacez le curseur pour comparer chaque version à celle d’aujourd’hui. Le dossier reste intact.',
      },
      {
        topic: 'imagerie',
        target: 'compare',
        title: 'Superposer deux photos',
        instruction:
          'Cliquez sur « Comparer ». Faites glisser la séparation entre les photos, puis fermez la fenêtre.',
        result: 'Vous venez d’ouvrir les photos du même modèle avec et sans aligneur.',
      },
      {
        topic: 'chronologie',
        target: 'period',
        title: 'Revenir sur un mois',
        instruction:
          'Choisissez une barre de couleur dans la chronologie pour relire les événements de la période.',
        result:
          'Vous pouvez rouvrir une pièce depuis la liste ou choisir les éléments à transmettre dans une synthèse PDF.',
      },
      {
        topic: 'consultation',
        target: 'present',
        title: 'Préparer le rendez-vous',
        instruction:
          'Ouvrez « Présenter » pour choisir ce que Louise verra à l’écran, puis fermez la préparation.',
        result:
          'Vous gardez la main sur ce qui sera présenté, jusqu’aux photos, aux prochains rendez-vous et au mémo.',
      },
    ],
  },
  {
    slug: 'gestion',
    label: 'Avant de partir',
    description:
      'Retrouvez les commandes à surveiller, les stocks à renouveler et les factures du cabinet fictif. Terminez par un bilan.',
    steps: [
      {
        topic: 'atelier',
        target: 'lab',
        title: 'Vérifier le laboratoire',
        instruction:
          'Cliquez sur « À vérifier » pour isoler les commandes qui méritent votre attention.',
        result:
          'Les alertes permettent de vérifier une livraison avant le prochain passage au fauteuil.',
      },
      {
        topic: 'stock',
        target: 'low',
        title: 'Anticiper un réassort',
        instruction: 'Ouvrez « Alertes » pour repérer les lots à surveiller dans le stock du cabinet.',
        result: 'Vous pouvez préparer une commande fournisseur à partir des lots à réapprovisionner.',
      },
      {
        topic: 'finances',
        target: 'bills',
        title: 'Retrouver les factures',
        instruction: 'Dans Finances, choisissez « Factures » pour ouvrir le registre du cabinet.',
        result: 'Le registre réunit factures et avoirs. Les règlements se suivent séparément.',
      },
      {
        topic: 'bilan',
        target: 'quarter',
        title: 'Prendre du recul',
        instruction:
          'Sélectionnez « 90 jours » pour comparer l’activité du cabinet à la période précédente.',
        result:
          'Le bilan actualise les indicateurs et les graphiques. Vous pouvez aussi choisir des dates précises.',
      },
    ],
  },
] as const satisfies readonly {
  slug: string
  label: string
  description: string
  steps: readonly [Exercise, Exercise, Exercise, Exercise]
}[]

export type Workshop = (typeof workshops)[number]
export const findWorkshop = (slug?: string | null) => workshops.find((w) => w.slug === slug)
export const workshopLink = (w: Workshop) => '/demo?visite=' + w.slug

// Enter the screen just before a dialog opens. The visitor performs each action.
export function exerciseTopic(step: Exercise): Topic {
  return findTopic(step.topic)!
}
export function exercisePath(step: Exercise, patients: PatientSummary[]) {
  const path = guidePath(exerciseTopic(step), patients)
  if (step.topic === 'imagerie') return path.replace('&vue=3d', '')
  if (step.topic === 'consultation') return path.replace('?vue=presentation', '')
  return path
}

export type Progress = { course: Workshop; index: number; done: boolean[] }
export function initialProgress(course: Workshop): Progress {
  return { course, index: 0, done: course.steps.map(() => false) }
}

// No route, patient identifier or content from the practice is saved here.
const key = 'orto.workshop'
let fallback: string | null | undefined
export function rememberWorkshop(until: string | undefined, state: Progress | null) {
  const value =
    until && state
      ? JSON.stringify({ until, slug: state.course.slug, index: state.index, done: state.done })
      : null
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
    fallback = undefined
  } catch {
    // The visit can still continue in memory when the storage quota is exhausted.
    fallback = value
  }
}
export function restoreProgress(until: string | undefined, value: string | null): Progress | null {
  if (!until || !value) return null
  try {
    const { until: expiry, slug, index, done } = JSON.parse(value)
    const course = findWorkshop(slug)
    if (
      !course ||
      expiry !== until ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= course.steps.length ||
      !Array.isArray(done) ||
      done.length !== course.steps.length ||
      done.some((b) => typeof b !== 'boolean')
    )
      return null
    return { course, index, done }
  } catch {
    return null
  }
}
export function savedWorkshop(until: string | undefined) {
  if (!until) return null
  try {
    return restoreProgress(until, fallback === undefined ? sessionStorage.getItem(key) : fallback)
  } catch {
    return null
  }
}
