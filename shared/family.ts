import { householdRef } from './households.ts'
import type { FamilyForm } from './forms.ts'
import type { PublicColour } from './colours.ts'
import type { PublicOffer } from './offers.ts'
import { z } from 'zod'
import { idSchema, optionalDate, versionSchema } from './models.ts'
import { at, today } from './dates.ts'
import { currentMinute } from './planning.ts'
export const lifetimes = [1, 7, 30] as const
export const linkSchema = z
  .object({
    household: householdRef.optional(),
    days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
    patients: z
      .array(z.object({ id: idSchema, alias: z.string().trim().min(1).max(38) }).strict())
      .min(1)
      .max(6),
  })
  .strict()
  .refine((v) => new Set(v.patients.map((p) => p.id)).size === v.patients.length, {
    message: 'Un patient ne peut figurer qu’une fois sur le lien.',
  })
  .refine(
    (v) => new Set(v.patients.map((p) => p.alias.toLocaleLowerCase('fr'))).size === v.patients.length,
    { message: 'Donnez un nom différent à chaque participant.' },
  )
export type ShareInput = z.output<typeof linkSchema>
export const familyKey = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
export const familyViewSchema = z.object({ key: familyKey }).strict()
export const familyConfirmSchema = z
  .object({ key: familyKey, id: idSchema, version: versionSchema })
  .strict()
export const familyActions = {
  move: 'Déplacement',
  cancel: 'Annulation',
  call: 'Rappel téléphonique',
} as const
export const preferenceLabels = {
  any: 'Indifférent',
  am: 'Le matin',
  pm: 'L’après-midi',
  late: 'Après 16 h',
} as const
export type Preference = keyof typeof preferenceLabels
export const requestStates = {
  pending: 'En attente',
  handled: 'Traitée',
  declined: 'Non retenue',
  withdrawn: 'Retirée',
  superseded: 'Sans suite',
} as const
export type FamilyKind = keyof typeof familyActions
export type FamilyState = keyof typeof requestStates
export const familyRequestSchema = z
  .object({
    key: familyKey,
    ref: idSchema,
    kind: z.enum(['move', 'cancel', 'call']),
    visitId: idSchema.nullable(),
    version: versionSchema.nullable(),
    preference: z.enum(['any', 'am', 'pm', 'late']).default('any'),
    preferredDay: optionalDate.refine(
      (d) => !d || (d >= today() && d <= at(today()).plus({ months: 6 }).toISODate()!),
      { message: 'Choisissez une date dans les six prochains mois.' },
    ),
  })
  .strict()
  .refine((r) => (r.kind === 'call' ? !r.visitId && !r.version : !!r.visitId && !!r.version))
export type FamilyAppointment = {
  id: string
  day: string
  minute: number
  length: number
  version: number
  status: 'scheduled' | 'confirmed' | 'waiting'
  requested?: true
  palette?: PublicColour
  canArrive?: true
  ticket?: number
  calledTo?: number
}
export const stillFuture = (
  v: Pick<FamilyAppointment, 'day' | 'minute'>,
  day = today(),
  minute = currentMinute(),
) => v.day > day || (v.day === day && v.minute > minute)
export type RequestInfo = {
  id: string
  visitId: string | null
  day: string | null
  minute: number | null
  kind: FamilyKind
  preference: Preference
  preferredDay: string
  state: FamilyState
  createdAt: string
  answeredAt: string | null
}
export type FamilyRequest = RequestInfo & {
  linkId: string
  patientId: string
  answeredBy: string | null
}
export type FamilyLink = {
  householdId?: string | null
  id: string
  createdBy: string | null
  createdAt: string
  expiresAt: string
  patients: ShareInput['patients']
}
export type FamilyDesk = { requests: FamilyRequest[]; links: FamilyLink[] }
export type CreatedLink = FamilyLink & { key: string }
export type FamilyView = {
  forms: FamilyForm[]
  offers: PublicOffer[]
  clinic: { name: string; phone: string; address: string }
  expiresAt: string
  patients: { ref: string; alias: string; visits: FamilyAppointment[]; requests: RequestInfo[] }[]
}
