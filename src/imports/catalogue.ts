import { z } from 'zod'
import {
  extensions,
  fileTypes,
  mimeFromName,
  sha256Schema,
  type FileType,
} from '../../shared/documentImport.ts'
import { matchSchema, type Match } from '../../shared/historyImport.ts'
import { categories, fileMetaSchema } from '../../shared/media.ts'
import { reference } from '../../shared/models.ts'
import { sourceRefSchema, importMaximum } from '../../shared/transfer.ts'
import { cellText, normalize, normalizeDate, readGrid } from '../lib/csv.ts'
import { headerAliases, keyLabels, matchKey } from '../lib/historyCsv.ts'

export type OriginalInput = {
  line: number
  source: string
  key: Match | null
  label: string
  meta: { title: string; date: string; category: string }
  expected?: { bytes: number; sha256: string }
}
export type OriginalCandidate = OriginalInput & {
  file?: File
  mime?: FileType
  sha256: string
  issue: string
}
export type FileSource = {
  kind: 'archive' | 'csv' | 'folder'
  unlisted: number
  rows: OriginalCandidate[]
}
export type Inbound = { file: File; path: string }
export type SourceRequest = { entries: Inbound[]; clinicId: string }
export type Reading = { done: number; total: number }
export type ReadResult = { progress: Reading } | { failure: string } | { data: FileSource }
export const nameFor = (key: Match) =>
  [
    key.sourceRef,
    key.number ? reference(key.number) : '',
    [key.firstName, key.lastName].filter(Boolean).join(' '),
    key.birthDate,
  ]
    .filter(Boolean)
    .join(' · ')
const labels = { ...keyLabels, path: 'Fichier', category: 'Catégorie', title: 'Titre' }
const aliases = {
  ...headerAliases,
  path: [
    'chemin',
    'nom du fichier',
    'fichier source',
    'file',
    'filename',
    'document',
    'chemin du fichier',
  ],
  day: [...headerAliases.day, 'date du document', 'date du fichier', 'date de la photo'],
  category: ['type', 'type de document', 'nature'],
  title: ['libellé', 'intitulé', 'sujet', 'objet', 'titre du document'],
}
export const pathName = (path: string) => {
  const value = path
    .trim()
    .normalize('NFC')
    .replaceAll('\\', '/')
    .replace(/^(?:\.\/)+/, '')
  if (
    !value ||
    value.length > 580 ||
    value.split('/').some((s) => !s || s === '..' || s === '.') ||
    /^[A-Za-z]:|[\x00-\x1f\x7f]/.test(value)
  )
    return ''
  return value
}
function defaultCategory(mime?: FileType) {
  return mime === 'model/stl' ? 'Modèle' : mime?.startsWith('image/') ? 'Photo' : 'Autre'
}
const fileTitle = (path: string) =>
  path
    .split('/')
    .at(-1)!
    .replace(/\.[^.]*$/, '')
    .replace(/_+/g, ' ')
    .trim()
export function documentCsv(text: string, prefix = ''): OriginalInput[] {
  const { mapping, rows } = readGrid(text, labels, aliases)
  if (!mapping.includes('path'))
    throw Error('Ajoutez une colonne « Fichier » qui désigne chaque original.')
  return rows.map((r, i) => {
    const raw = Object.fromEntries(
      Object.keys(labels).map((k) => [k, cellText(r[mapping.indexOf(k as keyof typeof labels)] ?? '')]),
    ) as Record<keyof typeof labels, string>
    const key = matchKey(raw)
    const relative = pathName(raw.path)
    const source = relative ? pathName(prefix + relative) : ''
    const category = raw.category
      ? (categories.find((c) => normalize(c) === normalize(raw.category)) ?? raw.category)
      : defaultCategory(mimeFromName(source))
    return {
      line: i + 2,
      source,
      key,
      label: key
        ? nameFor(key)
        : [raw.sourceRef, raw.number, raw.firstName, raw.lastName, raw.birthDate]
            .filter(Boolean)
            .join(' · '),
      meta: { title: raw.title || fileTitle(source), category, date: normalizeDate(raw.day) },
    }
  })
}

// A directory label can only serve as the old system's exact reference.
// A P-xxxx label is never interpreted as an internal patient number here.
export function folderRow(source: string, line: number): OriginalInput {
  const folder = source.split('/').at(-2) || ''
  const sourceRef = sourceRefSchema.safeParse(folder).data ?? ''
  const title = fileTitle(source)
  const stamp = /^(\d{4}-\d{2}-\d{2})(?:\s*[-– ]\s*|$)/.exec(title)
  return {
    line,
    source,
    label: folder,
    key: { sourceRef, number: null, firstName: '', lastName: '', birthDate: '' },
    meta: {
      title: stamp ? title.slice(stamp[0].length).trim() || title : title,
      date: stamp?.[1] ?? '',
      category: defaultCategory(mimeFromName(source)),
    },
  }
}

const manifest = z.object({
  application: z.literal('Super Orto'),
  format: z.literal(1),
  clinicId: z.uuid(),
  includeFiles: z.boolean(),
  files: z
    .array(z.object({ name: z.string(), bytes: z.number().int().nonnegative(), sha256: sha256Schema }))
    .max(5000),
})
const profile = z.object({
  id: z.uuid(),
  number: z.number().int().positive(),
  source_ref: z.string().nullish(),
  profile: z.object({ firstName: z.string(), lastName: z.string(), birthDate: z.string().nullish() }),
})
const record = z.object({
  id: z.uuid(),
  patient_id: z.uuid(),
  title: z.string(),
  category: z.string(),
  file_date: z.string(),
  mime: z.enum(fileTypes),
  size: z.number().int().positive(),
})
export async function checksum(file: Blob) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
export async function archiveRows(
  files: Map<string, File>,
  prefix: string,
  clinicId: string,
): Promise<OriginalInput[]> {
  const invalid = () =>
    new Error('Archive Super Orto incomplète ou illisible. Recréez la copie avec les originaux.')
  const index = files.get(prefix + 'manifeste.json')
  if (!index) throw invalid()
  const parsed = manifest.safeParse(JSON.parse(await index.text()))
  if (!parsed.success) throw invalid()
  const data = parsed.data
  if (!data.includeFiles)
    throw Error('Cette copie ne contient pas les originaux. Refaites l’export avec les pièces jointes.')
  const sums = new Map(data.files.map((r) => [r.name, r]))
  if (sums.size !== data.files.length) throw invalid()
  async function table(name: string) {
    const f = files.get(prefix + name),
      entry = sums.get(name)
    if (!entry || !f || entry.bytes !== f.size || entry.sha256 !== (await checksum(f))) throw invalid()
    return JSON.parse(await f.text()) as unknown
  }
  const list = record.array().safeParse(await table('donnees/patient_files.json'))
  if (!list.success) throw invalid()
  if (list.data.length > importMaximum)
    throw Error('Sélectionnez une copie de 500 documents maximum ou exportez un seul dossier.')
  if (!list.data.length) throw Error('Cette archive ne contient aucun document patient.')
  const people = profile.array().safeParse(await table('donnees/patients.json'))
  if (!people.success) throw invalid()
  const patients = new Map(people.data.map((p) => [p.id, p]))
  if (patients.size !== people.data.length) throw invalid()
  return list.data.map((r, i) => {
    const p = patients.get(r.patient_id)
    if (!p) throw invalid()
    const key = matchSchema.safeParse({
      firstName: p.profile.firstName,
      lastName: p.profile.lastName,
      birthDate: p.profile.birthDate || '',
      sourceRef: p.source_ref ?? '',
      number: data.clinicId === clinicId ? p.number : null,
    })
    const name = 'pieces/patients/' + r.patient_id + '/' + r.id + '.' + extensions[r.mime]
    const sum = sums.get(name)
    const meta = fileMetaSchema.safeParse({ title: r.title, category: r.category, date: r.file_date })
    if (!key.success || !meta.success || !sum || sum.bytes !== r.size) throw invalid()
    return {
      line: i + 2,
      source: prefix + name,
      label: nameFor(key.data),
      key: key.data,
      meta: meta.data,
      expected: { bytes: r.size, sha256: sum.sha256 },
    }
  })
}
