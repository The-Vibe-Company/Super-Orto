import { z } from 'zod'
import { versionSchema } from './models.ts'
export const uploadSize = 8 * 1024 * 1024
export const cabinetLimit = (demoUntil?: string) => (demoUntil ? 16 : 100) * 1024 * 1024
export const categories = [
  'Photo',
  'Radiographie',
  'Modèle',
  'Courrier',
  'Compte rendu',
  'Administratif',
  'Autre',
] as const
export const fileMetaSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1)
      .max(130)
      .regex(/^[^\x00-\x1f\x7f]+$/u),
    date: z.iso.date().refine((day) => day >= '1900-01-01' && day <= '2100-12-31'),
    category: z.enum(categories),
  })
  .strict()
export const renameSchema = z.object({ version: versionSchema, meta: fileMetaSchema }).strict()
export type FileMeta = z.output<typeof fileMetaSchema>
export type FileInfo = FileMeta & {
  revision?: number
  id: string
  mime: string
  size: number
  version: number
  author: string | null
  createdAt: string
}
export type FileLibrary = { files: FileInfo[]; usage: number }
export function sizeLabel(bytes: number) {
  return bytes < 1024 * 1024
    ? Math.ceil(bytes / 1024) + ' Ko'
    : (bytes / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' Mo'
}
