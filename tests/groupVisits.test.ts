import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicSettingsSchema } from '../shared/models.ts'
import { groupDays, groupSchema, type GroupMember, type GroupSearch } from '../shared/groupVisits.ts'
import { inOpeningHours, type Visit } from '../shared/planning.ts'
const settings = clinicSettingsSchema.parse({})
const from = '2026-03-27'
const who: GroupMember[] = [
  {
    kind: 'Contrôle',
    length: 20,
    patientId: 'd66b55f5-174e-4204-a83b-bede21120a49',
    practitionerId: 'alice',
  },
  {
    kind: 'Premier bilan',
    length: 45,
    patientId: 'b5cd71ef-8377-476c-a2e6-28fbc693703c',
    practitionerId: 'alice',
  },
]
const search: GroupSearch = { mode: 'consecutive', from, preference: 'any', chair: 0, weekday: 0 }
const block: Visit = {
  ...who[0],
  id: 'an-event',
  chair: 1,
  patientId: null,
  day: from,
  minute: 540,
  length: 90,
  kind: 'Indisponibilité',
  practitionerId: null,
  status: 'scheduled',
  version: 1,
  remark: '',
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
}
test('Fratrie à la suite, ressources communes, fin de journée, pause et passage à l’heure d’été', () => {
  const days = groupDays(who, search, settings, [block], from, 538)
  const first = days[0].options[0]
  assert.deepEqual(
    first.map((s) => [s.minute, s.chair]),
    [
      [540, 2],
      [560, 2],
    ],
  )
  assert.equal(days[1].day, '2026-03-30')
  assert.ok(
    days
      .flatMap((d) => d.options)
      .flat()
      .every((s) => inOpeningHours(s, settings)),
  )
  assert.equal(
    groupDays(who, { ...search, chair: 1 }, settings, [block], from, 539)[0].options[0][0].minute,
    630,
  )
  assert.equal(
    groupDays(who, { ...search, preference: 'late' }, settings, [], from, 550)[0].options[0][0].minute,
    960,
  )
  assert.equal(groupDays(who, search, settings, [], from, 1015)[0].day, '2026-03-30')
  assert.equal(groupDays(who, search, settings, [], from, 660)[0].options[0][0].minute, 840)
  assert.equal(
    groupDays(who, search, settings, [{ ...block, practitionerId: 'alice' }], from, 530)[0].options[0][0]
      .minute,
    630,
  )
  assert.equal(
    groupDays(who, search, settings, [{ ...block, patientId: who[1].patientId }], from, 530)[0]
      .options[0][0].minute,
    610,
  )
  assert.ok(groupSchema.safeParse({ mode: search.mode, version: 1, slots: first }).success)
  assert.equal(
    groupSchema.safeParse({
      mode: search.mode,
      version: 1,
      slots: [first[0], { ...first[1], chair: 1 }],
    }).success,
    false,
  )
})
test('Les rendez-vous simultanés exigent deux praticiens et réservent d’abord le fauteuil le plus longtemps libre', () => {
  const parallel = { ...search, mode: 'parallel' as const }
  assert.deepEqual(groupDays(who, parallel, settings, [], from, 500), [])
  const pair = [who[0], { ...who[1], practitionerId: 'bob' }]
  const short = { ...block, chair: 2, minute: 570 }
  const slots = groupDays(pair, parallel, settings, [short], from, 500)[0].options[0]
  assert.deepEqual(
    slots.map((s) => [s.chair, s.minute, s.length]),
    [
      [2, 540, 20],
      [1, 540, 45],
    ],
  )
  assert.ok(groupSchema.safeParse({ mode: parallel.mode, version: 1, slots }).success)
  assert.equal(
    groupSchema.safeParse({
      mode: parallel.mode,
      version: 1,
      slots: [slots[0], { ...slots[1], chair: 2 }],
    }).success,
    false,
  )
  assert.deepEqual(groupDays(pair, parallel, { ...settings, chairs: 1 }, [], from, 500), [])
})
