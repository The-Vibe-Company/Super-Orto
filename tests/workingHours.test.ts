import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicSettingsSchema } from '../shared/models.ts'
import { daySchema, displacedBy, gaps, periodsOn, regularWeek, weekSchema } from '../shared/hours.ts'
import { suggestSlots, inOpeningHours, type Visit } from '../shared/planning.ts'
import { dayLoad } from '../shared/calendar.ts'
import { minutesOpen, activity } from '../shared/insights.ts'
import { portalSchema, offeredSlots } from '../shared/booking.ts'
import { findOptions, standardAvailability } from '../shared/offers.ts'
import { groupDays } from '../shared/groupVisits.ts'
const day = '2026-03-30'
const spans = [
  { start: 495, end: 680 },
  { start: 735, end: 795 },
  { start: 955, end: 1105 },
]
const week = [spans, [], [{ start: 420, end: 660 }], [], [], [], []]
const settings = clinicSettingsSchema.parse({ week })
const original = clinicSettingsSchema.parse({})
const visit: Visit = {
  day,
  minute: 650,
  length: 45,
  chair: 1,
  id: 'a',
  status: 'scheduled',
  patientId: 'p',
  version: 1,
  kind: 'Contrôle',
  practitionerId: 'x',
  remark: '',
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
}
test('Une semaine a des jours et des plages valides, avec reprise des anciens horaires', () => {
  assert.deepEqual(settings.workdays, [1, 3])
  assert.deepEqual([settings.open, settings.close, settings.lunch], [7, 19, false])
  assert.deepEqual(regularWeek(original)[0], [
    { start: 540, end: 720 },
    { start: 840, end: 1080 },
  ])
  assert.equal(regularWeek(original)[6].length, 0)
  assert.equal(weekSchema.safeParse(Array(7).fill([])).success, false)
  assert.equal(weekSchema.safeParse(week.slice(0, 6)).success, false)
  for (const rows of [
    [{ start: 361, end: 405 }],
    [{ start: 360, end: 365 }],
    [{ start: 600, end: 1325 }],
    [...spans, { start: 1180, end: 1220 }],
    spans.slice().reverse(),
    [spans[0], { start: 660, end: 695 }],
  ])
    assert.equal(daySchema.safeParse(rows).success, false)
  assert.deepEqual(periodsOn(settings, '2026-03-31'), [])
  assert.deepEqual(gaps(spans, 480, 750), [
    { start: 480, end: 495 },
    { start: 680, end: 735 },
  ])
})
test('Les pauses ne sont ni du temps ouvert, ni du temps occupé, même à cheval sur un rendez-vous', () => {
  assert.equal(minutesOpen(settings, 0, 1440, day), 395)
  assert.equal(minutesOpen(settings, 660, 745, day), 30)
  assert.deepEqual(dayLoad(day, [visit], settings), {
    capacity: 790,
    used: 30,
    blocked: 0,
    appointments: 1,
    blocks: 0,
  })
  const stats = activity(
    { settings, visits: [visit], patients: [], ledger: { quotes: [], payments: [], closures: [] } },
    { from: day, to: '2026-04-05' },
  )
  assert.equal(stats.available, 1270)
  assert.equal(stats.booked, 30)
  assert.equal(stats.outside, 15)
  assert.equal(inOpeningHours(visit, settings), false)
  assert.equal(inOpeningHours({ ...visit, minute: 635 }, settings), true)
  const affected = displacedBy(
    [visit, { ...visit, status: 'done' }, { ...visit, patientId: null }, { ...visit, minute: 735 }],
    original,
    settings,
    day,
  )
  assert.deepEqual(affected, [visit])
})
test('Série, liste d’attente, fratrie et première visite suivent les trois plages au pas de cinq minutes', () => {
  const options = suggestSlots(visit, [], settings, undefined, day, 677, {
    count: 3,
    interval: 1,
    limit: 8,
    byDay: 8,
  })
  assert.equal(options[0].minute, 735)
  assert.ok(options.every((v) => inOpeningHours(v, settings)))
  const portal = portalSchema.parse({
    label: 'Exemple',
    chair: 1,
    practitionerId: 'x',
    weekdays: [1, 2],
    length: 30,
    window: 'day',
    delay: 1,
    horizon: 7,
  })
  const published = offeredSlots(portal, settings, [], '2026-03-29')
  assert.deepEqual(
    published.map((v) => v.minute),
    [495, 525, 555, 585, 615, 645, 735, 765, 955, 985, 1015, 1045, 1075],
  )
  const offers = findOptions(
    'q',
    { ...standardAvailability, earliest: 480, latest: 1140 },
    [],
    settings,
    day,
    630,
  )
  assert.ok(offers.length && offers.every((v) => inOpeningHours(v, settings)))
  const groups = groupDays(
    [
      { patientId: 'p', kind: 'Contrôle', length: 30, practitionerId: 'x' },
      { patientId: 'q', kind: 'Contrôle', length: 45, practitionerId: 'x' },
    ],
    { from: day, mode: 'consecutive', preference: 'any', weekday: 1, chair: 1 },
    settings,
    [],
    day,
    631,
  )
  assert.equal(groups[0].options[0][0].minute, 955)
  assert.ok(
    groups.every((g) => g.options.every((slots) => slots.every((v) => inOpeningHours(v, settings)))),
  )
})
