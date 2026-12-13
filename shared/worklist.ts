import { z } from 'zod'
import { at } from './dates.ts'
import { idSchema, versionSchema } from './models.ts'
import { taskSchema, type Task } from './planning.ts'
export const rhythms = {
  week: 'Chaque semaine',
  fortnight: 'Toutes les deux semaines',
  month: 'Chaque mois',
  quarter: 'Chaque trimestre',
  year: 'Chaque année',
} as const
export type Cadence = keyof typeof rhythms
export const cycleSchema = z
  .object({
    task: taskSchema.refine(
      (t) => t.category !== 'Liste d’attente',
      'Une demande de créneau ne peut pas être répétée.',
    ),
    cadence: z.enum(Object.keys(rhythms) as Cadence[]),
    count: z.number().int().min(2).max(52),
  })
  .strict()

// Every occurrence is based on the original day so 31 Jan → 28 Feb → 31 Mar.
export function occurrences(first: string, cadence: Cadence, count: number) {
  const base = at(first)
  return Array.from(
    { length: count },
    (_, i) =>
      base
        .plus(
          cadence === 'week' || cadence === 'fortnight'
            ? { weeks: i * (cadence === 'week' ? 1 : 2) }
            : { months: i * (cadence === 'month' ? 1 : cadence === 'quarter' ? 3 : 12) },
        )
        .toISODate() ?? '',
  )
}
export const phases = { todo: 'À faire', active: 'En cours', done: 'Terminées' }
export type Phase = keyof typeof phases
export function phase(t: Task): Phase {
  return t.doneAt ? 'done' : t.startedAt ? 'active' : 'todo'
}
export const moveSchema = z
  .object({
    version: versionSchema,
    phase: z.enum(['todo', 'active', 'done']),
    take: z.boolean().default(false),
    dueOn: taskSchema.shape.dueOn.optional(),
  })
  .strict()
export const endSeriesSchema = z
  .object({
    seriesId: idSchema,
    position: z.number().int().min(1).max(52),
    remaining: z
      .array(z.object({ id: idSchema, version: versionSchema }).strict())
      .min(1)
      .max(52),
  })
  .strict()
