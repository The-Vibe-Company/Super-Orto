import type { Topic } from '../../shared/guide.ts'
import { overview, type Point, type View } from './camera.ts'

type Room = {
  slug: string
  label: string
  title: [string, string]
  description: string
  pin: Point
  frame: View
  actions: [Topic['slug'], string][]
}

export const rooms = [
  {
    slug: 'reception',
    label: 'Réception',
    title: ['La', 'réception.'],
    description:
      'Un parent appelle. Retrouvez un créneau, préparez un devis ou vérifiez la suite de la journée.',
    pin: [-1.956, 1.477, 2.224],
    frame: { focus: [-3.1, 1.202, 2.246], span: 5.86, altitude: 0.363, yaw: 0.62, light: 0, back: 0 },
    actions: [
      ['agenda', 'Planifier un rendez-vous'],
      ['disponibilites', 'Trouver un créneau'],
      ['passages', 'Suivre les passages'],
      ['finances', 'Préparer un devis'],
      ['journee', 'Voir ma journée'],
    ],
  },
  {
    slug: 'attente',
    label: 'Salle d’attente',
    title: ['La salle', 'd’attente.'],
    description:
      'La famille est arrivée. Prévenez le fauteuil et coordonnez la suite avec votre équipe.',
    pin: [3.288, 1.343, 2.228],
    frame: { focus: [3.05, 0.647, 2.023], span: 5.754, altitude: 0.626, yaw: 1.04, light: 0, back: 0 },
    actions: [
      ['accueil', 'Accueillir un patient'],
      ['dossier', 'Ouvrir un dossier'],
      ['familles', 'Réunir une fratrie'],
      ['equipe', 'Répartir les tâches'],
      ['departs', 'Préparer un départ'],
    ],
  },
  {
    slug: 'soins',
    label: 'Salle de soins',
    title: ['La salle', 'de soins.'],
    description:
      'Au fauteuil, montrez les photos et le modèle 3D. Reprenez le traitement à la dernière étape.',
    pin: [-2.141, 2.158, -2.494],
    frame: { focus: [-2.6, 1.153, -1.802], span: 5.247, altitude: 0.556, yaw: 0.306, light: 0, back: 1 },
    actions: [
      ['consultation', 'Présenter la consultation'],
      ['imagerie', 'Manipuler un modèle 3D'],
      ['schema', 'Annoter le schéma 3D'],
      ['couleurs', 'Revoir les couleurs'],
      ['chronologie', 'Relire la chronologie'],
    ],
  },
  {
    slug: 'laboratoire',
    label: 'Laboratoire',
    title: ['Le', 'laboratoire.'],
    description:
      'Un appareil est attendu demain. Suivez sa livraison, contrôlez les réserves et faites le point sur l’activité.',
    pin: [2.87, 2.021, -2.645],
    frame: { focus: [2.91, 1.356, -2.62], yaw: 0.257, altitude: 0.403, span: 5.94, light: 0, back: 1 },
    actions: [
      ['atelier', 'Suivre les commandes'],
      ['parcours', 'Suivre les aligneurs'],
      ['stock', 'Contrôler les stocks'],
      ['reprise', 'Reprendre des modèles'],
      ['bilan', 'Consulter le bilan'],
    ],
  },
] as const satisfies readonly Room[]

export type RoomName = (typeof rooms)[number]['slug']
export type Place = RoomName | 'plan'
export type Choice = { place: Place; evening: boolean }
export function lookup(place: Place) {
  return rooms.find((r) => r.slug === place)
}
export function frame({ place, evening }: Choice): View {
  const base = lookup(place)?.frame ?? overview
  return { ...base, focus: [...base.focus], light: evening ? 1 : 0 }
}
export function address({ place, evening }: Choice) {
  const params = new URLSearchParams()
  if (place !== 'plan') params.set('piece', place)
  if (evening) params.set('heure', 'soir')
  return '/cabinet-3d' + (params.size ? '?' + params : '')
}
export function arrival(query: string): Choice {
  const params = new URLSearchParams(query)
  return {
    place: rooms.find((r) => r.slug === params.get('piece'))?.slug ?? 'plan',
    evening: params.get('heure') === 'soir',
  }
}
export function poster({ place, evening }: Choice) {
  return '/pavillon/' + place + (evening ? '-soir' : '') + '.webp'
}
