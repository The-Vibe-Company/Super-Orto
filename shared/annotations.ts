import { z } from 'zod'
import { versionSchema } from './models.ts'
export const pigments = {
  Bleu: '#145fff',
  Corail: '#df2252',
  Soleil: '#ffbe18',
  Menthe: '#00aa89',
  Blanc: '#ffffff',
} as const
export const markLimit = 80
export const pathLimit = 500
export const pointLimit = 8000
export const canvasScale = 10000
const axis = z.number().int().min(0).max(canvasScale)
const position = z.tuple([axis, axis])
const markSchema = z
  .object({
    kind: z.enum(['ink', 'arrow', 'ring', 'pin']),
    color: z.enum(['Bleu', 'Corail', 'Soleil', 'Menthe', 'Blanc']),
    width: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    points: z.array(position).min(1).max(pathLimit),
    caption: z.string().trim().max(120),
  })
  .strict()
  .refine(
    (m) =>
      m.kind === 'pin'
        ? m.points.length === 1
        : !m.caption && (m.kind === 'ink' ? m.points.length >= 2 : m.points.length === 2),
    'Tracé incorrect.',
  )
export const drawingSchema = z
  .object({
    title: z.string().trim().min(1, 'Donnez un titre à la version.').max(90),
    notes: z.string().trim().max(1500),
    marks: z
      .array(markSchema)
      .max(markLimit)
      .refine(
        (a) => a.reduce((n, m) => n + m.points.length, 0) <= pointLimit,
        'Cette version contient trop de tracés.',
      ),
  })
  .strict()
export const saveDrawing = z.object({ version: versionSchema, drawing: drawingSchema }).strict()
export type Mark = z.output<typeof markSchema>
export type Point = z.output<typeof position>
export type Drawing = z.output<typeof drawingSchema>
export type PhotoVersion = { revision: number; title: string; author: string | null; createdAt: string }
export type PhotoHistory = { versions: PhotoVersion[]; current: (Drawing & PhotoVersion) | null }
