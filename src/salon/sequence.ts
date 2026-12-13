import { topics, type Topic } from '../../shared/guide.ts'
import { rooms, type RoomName } from '../maquette/places.ts'

export type Slide =
  | { kind: 'intro' | 'movie' | 'gallery' | 'crystal' | 'phone' | 'end'; name: string; id: string }
  | { kind: 'cabinet'; name: string; room: RoomName | 'plan'; id: string }
  | { kind: 'software'; name: string; room: RoomName; topic: Topic; id: string }

// One order for the index, the keyboard, the room pins and the running show.
// Only the public guide is used. A presentation never needs a signed-in workspace.
export const sequence: Slide[] = [
  { kind: 'intro', name: 'Ouverture', id: 'ouverture' },
  { kind: 'movie', name: 'Le film', id: 'film' },
  { kind: 'cabinet', room: 'plan', name: 'Le cabinet en 3D', id: 'cabinet' },
  ...rooms.flatMap<Slide>((r) => [
    { kind: 'cabinet', room: r.slug, name: r.label, id: 'piece-' + r.slug },
    ...r.actions.map(([slug]): Slide => {
      const topic = topics.find((t) => t.slug === slug)!
      return { kind: 'software', name: topic.label, room: r.slug, topic, id: slug }
    }),
  ]),
  { kind: 'phone', name: 'Le téléphone', id: 'telephone' },
  { kind: 'gallery', name: 'Galerie 3D', id: 'galerie' },
  { kind: 'crystal', name: 'Le cristal', id: 'cristal' },
  { kind: 'end', name: 'Essayer la démo', id: 'invitation' },
]
export const findSlide = (id: string) =>
  Math.max(
    0,
    sequence.findIndex((entry) => entry.id === id),
  )
export const roomSlide = (room: RoomName | 'plan') =>
  findSlide(room === 'plan' ? 'cabinet' : 'piece-' + room)
export const serial = (index: number) => String(index + 1).padStart(2, '0')
const durations = {
  intro: 8,
  movie: 32,
  software: 12,
  phone: 20,
  gallery: 22,
  crystal: 13,
  end: 14,
} as const
export const seconds = (s: Slide) =>
  s.kind === 'cabinet' ? (s.room === 'plan' ? 8 : 6) : durations[s.kind]
export const turn = (index: number, direction: number) =>
  (index + direction + sequence.length) % sequence.length
