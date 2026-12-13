import { spaces, type Choice, type Place } from '../../shared/azur.ts'
export { arrival, type RoomName, type Place, type Choice } from '../../shared/azur.ts'
import type { Topic } from '../../shared/guide.ts'
import { overview, type Point, type View } from './camera.ts'

type Room = {
  slug: string
  label: string
  title: readonly [string, string]
  description: string
  pin: Point
  frame: View
  actions: [Topic['slug'], string][]
}

export const rooms = [
  {
    ...spaces.reception,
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
    ...spaces.attente,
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
    ...spaces.soins,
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
    ...spaces.laboratoire,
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
export function poster({ place, evening }: Choice) {
  return '/pavillon/' + place + (evening ? '-soir' : '') + '.webp'
}
