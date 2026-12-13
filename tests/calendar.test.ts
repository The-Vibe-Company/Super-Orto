import { test } from 'node:test'
import assert from 'node:assert/strict'
import { closureDays, closureSchema, conflictsFor, dayLoad, iCalendar } from '../shared/calendar.ts'
import { clinicSettingsSchema } from '../shared/models.ts'
import type { Visit } from '../shared/planning.ts'
import { now } from '../shared/dates.ts'
const start = now().startOf('week').plus({ weeks: 2 })
const from = start.toISODate()!
const closure = {
  from,
  until: start.plus({ days: 10 }).toISODate()!,
  label: 'Formation',
  weekdays: [1, 3],
  chairs: [1, 2],
  start: 540,
  end: 1080,
}
const visit = {
  day: from,
  patientId: 'pa',
  chair: 1,
  minute: 640,
  length: 80,
  status: 'confirmed',
} as Visit
test('La fermeture se limite aux jours, fauteuils et heures choisis', () => {
  assert.equal(closureSchema.safeParse(closure).success, true)
  assert.equal(
    closureSchema.safeParse({ ...closure, until: start.plus({ days: 90 }).toISODate() }).success,
    false,
  )
  assert.deepEqual(
    closureDays(closure),
    [0, 2, 7, 9].map((n) => start.plus({ days: n }).toISODate()),
  )
  assert.deepEqual(
    conflictsFor(closure, [
      visit,
      { ...visit, chair: 3 },
      { ...visit, minute: 1080 },
      { ...visit, status: 'cancelled' },
      { ...visit, minute: 450, length: 90 },
    ]),
    [visit],
  )
})
test('Le taux au fauteuil écarte les pauses et sépare fermetures et visites', () => {
  const list: Visit[] = [
    visit,
    { ...visit, minute: 720, length: 120, chair: 2 },
    { ...visit, status: 'missed' },
    { ...visit, patientId: null, minute: 600, length: 420, chair: 2 },
  ]
  const hours = clinicSettingsSchema.parse({})
  assert.deepEqual(dayLoad(from, list, hours), {
    capacity: 840,
    used: 80,
    appointments: 2,
    blocked: 300,
    blocks: 1,
  })
  assert.equal(dayLoad(from, list, { ...hours, lunch: false }).capacity, 1080)
})
test('Les exports calendrier utilisent l’heure locale de Paris même le jour du changement d’heure', () => {
  const data = iCalendar([
    { id: 'a', minute: 600, length: 30, day: '2026-03-29' },
    { id: 'b', minute: 600, length: 30, day: '2026-10-25', blocked: true },
  ])
  assert.match(data, /DTSTART:20260329T080000Z/)
  assert.match(data, /DTEND:20261025T093000Z/)
  assert.equal(data.split('CLASS:PRIVATE').length, 3)
  assert.match(data, /SUMMARY:Indisponibilité/)
})
