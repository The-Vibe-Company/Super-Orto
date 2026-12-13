import { test } from 'node:test'
import assert from 'node:assert/strict'
import { at } from '../shared/dates.ts'
import type { Visit } from '../shared/planning.ts'
import {
  departureReview,
  departureState,
  canChangeDeparture,
  futureVisits,
  departureChange,
  followUpTitle,
  sameReview,
  type Departure,
} from '../shared/departures.ts'

test('Le secrétariat voit les prochains rendez-vous du bon patient et seulement après la minute courante', () => {
  const day = '2026-03-29'
  const visit = { day, minute: 840, patientId: 'a', status: 'scheduled' }
  const visits = [
    { ...visit, id: 'tomorrow', day: '2026-03-30', minute: 600 },
    { ...visit, id: 'past', minute: 820 },
    { ...visit, id: 'soon', minute: 852, status: 'confirmed' },
    { ...visit, id: 'now' },
    { ...visit, id: 'other', minute: 880, patientId: 'b' },
    { ...visit, id: 'cancelled', minute: 900, status: 'cancelled' },
    { ...visit, id: 'done', minute: 930, status: 'done' },
    { ...visit, id: 'missed', minute: 960, status: 'missed' },
  ] as Visit[]
  assert.deepEqual(
    futureVisits(visits, 'a', at(day + 'T14:00:00')).map((x) => x.id),
    ['soon', 'tomorrow'],
  )
  assert.equal(visits[0].id, 'tomorrow')
})
test('Le premier membre conserve son passage pendant la prise en charge puis rend la main', () => {
  const row = {
    action: 'take',
    authorId: 'secretaire',
    expiresAt: '2026-01-21T11:10:00.900Z',
  } as Departure
  const end = Date.parse(row.expiresAt!)
  assert.equal(departureState(row, 'secretaire', end - 1), 'mine')
  assert.equal(departureState(row, 'collègue', end - 1), 'busy')
  assert.equal(departureState(row, 'collègue', end), 'waiting')
  assert.equal(departureState({ ...row, authorId: null }, 'collègue', end - 8), 'waiting')
  for (const action of ['take', 'release', 'finish', 'reopen'] as const) {
    assert.equal(canChangeDeparture(action, 'busy'), false)
    assert.equal(canChangeDeparture(action, 'finished'), action === 'reopen')
    assert.equal(canChangeDeparture(action, 'waiting'), action === 'take' || action === 'finish')
    assert.equal(canChangeDeparture(action, 'mine'), action !== 'reopen')
  }
})
test('La confirmation rapproche les versions du dossier, du prochain rendez-vous et les centimes dus', () => {
  const v = { id: '11111111-2222-4333-a444-555555555555', version: 3 }
  const original = departureReview(1, v, 900)
  assert.equal(sameReview(original, departureReview(1, v, 900)), true)
  for (const change of [
    departureReview(2, v, 900),
    departureReview(1, undefined, 900),
    departureReview(1, { ...v, version: 4 }, 900),
    departureReview(1, v, 901),
  ])
    assert.equal(sameReview(original, change), false)
  assert.equal(followUpTitle(departureReview(1, v, 0)), '')
  assert.match(followUpTitle(original), /échéances/)
  assert.match(followUpTitle(departureReview(1, undefined, 0)), /rendez-vous/)
  const input = { action: 'finish', visitVersion: 2, previous: null, review: original, reminderOn: null }
  assert.ok(departureChange.safeParse(input).success)
  for (const bad of [
    { ...input, reminderOn: '2000-01-01' },
    { ...input, action: 'take' },
    { ...input, notes: 'confidentiel' },
    { ...input, review: { ...original, due: -1 } },
  ])
    assert.ok(!departureChange.safeParse(bad).success)
})
