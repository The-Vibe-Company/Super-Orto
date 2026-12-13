import { z } from 'zod'
import { plain, profileSchema, samePatient, type Profile } from './models.ts'

export const importMaximum = 500
export const sourceRefSchema = z
  .string()
  .trim()
  .max(64)
  .regex(/^(?:[a-zA-Z0-9][a-zA-Z0-9 ._/-]*)?$/)
  .transform((v) => v.toUpperCase())
export const importKinds = {
  profiles: 'Dossiers',
  notes: 'Notes',
  visits: 'Rendez-vous',
  files: 'Documents',
} as const
export type ImportKind = keyof typeof importKinds
export type ImportRun = {
  id: string
  createdAt: string
  author: string | null
  kind: ImportKind
  total: number
  remaining: number
}
export const importSchema = z
  .object({
    demoOnly: z.literal(true),
    profiles: z.array(profileSchema).min(1).max(importMaximum),
    references: z.array(sourceRefSchema).max(importMaximum).optional(),
  })
  .strict()
  .refine(({ profiles, references }) => !references || references.length === profiles.length, {
    message: 'Chaque référence doit correspondre à un dossier.',
  })
  .refine(
    ({ references }) => {
      const values = references?.filter(Boolean) ?? []
      return new Set(values).size === values.length
    },
    { message: 'Deux dossiers utilisent la même référence d’origine.' },
  )
export type PatientKey = Pick<Profile, 'firstName' | 'lastName' | 'birthDate'> & {
  sourceRef?: string | null
}
export function patientIndex(rows: PatientKey[]) {
  const seen = new Map<string, PatientKey[]>()
  function check(item: PatientKey) {
    const key = plain(item.firstName) + '\t' + plain(item.lastName)
    const group = seen.get(key) || []
    if (group.some((v) => samePatient(v, item))) return false
    group.push(item)
    seen.set(key, group)
    return true
  }
  for (const item of rows) check(item)
  return check
}

export const archiveInput = z
  .object({
    patientId: z.uuid().nullable(),
    includeFiles: z.boolean(),
    confirmed: z.literal(true),
  })
  .strict()
export type ExportSummary = {
  patients: number
  archived: number
  documents: number
  expenses: number
  bytes: number
  appointments: number
}
