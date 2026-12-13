import { z } from 'zod'
import { versionSchema } from './models.ts'
export const briefDay = z.iso.date().refine((day) => day >= '1900-01-01' && day <= '2100-12-31')
export const briefChange = z
  .object({
    visitVersion: versionSchema,
    version: z.number().int().min(0),
    reviewed: z.boolean(),
  })
  .strict()
export type Briefing = {
  id: string
  visitVersion: number
  version: number
  reviewedAt: string | null
  reviewer: string | null
  family: number
  pending: number
  submitted: number
  missing: number
  received: number
  due: number
  reviews: number
}
