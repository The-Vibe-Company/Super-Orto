// Shared vocabulary for the public URLs, room captions and link previews.
// A visitor's query string must never become part of a title or a file name.
export const spaces = {
  reception: {
    slug: 'reception',
    label: 'Réception',
    title: ['La', 'réception.'],
    description:
      'Un parent appelle. Retrouvez un créneau, préparez un devis ou vérifiez la suite de la journée.',
  },
  attente: {
    slug: 'attente',
    label: 'Salle d’attente',
    title: ['La salle', 'd’attente.'],
    description:
      'La famille est arrivée. Prévenez le fauteuil et coordonnez la suite avec votre équipe.',
  },
  soins: {
    slug: 'soins',
    label: 'Salle de soins',
    title: ['La salle', 'de soins.'],
    description:
      'Au fauteuil, montrez les photos et le modèle 3D. Reprenez le traitement à la dernière étape.',
  },
  laboratoire: {
    slug: 'laboratoire',
    label: 'Laboratoire',
    title: ['Le', 'laboratoire.'],
    description:
      'Un appareil est attendu demain. Suivez sa livraison, contrôlez les réserves et faites le point sur l’activité.',
  },
} as const

export type RoomName = keyof typeof spaces
export type Place = RoomName | 'plan'
export type Choice = { place: Place; evening: boolean }

export function arrival(query: string): Choice {
  const params = new URLSearchParams(query)
  const key = params.get('piece')
  const place = key && Object.hasOwn(spaces, key) ? (key as RoomName) : 'plan'
  return { place, evening: params.get('heure') === 'soir' }
}

export function preview({ place, evening }: Choice, miniature = false) {
  const room = place === 'plan' || miniature ? undefined : spaces[place]
  const label = miniature ? 'Le cabinet en miniature' : (room?.label ?? 'Le cabinet en 3D')
  const view = miniature ? 'miniature' : place
  const time = evening ? 'au coucher du soleil' : 'à la lumière du jour'
  const subject = miniature
    ? 'Maquette de 36 cm du Cabinet Azur'
    : room
      ? room.label + ' du Cabinet Azur en 3D'
      : 'Vue d’ensemble du Cabinet Azur en 3D'
  return {
    title: 'Super Orto · ' + label + (evening ? ' · Soir' : ''),
    description: miniature
      ? 'Posez le Cabinet Azur sur votre bureau en réalité augmentée. Parcourez les quatre pièces ' +
        time +
        '.'
      : (room?.description ??
        'Explorez quatre pièces du Cabinet Azur ' +
          time +
          '. Choisissez un outil pour l’essayer dans la démo.'),
    image: '/pavillon/' + view + (evening ? '-soir' : '-jour') + '.jpg',
    alt: subject + ' ' + time + '.',
  }
}
