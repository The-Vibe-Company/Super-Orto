import { z } from 'zod'
import { idSchema, versionSchema } from './models.ts'
import { today } from './dates.ts'
import { familyKey, stillFuture } from './family.ts'
import { decode } from './palette.ts'
import { currentMinute, type Visit } from './planning.ts'

// Decorative choices on an illustration. The string contains only the finish
// and 12 positions, in precisely the same order as the standalone studio.
const colours = z
  .string()
  .length(13)
  .refine((code) => !!decode(code), 'Choisissez une palette complète.')
const reference = { patientId: idSchema, visitVersion: versionSchema }
export const colourInviteSchema = z.discriminatedUnion('action', [
  z.object({ ...reference, action: z.literal('ask'), linkId: idSchema }).strict(),
  z.object({ ...reference, action: z.literal('keep'), style: colours }).strict(),
])
export const colourReplySchema = z
  .object({
    key: familyKey,
    id: idSchema,
    version: versionSchema,
    style: colours.nullable(),
  })
  .strict()
export const colourReviewSchema = z
  .object({
    action: z.enum(['review', 'close']),
    version: versionSchema,
  })
  .strict()

export type PublicColour = {
  id: string
  version: number
  style: string | null
  reviewed: boolean
}
export const colourEnd = {
  removed: 'Classée par le cabinet',
  changed: 'Rendez-vous modifié',
  cancelled: 'Rendez-vous annulé',
  missed: 'Rendez-vous manqué',
  done: 'Séance terminée',
  revoked: 'Lien désactivé',
  seated: 'Passage au fauteuil',
  expired: 'Lien expiré',
  archived: 'Dossier archivé',
}
export type ColourWish = {
  id: string
  version: number
  patientId: string
  visitId: string
  linkId: string | null
  day: string
  minute: number
  style: string | null
  createdAt: string
  chosenAt: string | null
  reviewedAt: string | null
  endedAt: string | null
  reason: keyof typeof colourEnd | null
  expiresAt: string | null
}

type Slot = Pick<Visit, 'day' | 'minute' | 'status'>
// A waiting family can still participate while past appointment times
// disappear from its usual agenda. Seating ends public access immediately.
export function acceptsColour(v: Slot, day = today(), minute = currentMinute()) {
  if (v.status === 'waiting') return v.day === day
  return (v.status === 'scheduled' || v.status === 'confirmed') && stillFuture(v, day, minute)
}
export function localColour(v: Slot, day = today()) {
  return (
    (v.day >= day && (v.status === 'scheduled' || v.status === 'confirmed')) ||
    (v.day === day && (v.status === 'waiting' || v.status === 'seated'))
  )
}
export const colourState = (item: ColourWish, day = today()) =>
  item.reason || item.day < day
    ? 'history'
    : item.reviewedAt
      ? 'seen'
      : item.style
        ? 'answer'
        : 'invited'
export const colourLabels = {
  history: 'Historique',
  seen: 'Consultée',
  answer: 'À découvrir',
  invited: 'En attente',
}
