import { periodsOn } from './hours.ts'
import { finishes } from './crystal.ts'
import { z } from 'zod'
import { at, today } from './dates.ts'
import { currentMinute, timeText } from './planning.ts'
import { idSchema, optionalDate, versionSchema, type Settings } from './models.ts'

export const windows = {
  day: 'Toute la journée',
  am: 'Matin',
  pm: 'Après-midi',
  late: 'Après 16 h',
} as const
const short = (max: number) => z.string().trim().max(max).default('')
export const portalSchema = z
  .object({
    label: z.string().trim().min(1, 'Donnez un nom public au cabinet.').max(80),
    place: short(200),
    introduction: short(420),
    cover: z.enum(['accueil', ...finishes]).optional(),
    chair: z.number().int().min(1).max(6),
    practitionerId: z.string().min(1).max(128),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1, 'Sélectionnez un jour d’ouverture.').max(7),
    length: z.union([z.literal(20), z.literal(30), z.literal(45), z.literal(60)]),
    window: z.enum(['day', 'am', 'pm', 'late']),
    delay: z.number().int().min(1).max(14),
    horizon: z.number().int().min(7).max(42),
  })
  .strict()
  .refine((c) => c.delay < c.horizon, 'Le délai doit être inférieur à la période proposée.')
export const publicationSchema = z
  .object({
    settings: portalSchema,
    version: z.number().int().min(0),
    published: z.boolean(),
    renew: z.boolean().default(false),
  })
  .strict()
export type PortalSettings = z.output<typeof portalSchema>
export type BookingPage = {
  slug: string
  published: boolean
  settings: PortalSettings
  version: number
  expiresAt: string | null
}
const name = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[\p{L}\p{M} ’'-]+$/u, 'Utilisez un nom fictif.')
export const applicantSchema = z
  .object({
    firstName: name,
    lastName: name,
    birthDate: optionalDate.refine(
      (d) => !d || (d >= '1900-01-01' && d <= today()),
      'Vérifiez la date de naissance.',
    ),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(85)
      .regex(/^[a-z0-9][a-z0-9._+-]*@example\.com$/, 'Utilisez une adresse fictive en @example.com.'),
  })
  .strict()
export type Applicant = z.output<typeof applicantSchema>
export const bookingSchema = z
  .object({
    version: versionSchema,
    day: z.iso.date(),
    minute: z.number().int().min(360).max(1310),
    applicant: applicantSchema,
    fictional: z.literal(true),
  })
  .strict()
export const decisionSchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('approve'),
      version: versionSchema,
      patientId: idSchema.nullable(),
      chair: z.number().int().min(1).max(6),
      practitionerId: z.string().min(1).max(128),
    })
    .strict(),
  z.object({ action: z.literal('decline'), version: versionSchema }).strict(),
])
export const bookingStates = {
  pending: 'À confirmer',
  expired: 'Date passée',
  approved: 'Confirmée',
  declined: 'Non retenue',
  withdrawn: 'Retirée',
  cancelled: 'Rendez-vous annulé',
} as const
export type BookingState = keyof typeof bookingStates
export type SlotDisplay = { day: string; minute: number; length: number }
export type BookingRequest = SlotDisplay & {
  id: string
  applicant: Applicant
  practitionerId: string
  chair: number
  state: BookingState
  submittedAt: string
  visitId: string | null
  patientId: string | null
  version: number
}
export type BookingDesk = { page: BookingPage | null; requests: BookingRequest[] }
export type PublicDesk = Pick<
  PortalSettings,
  'label' | 'place' | 'introduction' | 'length' | 'cover'
> & {
  slots: SlotDisplay[]
  version: number
}
export type BookingReceipt = SlotDisplay & {
  label: string
  place: string
  state: BookingState
  id: string
}
export const slotText = (s: SlotDisplay) =>
  at(s.day).toFormat('cccc d LLLL yyyy') + ' à ' + timeText(s.minute)
export function offeredSlots(
  c: PortalSettings,
  s: Settings,
  busy: SlotDisplay[],
  first = today(),
): SlotDisplay[] {
  if (c.chair > s.chairs) return []
  const result: SlotDisplay[] = []
  const start = at(first)
  const min = Math.max(s.open * 60, c.window === 'pm' ? 720 : c.window === 'late' ? 960 : 0)
  const max = Math.min(s.close * 60, c.window === 'am' ? 720 : 1320)
  for (let d = c.delay; d <= c.horizon; d++) {
    const date = start.plus({ days: d })
    if (!c.weekdays.includes(date.weekday) || !s.workdays.includes(date.weekday)) continue
    const day = date.toISODate()!
    const reserved = busy.filter((b) => b.day === day)
    for (const period of periodsOn(s, day, c.practitionerId)) {
      const startMinute = Math.max(min, period.start)
      for (let minute = startMinute; minute + c.length <= Math.min(max, period.end); minute += 15) {
        const end = minute + c.length
        if (reserved.some((v) => v.minute < end && minute < v.minute + v.length)) continue
        result.push({ day, minute, length: c.length })
        minute += c.length - 15
      }
    }
  }
  return result
}
export function effectiveState(
  b: Pick<BookingRequest, 'day' | 'minute' | 'state'>,
  day = today(),
  minute = currentMinute(),
): BookingState {
  return b.state === 'pending' && (b.day < day || (b.day === day && b.minute <= minute))
    ? 'expired'
    : b.state
}
