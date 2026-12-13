import {
  batchFiles,
  batchBytes,
  indexHeader,
  originalKey,
  originalSchema,
  type ImportedOriginal,
  type OriginalIndex,
} from '../../shared/documentImport.ts'
import { matcher, type Identifiers, type Match } from '../../shared/historyImport.ts'
import { categories, fileMetaSchema } from '../../shared/media.ts'
import { type OriginalCandidate } from './catalogue.ts'

export type OriginalReview = {
  input: OriginalCandidate
  patient?: Identifiers
  row?: ImportedOriginal
  problem: string
  state: 'ready' | 'duplicate' | 'review' | 'missing' | 'imported'
}

export function asKey(p: Identifiers): Match {
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    birthDate: p.birthDate || '',
    number: p.number,
    sourceRef: p.sourceRef || '',
  }
}
function verify(
  input: OriginalCandidate,
  find: ReturnType<typeof matcher>,
  known: Set<string>,
  uploaded: Set<number>,
): OriginalReview {
  const { line, key } = input
  const resolution = key ? find(key) : { error: 'Identifiant invalide', patient: undefined }
  const { patient } = resolution
  const base = { input, patient }
  if (uploaded.has(line)) return { ...base, state: 'imported', problem: 'Classé dans cet import' }
  if (input.issue || !input.file || !input.mime)
    return { ...base, state: 'missing', problem: input.issue || 'Fichier à vérifier' }
  if (!key || !patient) return { ...base, state: 'review', problem: resolution.error }
  const { meta } = input
  if (!meta.title.trim() || meta.title.length > 130)
    return { ...base, state: 'review', problem: 'Titre attendu, 130 caractères maximum' }
  if (!fileMetaSchema.shape.date.safeParse(meta.date).success)
    return { ...base, state: 'review', problem: 'Date du document à renseigner' }
  if (patient.birthDate && meta.date < patient.birthDate)
    return { ...base, state: 'review', problem: 'Le document précède la naissance' }
  if (!categories.some((c) => c === meta.category))
    return { ...base, state: 'review', problem: 'Catégorie à vérifier' }
  if (input.mime === 'model/stl' && meta.category !== 'Modèle')
    return { ...base, state: 'review', problem: 'Un STL doit être classé comme modèle' }
  const parsed = originalSchema.safeParse({
    line,
    key,
    patientId: patient.id,
    version: patient.version,
    meta,
    sha256: input.sha256,
    mime: input.mime,
    size: input.file.size,
  })
  if (!parsed.success)
    return { ...base, state: 'review', problem: 'Vérifiez les renseignements du document' }
  const row = parsed.data
  if (known.has(originalKey(row)))
    return { ...base, state: 'duplicate', problem: 'Déjà dans ce dossier' }
  return { ...base, row, state: 'ready', problem: '' }
}

export function reviewOriginals(
  inputs: OriginalCandidate[],
  people: Identifiers[],
  index: OriginalIndex,
  uploaded = new Set<number>(),
) {
  const find = matcher(people)
  const known = new Set(index.files.map(originalKey))
  const seen = new Map<string, number>()
  return inputs.map((input) => {
    const result = verify(input, find, known, uploaded)
    if (!result.row) return result
    const key = originalKey(result.row)
    const prior = seen.get(key)
    if (prior)
      return {
        ...result,
        row: undefined,
        state: 'duplicate' as const,
        problem: 'Même contenu que la ligne ' + prior,
      }
    seen.set(key, input.line)
    return result
  })
}
export function firstBatch(rows: OriginalReview[], remaining: number) {
  const group = new Set<number>()
  let free = Math.min(batchBytes, remaining)
  for (const { row } of rows) {
    if (!row || row.size > free) continue
    group.add(row.line)
    free -= row.size
    if (group.size === batchFiles) break
  }
  return group
}
export function batchReview(rows: OriginalReview[], chosen: Set<number>, remaining: number) {
  const files = rows.flatMap(({ row, input }) =>
    row && input.file && chosen.has(row.line) ? [{ row, file: input.file }] : [],
  )
  const bytes = files.reduce((total, x) => total + x.row.size, 0)
  const issue =
    files.length !== chosen.size
      ? 'Des lignes ont changé. Vérifiez la sélection.'
      : !files.length
        ? 'Sélectionnez au moins un document prêt.'
        : files.length > batchFiles
          ? 'Limitez le lot à 30 documents.'
          : bytes > batchBytes
            ? 'Un lot ne peut pas dépasser 16 Mo.'
            : bytes > remaining
              ? 'La sélection dépasse l’espace restant du cabinet.'
              : ''
  const patients = new Set(files.map((x) => x.row.patientId)).size
  return { files, bytes, patients, issue }
}
export type Selection = ReturnType<typeof batchReview>
export function bundle(selection: Selection) {
  if (selection.issue) throw Error(selection.issue)
  const rows = selection.files.map((r) => r.row)
  const blobs = selection.files.map((r) => r.file)
  return new File([...indexHeader(rows), ...blobs], 'documents.dat', {
    type: 'application/octet-stream',
  })
}
export function sameBatch(a: Selection, b: Selection) {
  return (
    !b.issue &&
    a.files.length === b.files.length &&
    a.files.every(({ row, file }, i) => {
      const item = b.files[i]
      return (
        item.file === file &&
        item.row.line === row.line &&
        item.row.patientId === row.patientId &&
        item.row.version === row.version &&
        item.row.meta.title === row.meta.title &&
        item.row.meta.category === row.meta.category &&
        item.row.meta.date === row.meta.date &&
        item.row.sha256 === row.sha256
      )
    })
  )
}
