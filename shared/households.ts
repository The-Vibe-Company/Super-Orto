import { z } from 'zod'
import { idSchema, versionSchema } from './models.ts'

export const householdRef = z.object({ id: idSchema, version: versionSchema }).strict()
export const householdSchema = z
  .object({
    label: z.string().trim().min(1).max(100),
    contact: z.string().trim().max(120).default(''),
    email: z.union([z.literal(''), z.email().max(254)]).default(''),
    phone: z
      .string()
      .trim()
      .max(35)
      .regex(/^[0-9+().\s-]*$/)
      .default(''),
    preference: z.enum(['any', 'am', 'pm', 'late']).default('any'),
    patientIds: z
      .array(idSchema)
      .min(1)
      .max(6)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Chaque dossier doit figurer une seule fois dans le foyer.',
      }),
  })
  .strict()

export type HouseholdInput = z.output<typeof householdSchema>
export type Household = HouseholdInput & z.output<typeof householdRef>
export const homeRef = ({ id, version }: Household) => ({ id, version })
