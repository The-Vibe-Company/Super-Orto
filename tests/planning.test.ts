import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicSettingsSchema, profileSchema, type PatientSummary } from '../shared/models.ts'
import {
  isFree,
  inOpeningHours,
  recalls,
  suggestSlots,
  visitSchema,
  type Visit,
} from '../shared/planning.ts'
const settings = clinicSettingsSchema.parse({})
const p = 'd66b55f5-174e-4204-a83b-bede21120a49',
  q = 'b5cd71ef-8377-476c-a2e6-28fbc693703c'
const day = '2026-03-27'
const slot = visitSchema.parse({
  kind: 'Contrôle',
  minute: 600,
  length: 30,
  day,
  patientId: p,
  practitionerId: '6',
  chair: 1,
})
const visit: Visit = {
  ...slot,
  id: 'A',
  version: 1,
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
  status: 'scheduled',
}
test('Conflits sur patient, fauteuil ou praticien, bornes adjacentes autorisées', () => {
  const other = { ...slot, chair: 2, patientId: q, practitionerId: '5' }
  assert.equal(isFree(other, visit), true)
  for (const key of ['chair', 'patientId', 'practitionerId'] as const)
    assert.equal(isFree({ ...other, [key]: slot[key] }, visit), false)
  for (const minute of [570, 630]) assert.equal(isFree({ ...slot, minute }, visit), true)
  assert.equal(isFree(slot, { ...visit, status: 'cancelled' }), true)
  assert.equal(isFree(slot, { ...visit, status: 'missed' }), true)
})
test('Pause, fermeture, week-end, changement d’heure et indisponibilité', () => {
  const v: Visit = { ...visit, patientId: null, kind: 'Indisponibilité', minute: 840, length: 240 }
  const slots = suggestSlots(slot, [v], settings, undefined, day, 709)
  assert.equal(slots.length, 4)
  assert.deepEqual(
    slots.slice(0, 2).map((s) => [s.day, s.minute]),
    [
      ['2026-03-30', 540],
      ['2026-03-30', 570],
    ],
  )
  assert.ok(slots.every((s) => inOpeningHours(s, settings)))
  const alt = suggestSlots({ ...slot, practitionerId: null }, [v], settings, undefined, day, 709)[0]
  assert.deepEqual([alt.minute, alt.chair], [840, 2])
})
test('Les rappels ignorent les patients archivés, terminés ou replanifiés', () => {
  const patient: PatientSummary = {
    ...profileSchema.parse({ firstName: 'Exemple', lastName: 'Test', stage: 'active' }),
    id: p,
    archivedAt: null,
    createdAt: day,
    updatedAt: day,
    number: 1,
    version: 1,
    isExample: false,
  }
  const missed: Visit = { ...visit, status: 'missed' }
  assert.equal(recalls([patient], [missed], day, 800)[0].reason, 'Rendez-vous manqué')
  assert.equal(recalls([patient], [missed, { ...visit, minute: 840 }], day, 800).length, 0)
  assert.equal(
    recalls(
      [
        { ...patient, archivedAt: day },
        { ...patient, stage: 'completed' },
      ],
      [],
      day,
      900,
    ).length,
    0,
  )
  assert.equal(recalls([patient], [visit], day, 620).length, 0)
  assert.equal(recalls([patient], [visit], day, 631).length, 1)
})

test('Une proposition de série respecte les conflits ultérieurs et peut se placer juste après une consultation', () => {
  const first = { ...visit, patientId: q, practitionerId: null, chair: 1, minute: 930, length: 30 }
  const later = {
    ...first,
    day: '2026-04-03',
    minute: 960,
    length: 30,
    chair: 2,
    practitionerId: slot.practitionerId,
  }
  const filters = {
    adjacent: true,
    oneChair: true,
    weekdays: [5],
    count: 3,
    interval: 1,
    earliest: 960,
    latest: 1080,
  }
  const search = (list: Visit[]) => suggestSlots(slot, list, settings, undefined, day, 700, filters)
  assert.deepEqual(search([first]), [{ ...slot, minute: 960 }])
  assert.deepEqual(search([first, later]), [])
  assert.deepEqual(search([first, { ...later, practitionerId: null }]), [{ ...slot, minute: 960 }])
})
