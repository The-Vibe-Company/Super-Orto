import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { clinicSettingsSchema } from '../shared/models.ts'
import {
  absenceSchema,
  duringAbsence,
  periodsOn,
  replaceSchedule,
  staffHoursSchema,
} from '../shared/hours.ts'
import { suggestSlots, type Slot } from '../shared/planning.ts'
import { groupDays } from '../shared/groupVisits.ts'
import { findOptions, standardAvailability } from '../shared/offers.ts'
const base = clinicSettingsSchema.parse({})
const day = '2026-03-30'
const away = { id: randomUUID(), from: day, until: '2026-04-02', start: 610, end: 860 }
const single = { userId: 'a', week: null, absences: [away] }
const slot: Slot = {
  patientId: '123',
  day,
  length: 20,
  minute: 590,
  chair: 1,
  practitionerId: 'a',
  kind: 'Contrôle',
  remark: '',
}
test('Heures de présence effectives, coupures et limites d’une absence', () => {
  const hours = replaceSchedule(base, {
    ...single,
    week: [
      [
        { start: 420, end: 660 },
        { start: 720, end: 1140 },
      ],
      [],
      [],
      [],
      [],
      [],
      [],
    ],
  })
  assert.deepEqual(periodsOn(hours, day, 'a'), [
    { start: 540, end: 610 },
    { start: 860, end: 1080 },
  ])
  assert.deepEqual(periodsOn(hours, '2026-03-31', 'a'), [])
  assert.deepEqual(periodsOn(hours, '2026-04-06', 'a'), [
    { start: 540, end: 660 },
    { start: 840, end: 1080 },
  ])
  assert.deepEqual(periodsOn(hours, day, 'b'), periodsOn(base, day))
  assert.equal(duringAbsence(hours, slot), false)
  assert.equal(duringAbsence(hours, { ...slot, minute: 591 }), true)
  assert.equal(duringAbsence(hours, { ...slot, minute: 860 }), false)
  assert.equal(duringAbsence(hours, { ...slot, day: '2026-04-02', minute: 740 }), true)
  assert.equal(duringAbsence(hours, { ...slot, day: '2026-04-03', minute: 740 }), false)
  assert.equal(duringAbsence(hours, { ...slot, minute: 640, practitionerId: 'b' }), false)
})
test('Les absences ne contiennent que des dates et des heures et ne se chevauchent pas', () => {
  for (const a of [
    { ...away, until: '2026-03-01' },
    { ...away, until: '2027-10-10' },
    { ...away, start: 600, end: 605 },
    { ...away, cause: 'test' },
  ])
    assert.equal(absenceSchema.safeParse(a).success, false)
  const check = (start: number) =>
    staffHoursSchema.safeParse({
      week: null,
      absences: [away, { ...away, id: randomUUID(), start, end: 920 }],
    }).success
  assert.equal(check(850), false)
  assert.equal(check(860), true)
})
test('Les disponibilités de toute la série et de chaque praticien sont vérifiées séparément', () => {
  const next = '2026-04-06'
  const settings = replaceSchedule(base, {
    ...single,
    absences: [{ ...away, from: next, until: next, start: 540, end: 600 }],
  })
  const options = suggestSlots(slot, [], settings, undefined, day, 0, { count: 3, interval: 1 })
  assert.equal(options[0].minute, 600)
  const offered = findOptions(
    '123',
    { ...standardAvailability, earliest: 540, practitionerId: 'a' },
    [],
    settings,
    next,
    0,
  )
  assert.equal(offered[0].minute, 600)
  const partial = replaceSchedule(base, { ...single, absences: [{ ...away, start: 560, end: 650 }] })
  const members = [
    { patientId: '1', practitionerId: 'a', length: 20, kind: 'Contrôle' as const },
    { patientId: '2', practitionerId: 'b', length: 60, kind: 'Contrôle' as const },
  ]
  const groups = groupDays(
    members,
    { from: day, mode: 'parallel', preference: 'any', weekday: 1, chair: 0 },
    partial,
    [],
    day,
    0,
  )
  assert.equal(groups[0].options[0][0].minute, 540)
  assert.equal(groups[0].options[1][0].minute, 650)
})
