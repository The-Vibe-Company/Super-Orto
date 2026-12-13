import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  allowedReason,
  catalogueSchema,
  reasonNames,
  reasons,
  reasonFor,
  updateCatalogue,
  type Reason,
} from '../shared/reasons.ts'
import { clinicSettingsSchema, type PatientSummary } from '../shared/models.ts'
import { parseCommand, commandPatients } from '../shared/commands.ts'
import { reviewVisits, parseVisits } from '../src/lib/historyCsv.ts'

const custom: Reason = { name: 'Photos 3D', length: 35, color: 'iris', hidden: false }
const control: Reason = { name: 'Contrôle', length: 25, color: 'pistachio', hidden: false }
const settings = clinicSettingsSchema.parse({ motifs: [custom, control] })
const patients = [
  {
    number: 8,
    firstName: 'Louise',
    lastName: 'Moreau',
    id: '8c219a4b-f1e7-4563-9235-6515853ab715',
    version: 1,
    sourceRef: 'AB12',
    birthDate: '',
  },
] as PatientSummary[]
test('Motifs · le catalogue reste propre à chaque cabinet et garde ses archives', () => {
  assert.equal(reasons({}).length, 9)
  assert.equal(reasonNames(settings).length, 10)
  assert.equal(reasonFor(settings, 'Contrôle').length, 25)
  assert.equal(reasonFor({}, 'Contrôle').length, 20)
  assert.equal(reasonFor(settings, 'Indisponibilité').color, 'gray')
  const reset = { motifs: updateCatalogue(settings, { ...control, length: 20, color: 'blue' }) }
  assert.deepEqual(reset.motifs, [custom])
  const hidden = { motifs: updateCatalogue(reset, { ...custom, hidden: true }) }
  assert.equal(reasonNames(hidden).includes(custom.name), false)
  assert.equal(reasonNames(hidden, custom.name).includes(custom.name), true)
  assert.equal(allowedReason(hidden, custom.name), false)
  assert.equal(allowedReason(hidden, custom.name, custom.name), true)
  assert.equal(allowedReason({}, custom.name, custom.name), false)
  assert.equal(reasonFor(hidden, custom.name).color, 'iris')
})
test('Motifs · les variantes d’orthographe, les noms réservés et les durées incohérentes ne se superposent pas', () => {
  for (const item of [
    { name: 'CONTROLÉ' },
    { name: 'Indisponibilité' },
    { name: 'photos-3d' },
    { name: '1234' },
    { name: 'Reprise\ndossier' },
    { ...control, hidden: true },
    { name: 'Essai', length: 12 },
    { name: 'Essai', length: 245 },
    { name: 'Essai', color: 'libre' },
    { name: 'Essai', length: 0 },
  ])
    assert.equal(
      catalogueSchema.safeParse([custom, { ...custom, ...item }]).success,
      false,
      JSON.stringify(item),
    )
  assert.ok(catalogueSchema.safeParse([custom, control]).success)
})
test('Commandes · le motif le plus précis garde son sens et ne masque pas un nom, une heure ou la durée explicite', () => {
  const base = '2026-12-13'
  const motifs = [
    ...settings.motifs!,
    { ...custom, name: 'Photos 3D 30 min', length: 45 },
    { ...custom, name: 'Contrôle express', length: 15 },
  ]
  const c = parseCommand('RDV Photos 3D 30 min Louise Moreau mardi à 14 h 10', base, motifs)
  assert.equal(c.kind, 'Photos 3D 30 min')
  assert.equal(c.length, 45)
  assert.equal(c.section, undefined)
  assert.deepEqual(
    commandPatients(c.input, patients).map((p) => p.number),
    [8],
  )
  assert.equal(c.minute, 850)
  assert.equal(c.day, '2026-12-15')
  assert.equal(parseCommand('RDV photos 3d Louise demain 20 mn', base, motifs).length, 20)
  assert.equal(parseCommand('Contrôle Louise mardi à 14 h', base, motifs).length, 25)
  assert.equal(parseCommand('Créneaux contrôle express mercredi', base, motifs).length, 15)
  assert.equal(parseCommand('Liste d’attente Louise', base, motifs).length, 25)
  assert.equal(parseCommand('Photos 3D de Louise', base, motifs).section, '3d')
  assert.equal(parseCommand('RDV Photos 3D Louise à 21 h 30', base, motifs).error.includes('22 h'), true)
})
test('Reprise · les intitulés du cabinet sont disponibles dans le contrôle de l’ancien agenda', () => {
  const grid = parseVisits(
    'Référence d’origine;Date;Heure;Durée;Motif;Fauteuil;Statut\nAB12;14/11/2023;10:30;20;Photos 3D;1;Terminé',
  )
  const row = reviewVisits(grid, patients, { settings, members: [] }, [])[0]
  assert.ok(row.record, JSON.stringify(row))
  assert.equal(row.record.slot.kind, custom.name)
  assert.equal(row.record.slot.length, 20)
  const other = reviewVisits(
    grid,
    patients,
    { settings: clinicSettingsSchema.parse({}), members: [] },
    [],
  )[0]
  assert.ok(!other.record)
})
