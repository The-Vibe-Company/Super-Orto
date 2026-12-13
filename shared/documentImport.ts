import { z } from 'zod'
import { baseRow } from './historyImport.ts'
import { fileMetaSchema, uploadSize } from './media.ts'

export const batchFiles = 30
export const batchBytes = 16 * 1024 * 1024
export const indexBytes = 128 * 1024
export const fileTypes = [
  'image/jpeg',
  'image/webp',
  'image/png',
  'application/pdf',
  'model/stl',
] as const
export type FileType = (typeof fileTypes)[number]
export const extensions: Record<FileType, string> = {
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/png': 'png',
  'application/pdf': 'pdf',
  'model/stl': 'stl',
}
export function mimeFromName(name: string) {
  const suffix = name.split('.').at(-1)?.toLowerCase()
  if (suffix === 'jpeg') return 'image/jpeg'
  return fileTypes.find((type) => extensions[type] === suffix)
}
export const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/)
export const originalSchema = baseRow
  .extend({
    meta: fileMetaSchema,
    size: z.number().int().min(16).max(uploadSize),
    mime: z.enum(fileTypes),
    sha256: sha256Schema,
  })
  .strict()
  .refine((row) => row.mime !== 'model/stl' || row.meta.category === 'Modèle', {
    message: 'Classez les fichiers STL dans la catégorie Modèle.',
  })
export type ImportedOriginal = z.output<typeof originalSchema>
export type ExistingOriginal = { patientId: string; sha256: string }
export type OriginalIndex = { usage: number; maximum: number; files: ExistingOriginal[] }
export const originalKey = (file: ExistingOriginal) => file.patientId + '/' + file.sha256
export const originalsUpload = z
  .object({
    demoOnly: z.literal(true),
    rows: z.array(originalSchema).min(1).max(batchFiles),
  })
  .strict()
  .refine(({ rows }) => new Set(rows.map((r) => r.line)).size === rows.length, {
    message: 'Deux documents portent le même numéro de ligne.',
  })
  .refine(({ rows }) => new Set(rows.map(originalKey)).size === rows.length, {
    message: 'Le même original apparaît deux fois pour un dossier.',
  })
  .refine(({ rows }) => rows.reduce((n, r) => n + r.size, 0) <= batchBytes, {
    message: 'Un lot ne peut pas dépasser 16 Mo.',
  })

// The shared upload body includes only selected original files. The archive,
// file paths, previously imported contents and omitted rows stay local.
export function indexHeader(rows: ImportedOriginal[]) {
  const index = new TextEncoder().encode(JSON.stringify(originalsUpload.parse({ demoOnly: true, rows })))
  if (index.byteLength > indexBytes) throw new Error('Index trop volumineux. Réduisez le lot.')
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, index.byteLength)
  return [size, index]
}
export function readIndex(data: Uint8Array) {
  const invalid = () =>
    new Error('Le lot de documents est incomplet. Sélectionnez de nouveau les fichiers.')
  if (data.length < 4) throw invalid()
  const length = new DataView(data.buffer, data.byteOffset, 4).getUint32(0)
  if (!length || length > indexBytes || length + 4 > data.length) throw invalid()
  const { rows } = originalsUpload.parse(
    JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(4, length + 4))),
  )
  const start = 4 + length
  if (rows.reduce((total, row) => total + row.size, start) !== data.length) throw invalid()
  return { rows, start }
}
