import { z } from 'zod'
import { at, now, today } from './dates.ts'
import { idSchema, versionSchema } from './models.ts'
import type { Visit } from './planning.ts'

export const departureMinutes = 10
export const departureActions = {
  take: 'Départ pris en charge',
  release: 'Départ rendu à l’équipe',
  finish: 'Passage à l’accueil terminé',
  reopen: 'Départ rouvert',
} as const
export type DepartureAction = keyof typeof departureActions
export type Departure = {
  visitId: string
  visitVersion: number
  patientVersion: number
  patientId: string
  previous: string | null
  action: DepartureAction | null
  author: string | null
  authorId: string | null
  createdAt: string | null
  expiresAt: string | null
  nextDay: string | null
  nextMinute: number | null
  due: number | null
  reminderOn: string | null
  openTaskId: string | null
}
export const reviewSchema = z
  .object({
    patientVersion: versionSchema,
    next: z.object({ id: idSchema, version: versionSchema }).strict().nullable(),
    due: z.number().int().nonnegative(),
  })
  .strict()
export type DepartureReview = z.output<typeof reviewSchema>
const base = z.object({ visitVersion: versionSchema, previous: idSchema.nullable() })
export const departureChange = z.discriminatedUnion('action', [
  base.extend({ action: z.enum(['take', 'release', 'reopen']) }).strict(),
  base
    .extend({
      action: z.literal('finish'),
      review: reviewSchema,
      reminderOn: z.iso
        .date()
        .nullable()
        .refine(
          (day) => !day || (day >= today() && day <= at(today()).plus({ years: 1 }).toISODate()!),
          { message: 'Choisissez un rappel entre aujourd’hui et dans un an.' },
        ),
    })
    .strict(),
])
export function departureState(row: Departure, userId: string, clock = Date.now()) {
  if (row.action === 'finish') return 'finished'
  if (
    row.action === 'take' &&
    row.authorId &&
    row.expiresAt &&
    new Date(row.expiresAt).valueOf() > clock
  )
    return row.authorId === userId ? 'mine' : 'busy'
  return 'waiting'
}
export function canChangeDeparture(action: DepartureAction, state: ReturnType<typeof departureState>) {
  if (action === 'reopen') return state === 'finished'
  if (action === 'release') return state === 'mine'
  return state === 'mine' || state === 'waiting'
}
// The departure desk concerns the next bookable occurrence, even when
// working through yesterday's queue, and never an imported past record.
export function futureVisits(visits: Visit[], patientId: string, stamp = now()) {
  const day = stamp.toISODate()!
  const minute = stamp.hour * 60 + stamp.minute
  return visits
    .filter(
      (v) =>
        v.patientId === patientId &&
        (v.status === 'scheduled' || v.status === 'confirmed') &&
        (v.day > day || (v.day === day && v.minute > minute)),
    )
    .sort((a, b) => a.day.localeCompare(b.day) || a.minute - b.minute || a.id.localeCompare(b.id))
}
export function departureReview(
  patientVersion: number,
  next: Pick<Visit, 'id' | 'version'> | undefined,
  due: number,
): DepartureReview {
  return { patientVersion, next: next ? { id: next.id, version: next.version } : null, due }
}
export function sameReview(a: DepartureReview, b: DepartureReview) {
  return (
    a.patientVersion === b.patientVersion &&
    a.next?.id === b.next?.id &&
    a.next?.version === b.next?.version &&
    a.due === b.due
  )
}
export function followUpTitle(review: DepartureReview) {
  if (!review.next)
    return review.due
      ? 'Organiser le prochain rendez-vous et vérifier les échéances'
      : 'Organiser le prochain rendez-vous'
  return review.due ? 'Vérifier les échéances du dossier' : ''
}
