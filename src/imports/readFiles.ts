import { unzipSync } from 'fflate'
import { parseStl } from '../../shared/stl.ts'
import { mimeFromName } from '../../shared/documentImport.ts'
import { uploadSize } from '../../shared/media.ts'
import { importMaximum } from '../../shared/transfer.ts'
import {
  archiveRows,
  checksum,
  documentCsv,
  folderRow,
  pathName,
  type Inbound,
  type OriginalCandidate,
  type OriginalInput,
  type FileSource,
  type SourceRequest,
  type Reading,
} from './catalogue.ts'

// Run in a dedicated worker. We only keep the two relevant metadata tables
// and patient originals, never the rest of the clinic's exported accounts.
const MiB = 1024 * 1024
export const sourceBytes = 128 * MiB
const indexName = /(?:^|\/)manifeste\.json$/
const tableName = /(?:^|\/)donnees\/(patients|patient_files)\.json$/
const csvName = /\.(?:csv|tsv)$/i
const zipName = /\.zip$/i
const leaf = (name: string) => name.split('/').at(-1)!
function ignore(name: string) {
  const clean = name.replaceAll('\\', '/').replace(/^(?:\.\/)+/, '')
  return (
    clean.endsWith('/') ||
    clean.split('/').some((s) => (s.startsWith('.') && s !== '..') || s === '__MACOSX')
  )
}
class ReaderError extends Error {}
const invalid = (message: string) => new ReaderError(message)
const tooLarge = () => invalid('Sélectionnez un ensemble de 128 Mo maximum, avec au plus 500 documents.')
function selector() {
  let total = 0,
    files = 0
  const names = new Set<string>()
  return (name: string, length: number) => {
    if (++files > 6000) throw tooLarge()
    if (ignore(name)) return ''
    const path = pathName(name)
    if (!path)
      throw invalid('Un nom de fichier ou un chemin est illisible. Vérifiez les noms dans la sélection.')
    if (names.has(path))
      throw invalid('Le chemin « ' + path + ' » est présent deux fois. Vérifiez les fichiers de départ.')
    names.add(path)
    if (!indexName.test(path) && !tableName.test(path) && !csvName.test(path) && !mimeFromName(path))
      return ''
    if (csvName.test(path) && length > 2 * MiB) throw invalid('Réduisez l’index CSV à 2 Mo maximum.')
    if ((indexName.test(path) || tableName.test(path)) && length > 12 * MiB)
      throw invalid('Les tables de cette copie sont trop grandes. Essayez un export par dossier.')
    if (!Number.isSafeInteger(length) || length < 0 || (total += length) > sourceBytes) throw tooLarge()
    return path
  }
}
async function collect(entries: Inbound[]) {
  if (
    !entries.length ||
    entries.length > 6000 ||
    entries.reduce((n, r) => n + r.file.size, 0) > sourceBytes
  )
    throw tooLarge()
  const choose = selector()
  const files = new Map<string, File>()
  if (entries.some((r) => zipName.test(r.path))) {
    if (entries.length !== 1)
      throw invalid('Choisissez une archive ZIP seule ou les fichiers décompressés avec leur index.')
    try {
      const archive = unzipSync(new Uint8Array(await entries[0].file.arrayBuffer()), {
        filter: (entry) => {
          const path = choose(entry.name, entry.originalSize)
          if (!path) return false
          if (entry.compression === 0 && entry.size !== entry.originalSize)
            throw invalid('Archive ZIP incomplète.')
          return true
        },
      })
      for (const [name, bytes] of Object.entries(archive)) {
        const path = pathName(name)
        files.set(path, new File([bytes.slice().buffer], leaf(path), { type: mimeFromName(path) ?? '' }))
      }
    } catch (e) {
      if (e instanceof ReaderError) throw e
      throw invalid('Archive ZIP illisible. Essayez avec le dossier décompressé.')
    }
  } else {
    for (const { file, path: name } of entries) {
      const path = choose(name, file.size)
      if (path) files.set(path, file)
    }
  }
  return files
}
function csvText(buffer: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1252').decode(buffer)
  }
}
async function matchesFile(file: File, mime: string) {
  if (mime === 'model/stl') {
    try {
      parseStl(new Uint8Array(await file.arrayBuffer()))
      return true
    } catch {
      return false
    }
  }
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const prefix = String.fromCharCode(...head)
  if (mime === 'image/jpeg') return head[0] === 255 && head[1] === 216 && head[2] === 255
  if (mime === 'image/png') return prefix.startsWith('\x89PNG\r\n\x1a\n')
  if (mime === 'image/webp') return prefix.startsWith('RIFF') && prefix.slice(8) === 'WEBP'
  return prefix.startsWith('%PDF-') && (await file.slice(-2048).text()).includes('%%EOF')
}
async function inspect(
  input: OriginalInput,
  files: Map<string, File>,
  hashes: Map<string, string>,
): Promise<OriginalCandidate> {
  const file = files.get(input.source)
  const mime = mimeFromName(input.source)
  const bad = (issue: string): OriginalCandidate => ({ ...input, mime, issue, sha256: '' })
  if (!input.source) return bad('Chemin absent ou invalide')
  if (!mime) return bad('Format non pris en charge')
  if (!file) return bad('Original introuvable dans la sélection')
  if (file.size < 16) return bad('Fichier vide ou incomplet')
  if (file.size > uploadSize) return bad('Fichier de plus de 8 Mo')
  let sha256 = hashes.get(input.source)
  try {
    if (!sha256) {
      if (!(await matchesFile(file, mime)))
        return bad('Fichier illisible ou format différent de l’extension')
      sha256 = await checksum(file)
    }
    hashes.set(input.source, sha256)
  } catch {
    return bad('Impossible de relire ce fichier')
  }
  if (input.expected && (file.size !== input.expected.bytes || sha256 !== input.expected.sha256))
    return bad('La taille ou l’empreinte diffère du manifeste')
  return { ...input, mime, sha256, file, issue: '' }
}
export async function readFiles(
  { entries, clinicId }: SourceRequest,
  progress: (value: Reading) => void = () => {},
): Promise<FileSource> {
  const files = await collect(entries)
  const names = [...files.keys()]
  const manifests = names.filter((name) => indexName.test(name))
  const csv = names.filter((name) => csvName.test(name))
  const binaries = names.filter((name) => mimeFromName(name))
  let index: OriginalInput[]
  let kind: FileSource['kind']
  if (manifests.length || names.some((name) => tableName.test(name))) {
    if (manifests.length !== 1)
      throw invalid('Choisissez une seule copie Super Orto avec son manifeste.')
    const prefix = manifests[0].slice(0, -'manifeste.json'.length)
    try {
      index = await archiveRows(files, prefix, clinicId)
    } catch (error) {
      if (error instanceof SyntaxError)
        throw invalid('L’index de cette archive Super Orto est illisible.')
      throw error
    }
    kind = 'archive'
  } else if (csv.length) {
    const indices = csv.filter((name) => /^documents\.(csv|tsv)$/i.test(leaf(name)))
    const selected = indices.length === 1 ? indices[0] : csv.length === 1 ? csv[0] : null
    if (!selected)
      throw invalid('Plusieurs tableaux trouvés. Nommez l’index des originaux « documents.csv ».')
    const prefix = selected.slice(0, selected.lastIndexOf('/') + 1)
    index = documentCsv(csvText(await files.get(selected)!.arrayBuffer()), prefix)
    kind = 'csv'
  } else {
    if (!binaries.length)
      throw invalid(
        'Ajoutez des photos, PDF ou modèles STL avec un index CSV ou dans les dossiers des patients.',
      )
    if (binaries.length > importMaximum) throw tooLarge()
    index = binaries.map((name, i) => folderRow(name, i + 2))
    kind = 'folder'
  }
  const rows: OriginalCandidate[] = []
  const hashes = new Map<string, string>()
  const listed = new Set(index.map((r) => r.source))
  for (const item of index) {
    rows.push(await inspect(item, files, hashes))
    if (rows.length % 4 === 0 || rows.length === index.length)
      progress({ done: rows.length, total: index.length })
  }
  return { kind, rows, unlisted: binaries.filter((n) => !listed.has(n)).length }
}
