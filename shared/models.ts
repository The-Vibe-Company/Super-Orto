import { z } from 'zod'
import type { LastCall } from './calls.ts'
import { weekBounds, weekSchema, type Presence } from './hours.ts'
import { today } from './dates.ts'

export const roles = { owner: 'Responsable', practitioner: 'Praticien', assistant: 'Assistant' } as const
export type Role = keyof typeof roles
export const guestHours = 2
export type Account = {
  demoUntil?: string
  twoFactorEnabled?: boolean
  id: string
  name: string
  email: string
  emailVerified: boolean
}
export type AccountDevice = {
  id: string
  current: boolean
  label: string
  mobile: boolean
  createdAt: string
  expiresAt: string
}
export type Member = { id: string; name: string; email: string; role: Role }
export type ClinicRef = { id: string; name: string; role: Role }
export type Identity = { user: Account; clinics: ClinicRef[]; mailAvailable: boolean }
export type Clinic = ClinicRef & { members: Member[]; version: number; settings: Settings }
export const clinicSettingsSchema = z
  .object({
    chairs: z.number().int().min(1).max(6).default(2),
    workdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).default([1, 2, 3, 4, 5]),
    week: weekSchema.optional(),
    open: z.number().int().min(6).max(21).default(9),
    close: z.number().int().min(7).max(22).default(18),
    lunch: z.boolean().default(true),
    allowCheckIn: z.boolean().default(false),
    address: z.string().trim().max(250).default(''),
    phone: z.string().trim().max(35).default(''),
  })
  .transform((data) => (data.week ? { ...data, ...weekBounds(data.week), lunch: false } : data))
  .refine((data) => data.close > data.open, { message: 'Vérifiez les horaires du cabinet.' })
// Personal hours are hydrated from clinic membership. General settings edits never write them.
export type Settings = z.output<typeof clinicSettingsSchema> & { staff?: Presence[] }
export const stages = {
  consultation: 'Premier bilan',
  observation: 'Surveillance',
  active: 'En traitement',
  retention: 'Contention',
  completed: 'Terminé',
} as const
export const appliances = [
  'À définir',
  'Aligneurs',
  'Multi-attaches',
  'Appareil amovible',
  'Disjoncteur',
  'Contention',
  'Autre',
] as const
export const noteKinds = ['Séance', 'Bilan', 'Appel', 'Administratif', 'Autre'] as const
export const stagesKeys = Object.keys(stages) as (keyof typeof stages)[]
export const optionalDate = z.union([z.literal(''), z.iso.date()]).default('')
const short = (max = 100) => z.string().trim().max(max).default('')
const name = z.string().trim().min(1, 'Le prénom et le nom sont obligatoires.').max(80)
const email = z.union([z.literal(''), z.email('Vérifiez l’adresse e-mail.').max(254)]).default('')
const phone = z
  .string()
  .trim()
  .max(35)
  .regex(/^[0-9+().\s-]*$/, 'Vérifiez le numéro de téléphone.')
  .default('')
export const profileSchema = z
  .object({
    firstName: name,
    portrait: z.number().int().min(0).max(16).default(0),
    lastName: name,
    birthDate: optionalDate.refine((d) => !d || (d >= '1900-01-01' && d <= today()), {
      message: 'Vérifiez la date de naissance.',
    }),
    gender: z.enum(['', 'F', 'M', 'X']).default(''),
    email,
    phone,
    address: short(250),
    zip: short(15),
    city: short(),
    guardianName: short(150),
    guardianPhone: phone,
    guardianEmail: email,
    relationship: short(60),
    referrer: short(150),
    comment: short(3000),
    stage: z.enum(stagesKeys).default('consultation'),
    appliance: z.enum(appliances).default('À définir'),
    startDate: optionalDate,
    endDate: optionalDate,
    nextCheck: optionalDate,
    step: z.number().int().min(0).max(999).default(0),
    total: z.number().int().min(0).max(999).default(0),
    alert: short(300),
    goals: short(4000),
    plan: short(4000),
  })
  .strict()
  .refine((v) => v.step <= v.total, { message: 'L’étape actuelle dépasse le nombre total d’étapes.' })
  .refine((v) => !v.startDate || !v.endDate || v.startDate <= v.endDate, {
    message: 'La date de fin doit suivre la date de début.',
  })
export type Profile = z.output<typeof profileSchema>
export type Patient = Profile & {
  sourceRef?: string | null
  importId?: string | null
  referrerId?: string | null
  id: string
  number: number
  version: number
  isExample: boolean
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}
export type PatientSummary = Pick<
  Patient,
  | 'sourceRef'
  | 'importId'
  | 'referrerId'
  | 'id'
  | 'number'
  | 'portrait'
  | 'version'
  | 'firstName'
  | 'lastName'
  | 'birthDate'
  | 'email'
  | 'phone'
  | 'city'
  | 'guardianName'
  | 'guardianPhone'
  | 'stage'
  | 'appliance'
  | 'nextCheck'
  | 'isExample'
  | 'archivedAt'
  | 'createdAt'
  | 'updatedAt'
> & { lastCall?: LastCall | null }
export const noteSchema = z
  .object({
    title: short(150),
    body: z.string().trim().min(1).max(8000),
    category: z.enum(noteKinds),
    date: z.iso.date().refine((d) => d <= '2100-12-31' && d >= '1900-01-01'),
  })
  .strict()
export type Note = z.output<typeof noteSchema> & { id: string; author: string | null; createdAt: string }
export type Activity = {
  id: string
  actor: string | null
  action: string
  createdAt: string
  patientId: string | null
}
export type Dossier = { patient: Patient; notes: Note[]; activity: Activity[] }
export type EntityVersion = { id: string; version: number }
export const idSchema = z.uuid()
export const versionSchema = z.number().int().positive()
export function patientName(p: Pick<Profile, 'firstName' | 'lastName'>) {
  return p.firstName + ' ' + p.lastName
}
export function initials(text: string) {
  const words = text.trim().split(/\s+/)
  return (words[0].slice(0, 1) + (words.length > 1 ? words.at(-1)![0] : '')).toLocaleUpperCase('fr')
}
export function reference(number: number) {
  return 'P-' + String(number).padStart(4, '0')
}
export function plain(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/g, 'oe')
    .trim()
}
export function matchesPatient(p: PatientSummary, query: string) {
  const search = plain(query)
  if (!search) return true
  const corpus = plain(
    [
      p.firstName,
      p.lastName,
      p.email,
      p.phone,
      p.guardianName,
      p.guardianPhone,
      p.city,
      reference(p.number),
      p.sourceRef ?? '',
      p.birthDate,
      p.birthDate.split('-').reverse().join('/'),
    ].join(' '),
  )
  if (/^[+\d ().-]+$/.test(search) && search.replace(/\D/g, '').length >= 3) {
    const digits = search.replace(/\D/g, '')
    if ([p.phone, p.guardianPhone].some((t) => t.replace(/\D/g, '').includes(digits))) return true
  }
  return search.split(/\s+/).every((term) => corpus.includes(term))
}
export function samePatient(
  a: Pick<Profile, 'firstName' | 'lastName' | 'birthDate'>,
  b: Pick<Profile, 'firstName' | 'lastName' | 'birthDate'>,
) {
  return (
    plain(a.firstName) === plain(b.firstName) &&
    plain(a.lastName) === plain(b.lastName) &&
    (!a.birthDate || !b.birthDate || a.birthDate === b.birthDate)
  )
}
