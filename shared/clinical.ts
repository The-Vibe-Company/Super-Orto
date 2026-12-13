import { z } from 'zod'
import { idSchema, noteKinds, optionalDate, versionSchema } from './models.ts'
import { today } from './dates.ts'
export const marks = {
  watch: { label: 'À surveiller', color: '#bc6712', fill: '#ffdeae' },
  bracket: { label: 'Attache', color: '#1755c2', fill: '#c8ddff' },
  attachment: { label: 'Taquet', color: '#6e45b0', fill: '#e5d7fd' },
  ring: { label: 'Bague', color: '#167560', fill: '#b1ebd8' },
  missing: { label: 'Absente', color: '#697e93', fill: '#e4ebf3' },
  note: { label: 'Observation', color: '#ae325c', fill: '#ffd6e5' },
  clear: { label: 'Effacer le repère', color: '#5a6980', fill: '#fff' },
} as const
export type Marking = keyof typeof marks
export const markKeys = Object.keys(marks) as Marking[]
export const isTooth = (n: number) => Number.isInteger(n) && /^[1-4][1-8]$|^[5-8][1-5]$/.test(String(n))
export const chartSchema = z
  .object({
    version: z.number().int().min(0),
    teeth: z
      .array(z.number().int().refine(isTooth))
      .min(1)
      .max(52)
      .refine((a) => a.length === new Set(a).size),
    marking: z.enum(markKeys),
    detail: z.string().trim().max(800).default(''),
  })
  .strict()
export type ChartInput = z.output<typeof chartSchema>
export type ChartEntry = ChartInput & { id: string; author: string | null; createdAt: string }
export function toothNumbers(temporary: boolean) {
  const size = temporary ? 5 : 8
  const row = (q: number) =>
    Array.from({ length: size }, (_, i) => (q + (temporary ? 4 : 0)) * 10 + i + 1)
  return [...row(1).reverse(), ...row(2), ...row(4).reverse(), ...row(3)]
}
export function toothMap(entries: ChartEntry[], through = Infinity) {
  const result = new Map<number, ChartEntry>()
  // A multi-tooth edit is an immutable revision. A later erasure leaves the history readable.
  for (const entry of entries) {
    if (entry.version > through) continue
    for (const n of entry.teeth) {
      const previous = result.get(n)
      if (!previous || entry.version > previous.version) result.set(n, entry)
    }
  }
  for (const [key, e] of result) if (e.marking === 'clear') result.delete(key)
  return result
}
export function toothChanges(
  past: Map<number, ChartEntry>,
  current: Map<number, ChartEntry>,
  temporary: boolean,
) {
  return toothNumbers(temporary).filter((n) => {
    const a = past.get(n),
      b = current.get(n)
    return a?.marking !== b?.marking || a?.detail !== b?.detail
  })
}
export const templateSchema = z
  .object({
    name: z.string().trim().min(1).max(85),
    category: z.enum(noteKinds),
    title: z.string().trim().max(150).default(''),
    body: z.string().trim().min(1).max(8000),
  })
  .strict()
export type NoteTemplate = z.output<typeof templateSchema> & { id: string }
export const sessionSchema = z
  .object({
    version: versionSchema,
    visit: z.object({ id: idSchema, version: versionSchema }).nullable().default(null),
    date: z.iso.date().refine((d) => d >= '1900-01-01' && d <= today()),
    step: z.number().int().min(0).max(999),
    nextCheck: optionalDate,
    performed: z.string().trim().min(1).max(3000),
    observations: z.string().trim().max(2000).default(''),
    next: z.string().trim().max(1500).default(''),
    task: z
      .object({ title: z.string().trim().min(1).max(180), dueOn: z.iso.date() })
      .nullable()
      .default(null),
  })
  .strict()
export type SessionInput = z.output<typeof sessionSchema>
