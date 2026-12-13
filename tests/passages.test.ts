import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicSettingsSchema } from '../shared/models.ts'
import { visitSchema, isFree, suggestSlots, type Slot, type Visit } from '../shared/planning.ts'
import { plannedPassages, reasonSchema, updateCatalogue } from '../shared/reasons.ts'
import {
  blockedStarts,
  combineSteps,
  doctorMinutes,
  doctorOverlap,
  doctorTimes,
  sameTiming,
  type Passages,
} from '../shared/passages.ts'
import { vacancyWeek } from '../shared/vacancies.ts'
import { standardAvailability, findOptions } from '../shared/offers.ts'
import { canRunTogether, distributeGroup, groupDays, groupSchema } from '../shared/groupVisits.ts'
const day = '2026-03-23'
const patientId = '87a7667f-0e61-4547-8fa4-b27ac7d239ad'
const otherId = 'f969b7f4-b006-4c8c-8090-c0a4094b78d6'
const ends = [
  { start: 0, end: 10 },
  { start: 20, end: 30 },
]
const middle = [{ start: 10, end: 20 }]
const alice = { patientId, practitionerId: 'Dr', kind: 'Consultation', length: 30 }
const bob = { ...alice, patientId: otherId, kind: 'Empreintes' }
test('Répartir la fratrie tient compte des passages de tous les enfants et préfère les praticiens distincts', () => {
  const first = { ...alice, passages: ends }
  const second = { ...bob, passages: middle }
  const third = { ...alice, patientId: 'C', passages: null }
  expectStaff([first, second], ['A', 'B'], ['A', 'B'])
  expectStaff([first, second], ['A', 'A'], ['A', 'A'])
  expectStaff([first, second, third], ['A', 'B'], ['A', 'A', 'B'])
  assert.equal(distributeGroup([first, second, third], ['A']), null)
  assert.equal(distributeGroup([first, second], []), null)
  assert.equal(distributeGroup(Array(7).fill(first), ['A']), null)
  assert.equal(canRunTogether([first, second, third]), false)
  function expectStaff(
    kids: Parameters<typeof distributeGroup>[0],
    staff: string[],
    expected: string[],
  ) {
    const placed = distributeGroup(kids, staff)!
    assert.deepEqual(
      placed.map((m) => m.practitionerId),
      expected,
    )
    assert.ok(canRunTogether(placed))
    assert.equal(first.practitionerId, 'Dr')
  }
})
const base: Slot = { ...alice, day, minute: 540, chair: 1, remark: '', passages: ends }
const visit = (patch: Partial<Visit> = {}): Visit => ({
  ...base,
  id: 'a',
  version: 1,
  status: 'scheduled',
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
  ...patch,
})
const settings = clinicSettingsSchema.parse({
  motifs: [
    { name: alice.kind, color: 'blue', length: 30, passages: ends },
    { name: bob.kind, color: 'mint', length: 30, passages: middle },
  ],
})
test('Les passages sont explicites, attribués, ordonnés et contenus dans la séance', () => {
  assert.deepEqual(visitSchema.parse(base), base)
  for (const bad of [
    { patientId: null, kind: 'Indisponibilité' },
    { practitionerId: null },
    { length: 27 },
    { passages: [] },
    { passages: [{ start: -5, end: 5 }] },
    { passages: [{ start: 30, end: 35 }] },
    { passages: [{ start: 10, end: 10 }] },
    { passages: [{ start: 0, end: 7 }] },
    { passages: [{ start: 15, end: 5 }] },
    { passages: [...ends].reverse() },
    {
      passages: [
        { start: 0, end: 10 },
        { start: 5, end: 20 },
      ],
    },
    {
      passages: [
        { start: 0, end: 10 },
        { start: 10, end: 20 },
      ],
    },
  ])
    assert.equal(visitSchema.safeParse({ ...base, ...bad }).success, false, JSON.stringify(bad))
  assert.equal(visitSchema.safeParse({ ...base, length: 27, passages: null }).success, true)
  assert.equal(reasonSchema.safeParse({ ...settings.motifs![0], length: 25 }).success, false)
  assert.deepEqual(combineSteps([true, true, false, false, true, true]), ends)
  assert.equal(doctorMinutes(base), 20)
  assert.deepEqual(doctorTimes(base), [
    { start: 540, end: 550 },
    { start: 560, end: 570 },
  ])
  assert.equal(doctorMinutes({ ...base, passages: null }), 30)
  assert.ok(sameTiming({ length: 30 }, { length: 30, passages: [{ start: 0, end: 30 }] }))
  assert.ok(!sameTiming(base, { length: 30 }))
  assert.deepEqual(plannedPassages(settings, alice.kind, 30), ends)
  assert.equal(plannedPassages(settings, alice.kind, 20), undefined)
  const previous = visitSchema.parse(base)
  const changed = updateCatalogue(settings, { ...settings.motifs![0], passages: middle })
  assert.deepEqual(plannedPassages({ motifs: changed }, alice.kind, 30), middle)
  assert.deepEqual(previous.passages, ends)
  const fresh = updateCatalogue(settings, { ...settings.motifs![0], passages: null })
  assert.ok(!fresh.some((m) => m.name === alice.kind))
})
test('Un fauteuil et un patient restent occupés même si le praticien passe ailleurs', () => {
  const next = { ...base, ...bob, chair: 2, passages: middle }
  assert.equal(isFree(next, visit()), true)
  for (const change of [
    { chair: 1 },
    { patientId },
    { minute: 539 },
    { minute: 541 },
    { passages: null },
    { passages: ends },
  ])
    assert.equal(isFree({ ...next, ...change }, visit()), false)
  assert.equal(isFree({ ...next, minute: 539, practitionerId: 'B' }, visit()), true)
  assert.equal(isFree(next, visit({ patientId: null, kind: 'Indisponibilité', passages: null })), false)
  assert.equal(isFree(base, visit({ status: 'cancelled' })), true)
  assert.equal(isFree(base, visit({ status: 'missed' })), true)
  assert.equal(
    isFree({ ...next, minute: 540, length: 10, passages: null }, visit({ minute: 550 })),
    true,
  )
})
test('Le balayage des minutes de départ et les conflits de passages suivent la même règle que la grille minute par minute', () => {
  const choices: (Passages | null)[] = [
    null,
    ends,
    middle,
    [{ start: 10, end: 30 }],
    [
      { start: 0, end: 5 },
      { start: 10, end: 15 },
      { start: 20, end: 25 },
    ],
  ]
  for (const a of choices)
    for (const b of choices) {
      const old = visit({ passages: b, minute: 543 })
      const blocks = blockedStarts(old, { length: 30, passages: a })
      for (let minute = 497; minute < 593; minute++) {
        const draft = { ...bob, minute, chair: 2, day, remark: '', passages: a }
        const occupied = (s: Slot, m: number) =>
          m >= s.minute &&
          m < s.minute + s.length &&
          (!s.passages || s.passages.some((p) => m >= s.minute + p.start && m < s.minute + p.end))
        const expected = Array.from({ length: 30 }, (_, j) => minute + j).some(
          (m) => occupied(old, m) && occupied(draft, m),
        )
        assert.equal(doctorOverlap(draft, old), expected)
        assert.equal(doctorOverlap(old, draft), expected)
        assert.equal(isFree(draft, old), !expected)
        assert.equal(
          blocks.some((p) => p.start <= minute && p.end > minute),
          expected,
        )
      }
    }
})
test('Les suggestions, la semaine, la liste d’attente et les fratries réservent les mêmes passages', () => {
  const candidate = { ...base, ...bob, chair: 2, passages: middle }
  const busy = [visit(), visit({ minute: 592, id: 'b', passages: [{ start: 5, end: 20 }] })]
  const filters = {
    ...standardAvailability,
    kind: bob.kind,
    length: 30,
    practitionerId: 'Dr',
    earliest: 540,
    latest: 655,
  }
  for (const pattern of [middle, ends, null]) {
    const [monday] = vacancyWeek(
      day,
      { ...filters, passages: pattern, doctors: ['Dr'], chair: 2, patientId: otherId },
      settings,
      busy,
      day,
      492,
    )
    const expected = []
    for (let minute = 540; minute + 30 <= 655; minute += 5)
      if (busy.every((v) => isFree({ ...candidate, minute, passages: pattern }, v)))
        expected.push(minute)
    assert.deepEqual(
      monday.starts.map((s) => s.minute),
      expected,
    )
  }
  assert.equal(
    suggestSlots(candidate, busy, settings, undefined, day, 539, { oneChair: true })[0].minute,
    540,
  )
  const future = visit({ day: '2026-03-30', passages: middle })
  assert.equal(
    suggestSlots(candidate, [...busy, future], settings, undefined, day, 539, {
      oneChair: true,
      interval: 1,
      count: 2,
    })[0].minute,
    // At 09:20 the requested passage starts at 09:30, exactly at the end of the last one.
    560,
  )
  const choices = findOptions(otherId, filters, busy, settings, day, 497)
  assert.equal(choices[0].minute, 540)
  assert.equal(choices[0].chair, 2)
  assert.deepEqual(choices[0].passages, middle)
  const search = { from: day, mode: 'parallel', preference: 'any', chair: 0, weekday: 0 } as const
  const slots = groupDays([alice, bob], search, settings, [], day, 499)[0].options[0]
  assert.deepEqual(
    slots.map((s) => s.passages),
    [ends, middle],
  )
  assert.equal(groupSchema.safeParse({ mode: 'parallel', version: 1, slots }).success, true)
  const duplicate = [slots[0], { ...slots[1], passages: ends }]
  assert.equal(groupSchema.safeParse({ mode: 'parallel', version: 1, slots: duplicate }).success, false)
  assert.equal(
    groupDays([alice, { ...bob, kind: alice.kind }], search, settings, [], day, 499).length,
    0,
  )
})
