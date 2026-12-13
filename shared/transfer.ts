import { z } from 'zod'
import { plain, profileSchema, samePatient, type Profile } from './models.ts'

export const importMaximum = 500
export const importSchema = z
  .object({ demoOnly: z.literal(true), profiles: z.array(profileSchema).min(1).max(importMaximum) })
  .strict()
export type PatientKey = Pick<Profile, 'firstName' | 'lastName' | 'birthDate'>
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
