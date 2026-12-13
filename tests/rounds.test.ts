import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clinicSettingsSchema, type Member } from '../shared/models.ts'
import { isFree, type Visit } from '../shared/planning.ts'
import { illustratedDay } from '../src/passages/sample.ts'
import { cursorFor, stepAt, focusPart, viewingWindow, roundsFor } from '../src/passages/rounds.ts'
import { unpack } from '../src/maquette/unpack.ts'

test('Le parcours d’exemple fait alterner deux fauteuils, sans double réservation', () => {
  const board = illustratedDay()
  const { sequence, assigned, visits } = board
  assert.equal(assigned.length, 9)
  assert.equal(sequence.length, 11)
  assert.equal(board.practitionerMinutes, 175)
  assert.equal(board.chairMinutes, 265)
  assert.deepEqual(board.chairs, [1, 2])
  assert.deepEqual(
    sequence.slice(0, 3).map((p) => [p.start, p.end, p.chair, p.part, p.total]),
    [
      [540, 550, 1, 1, 2],
      [550, 570, 2, 1, 1],
      [570, 580, 1, 2, 2],
    ],
  )
  for (const [i, v] of visits.entries()) assert.ok(visits.slice(0, i).every((other) => isFree(v, other)))
  for (let t = board.start; t < board.end; t++) {
    const { current, next, previous } = stepAt(board, t)
    if (current) assert.ok(current.start <= t && t < current.end)
    if (next) assert.ok(next.start > t)
    if (previous) assert.ok(previous.end <= t)
    assert.equal(sequence.filter((p) => p.start <= t && t < p.end).length, current ? 1 : 0)
  }
  assert.equal(stepAt(board, 550).current.chair, 2)
  assert.equal(stepAt(board, 570).current.chair, 1)
  assert.equal(focusPart(board, 2, 540)?.start, 550)
  assert.equal(focusPart(board, 1, 559)?.start, 570)
  assert.equal(focusPart(board, 2, 750)?.start, 675)
  assert.equal(focusPart(board, 3, 565), undefined)
  assert.equal(stepAt(board, 652).current, undefined)
  assert.equal(stepAt(board, 652).next?.start, 655)
})
test('Les totaux excluent les absences, annulations, autres praticiens et plages sans patient', () => {
  const b = illustratedDay()
  const person: Member = { id: 'a', name: 'A', role: 'owner', email: '' }
  const other: Member = { ...person, id: 'b', name: 'B' }
  const assistant: Member = { ...person, id: 'c', name: 'C', role: 'assistant' }
  const v: Visit = { ...b.visits[0], practitionerId: person.id }
  const settings = clinicSettingsSchema.parse({ chairs: 2 })
  const extra = (changes: Partial<Visit>) => ({ ...v, minute: 800, ...changes })
  const list = [
    extra({ practitionerId: other.id, id: 'other', minute: 811 }),
    extra({ practitionerId: 'removed', id: 'parti', minute: 892 }),
    extra({ practitionerId: assistant.id, id: 'assistant', minute: 844 }),
    extra({ practitionerId: null, id: 'unknown', minute: 950, passages: null }),
    extra({ status: 'cancelled' }),
    extra({ status: 'missed' }),
    extra({ day: '2026-03-24' }),
    extra({
      minute: 360,
      chair: 4,
      id: 'block',
      patientId: null,
      passages: null,
      kind: 'Indisponibilité',
    }),
    v,
  ]
  const board = roundsFor(list, b.day, person.id, [person, other, assistant], settings)
  assert.equal(board.chairMinutes, 40)
  assert.equal(board.practitionerMinutes, 20)
  assert.equal(board.block, 40)
  assert.equal(board.sequence.length, 3)
  assert.deepEqual(
    board.missing.map((v) => v.id),
    ['assistant', 'parti', 'unknown'],
  )
  assert.deepEqual(board.chairs, [1, 2, 3, 4])
  assert.equal(board.start, 360)
  assert.equal(board.end, 1080)
  assert.equal(board.visits.length, 6)
  assert.equal(board.assigned[0].id, v.id)
  assert.equal(list[0].id, 'other')
  const alt = roundsFor(list, b.day, other.id, [person, other, assistant], settings)
  assert.equal(alt.sequence[0].start, 811)
  assert.equal(alt.sequence.length, 2)
})
test('La loupe reste dans la journée, sur les horaires et les bornes, même sans activité', () => {
  const board = illustratedDay()
  assert.equal(cursorFor(board, null), 540)
  assert.equal(cursorFor(board, 579), 579)
  assert.equal(cursorFor(board, 730), 540)
  for (const [start, end] of [
    [540, 720],
    [360, 1320],
    [529, 571],
  ]) {
    const b = { ...board, start, end }
    for (let minute = start; minute <= end; minute++)
      for (const width of [0, 60, 180]) {
        const w = viewingWindow(b, minute, width)
        assert.ok(w.end <= end && w.start >= start && w.start <= minute && w.end >= minute)
        assert.equal(w.end - w.start, Math.min(end - start, width || Infinity))
      }
  }
  const empty = roundsFor([], board.day, 'a', [], clinicSettingsSchema.parse({}))
  assert.equal(stepAt(empty, 560).current, undefined)
  assert.equal(focusPart(empty, 1, 560), undefined)
  assert.equal(cursorFor(empty, null), empty.start)
})
test('Les fauteuils réutilisent un seul modèle compact, de tous les côtés', () => {
  const packed = readFileSync('src/passages/seat.pack')
  const mesh = unpack(packed)
  assert.ok(packed.length < 110000)
  assert.ok(mesh.attributes.byteLength / 18 > 12500)
  assert.ok(mesh.opaque / 3 > 22000)
  assert.ok(mesh.indices.length > mesh.opaque)
  assert.equal(mesh.indices.length % 3, 0)
  assert.ok(mesh.indices.every((n) => n < mesh.attributes.byteLength / 18))
})
test('L’essai public conserve les neuf séances et toutes les durées sur un ou deux fauteuils', () => {
  const single = illustratedDay(1)
  const pair = illustratedDay(2)
  assert.equal(single.chairs.length, 1)
  assert.equal(single.chairMinutes, pair.chairMinutes)
  assert.equal(single.practitionerMinutes, pair.practitionerMinutes)
  assert.equal(single.sequence.length, pair.sequence.length)
  assert.deepEqual(
    single.assigned.map(({ patientId, length, passages }) => ({ patientId, length, passages })),
    pair.assigned.map(({ patientId, length, passages }) => ({ patientId, length, passages })),
  )
  assert.equal(single.sequence.at(-1)?.end, 805)
  assert.equal(pair.sequence.at(-1)?.end, 720)
  let t = 540
  for (const [i, v] of single.visits.entries()) {
    assert.equal(v.chair, 1)
    assert.equal(v.minute, t)
    assert.ok(single.visits.slice(0, i).every((other) => isFree(v, other)))
    t += v.length
  }
})
