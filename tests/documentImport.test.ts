import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { strToU8, zipSync } from 'fflate'
import { readFiles } from '../src/imports/readFiles.ts'
import { documentCsv, folderRow, type OriginalCandidate } from '../src/imports/catalogue.ts'
import { reviewOriginals, firstBatch, batchReview, bundle, sameBatch } from '../src/imports/review.ts'
import { originalSchema, originalsUpload, readIndex } from '../shared/documentImport.ts'
import { type Identifiers } from '../shared/historyImport.ts'
const clinicId = randomUUID()
const sample: Identifiers = {
  id: randomUUID(),
  number: 24,
  version: 1,
  sourceRef: 'AR-091',
  firstName: 'Clément',
  lastName: 'Fictif',
  birthDate: '2011-07-14',
  archivedAt: null,
}
const index = { files: [], usage: 0, maximum: 1024 * 1024 }
const pdf = strToU8('%PDF-1.6\nDocument de démonstration\n%%EOF')
const csv =
  'Référence d’origine;Fichier;Date;Catégorie;Titre\nar-091;A/B.pdf;1/02/2022;Administratif;Présentation'
const file = (path: string, data: Uint8Array) => ({
  file: new File([data.slice().buffer], path.split('/').at(-1)!),
  path,
})
const zip = (entries: Record<string, Uint8Array>) => ({
  clinicId,
  entries: [file('copie.zip', zipSync(entries))],
})
const rows = (files: OriginalCandidate[]) => reviewOriginals(files, [sample], index)

test('Les dossiers par référence et les chemins du tableau préservent les dates et les titres', async () => {
  const mapped = folderRow('anciens/AR-091/2022-03-01 - Arcade haut.stl', 2)
  assert.equal(mapped.key?.number, null)
  assert.equal(mapped.key?.sourceRef, 'AR-091')
  assert.equal(mapped.meta.title, 'Arcade haut')
  assert.equal(mapped.meta.date, '2022-03-01')
  assert.equal(mapped.meta.category, 'Modèle')
  assert.equal(folderRow('P-0024/A.pdf', 2).key?.number, null)
  assert.equal(documentCsv(csv)[0].meta.date, '2022-02-01')
  assert.throws(() => documentCsv('Date;Titre\n28/02/2019;Illustration'), /Fichier/)
  const data = await readFiles(
    zip({
      './archives/documents.csv': strToU8(csv),
      './archives/A/B.pdf': pdf,
      'autre.pdf': pdf,
      '__MACOSX/._B.pdf': pdf,
    }),
  )
  assert.equal(data.kind, 'csv')
  assert.equal(data.unlisted, 1)
  const [entry] = rows(data.rows)
  assert.equal(entry.row?.meta.title, 'Présentation')
  assert.equal(entry.row?.patientId, sample.id)
  const missing = await readFiles(zip({ 'documents.csv': strToU8(csv), 'B.pdf': pdf }))
  assert.match(missing.rows[0].issue, /introuvable/)
  const incorrect = await readFiles({ clinicId, entries: [file('AR-091/2020-06-02-Photo.jpg', pdf)] })
  assert.equal(rows(incorrect.rows)[0].state, 'missing')
})

test('Un document est vérifié de bout en bout et sa copie identique est écartée pour ce patient seulement', async () => {
  const input = await readFiles({
    clinicId,
    entries: [file('AR-091/2022-01-21-Essai.pdf', pdf), file('AR-091/2022-01-22-Autre.pdf', pdf)],
  })
  const r = rows(input.rows)
  assert.deepEqual(
    r.map((e) => e.state),
    ['ready', 'duplicate'],
  )
  const [first] = r
  const uploaded = first.row!
  const elsewhere = { ...index, files: [{ patientId: randomUUID(), sha256: uploaded.sha256 }] }
  assert.equal(reviewOriginals(input.rows, [sample], elsewhere)[0].state, 'ready')
  assert.equal(
    reviewOriginals(input.rows, [sample], { ...index, files: [uploaded] })[0].state,
    'duplicate',
  )
  const chosen = firstBatch(r, 40000)
  assert.deepEqual([...chosen], [2])
  const selection = batchReview(r, chosen, 40000)
  const pack = new Uint8Array(await bundle(selection).arrayBuffer())
  const { rows: entries, start } = readIndex(pack)
  assert.deepEqual(entries, [uploaded])
  assert.deepEqual(pack.slice(start), pdf)
  assert.throws(() => readIndex(pack.subarray(0, -1)))
  assert.throws(() => readIndex(new Uint8Array(2)))
  assert.ok(
    !originalsUpload.safeParse({ demoOnly: true, rows: [uploaded, { ...uploaded, line: 7 }] }).success,
  )
  assert.ok(!originalSchema.safeParse({ ...uploaded, mime: 'model/stl' }).success)
  const next = reviewOriginals(input.rows, [{ ...sample, version: 5 }], index)
  assert.equal(sameBatch(selection, batchReview(next, chosen, 40000)), false)
  assert.ok(batchReview(r, chosen, 4).issue)
  const freshKey = {
    ...input.rows[0].key!,
    sourceRef: '',
    firstName: 'Clément',
    lastName: 'Fictif',
    birthDate: sample.birthDate,
  }
  const twins = reviewOriginals(
    [{ ...input.rows[0], key: freshKey }],
    [sample, { ...sample, id: randomUUID(), number: 25 }],
    index,
  )
  assert.match(twins[0].problem, /Plusieurs/)
})
test('Les copies Super Orto contrôlent les empreintes des index et des pièces et ne réemploient jamais un numéro de cabinet différent', async () => {
  const patientId = randomUUID(),
    id = randomUUID(),
    home = randomUUID()
  const name = 'pieces/patients/' + patientId + '/' + id + '.pdf'
  const records = {
    'donnees/patients.json': strToU8(
      JSON.stringify([
        {
          id: patientId,
          number: 8,
          source_ref: null,
          profile: {
            firstName: sample.firstName,
            lastName: sample.lastName,
            birthDate: sample.birthDate,
          },
        },
      ]),
    ),
    'donnees/patient_files.json': strToU8(
      JSON.stringify([
        {
          id,
          patient_id: patientId,
          title: 'Courrier',
          category: 'Courrier',
          file_date: '2021-08-03',
          mime: 'application/pdf',
          size: pdf.length,
        },
      ]),
    ),
    [name]: pdf,
  }
  function manifest(includeFiles: boolean) {
    return strToU8(
      JSON.stringify({
        application: 'Super Orto',
        format: 1,
        clinicId: home,
        includeFiles,
        files: Object.entries(records).map(([name, value]) => ({
          name,
          bytes: value.length,
          sha256: createHash('sha256').update(value).digest('hex'),
        })),
      }),
    )
  }
  const data = { ...records, 'manifeste.json': manifest(true) }
  const result = await readFiles(zip(data))
  assert.equal(result.kind, 'archive')
  assert.equal(result.rows[0].key?.number, null)
  assert.equal(rows(result.rows)[0].patient?.number, 24)
  const same = await readFiles({ ...zip(data), clinicId: home })
  assert.equal(same.rows[0].key?.number, 8)
  assert.equal(rows(same.rows)[0].state, 'review')
  await assert.rejects(readFiles(zip({ ...data, 'manifeste.json': manifest(false) })), /originaux/)
  await assert.rejects(readFiles(zip({ ...data, 'donnees/patients.json': strToU8('[]') })), /incomplète/)
  const changed = await readFiles(
    zip({ ...data, [name]: strToU8('%PDF-1.7\nDocument de démonstration\n%%EOF') }),
  )
  assert.match(changed.rows[0].issue, /empreinte/)
})

test('La première sélection respecte la place disponible et la limite de trente fichiers', async () => {
  const entries = Array.from({ length: 42 }, (_, i) =>
    file('AR-091/2019-10-24-' + i + '.pdf', strToU8('%PDF-1.1\nOriginal ' + i + '\n%%EOF')),
  )
  const input = await readFiles({ clinicId, entries })
  const checked = rows(input.rows)
  assert.equal(firstBatch(checked, 20000).size, 30)
  assert.equal(firstBatch(checked, 8).size, 0)
  assert.equal(firstBatch(checked, entries[0].file.size).size, 1)
  const set = new Set(checked.map((r) => r.input.line))
  assert.match(batchReview(checked, set, 20000).issue, /30 documents/)
})
