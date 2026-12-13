import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicSettingsSchema, type Settings } from '../shared/models.ts'
import { at } from '../shared/dates.ts'
import { inOpeningHours, isFree, type Slot, type Task, type Visit } from '../shared/planning.ts'
import { standardAvailability } from '../shared/offers.ts'
import { asChoice, matchQueue, stillOpen, vacancyWeek, type VacancyQuery } from '../shared/vacancies.ts'
const day = '2026-03-23'
const settings = clinicSettingsSchema.parse({})
const doctors = ['A', 'B']
const filter: VacancyQuery = { ...standardAvailability, doctors }
const base: Slot = {
  patientId: 'P',
  chair: 1,
  practitionerId: 'A',
  kind: 'Contrôle',
  length: 20,
  minute: 600,
  day,
  remark: '',
}
const visit = (fields: Partial<Visit> = {}): Visit => ({
  ...base,
  status: 'scheduled',
  version: 1,
  id: '1',
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
  ...fields,
})
const task = (fields: Partial<Task> = {}): Task => ({
  id: '1',
  patientId: 'P',
  category: 'Liste d’attente',
  title: 'Trouver un créneau',
  detail: '',
  assigneeId: null,
  dueOn: day,
  version: 1,
  urgent: false,
  doneAt: null,
  ...fields,
})
const week = (q: Partial<VacancyQuery> = {}, v: Visit[] = [], s: Settings = settings) =>
  vacancyWeek(day, { ...filter, ...q }, s, v, day, 532)
test('Une seule heure de départ regroupe les praticiens et fauteuils qui restent compatibles', () => {
  const v = visit()
  const [monday] = week({}, [v])
  const open = monday.starts.find((s) => s.minute === 580)!
  assert.equal(open.options.length, 4)
  const ten = monday.starts.find((s) => s.minute === 600)!
  assert.deepEqual(ten.options, [{ chair: 2, practitionerId: 'B' }])
  assert.deepEqual(asChoice(ten, base as { chair: number; practitionerId: string }), {
    day,
    minute: 600,
    chair: 2,
    practitionerId: 'B',
  })
  assert.equal(monday.starts.find((s) => s.minute === 620)?.options.length, 4)
  for (const q of [
    { patientId: 'P' },
    { chair: 1 },
    { doctors: ['A'] },
    { doctors: [] },
    { chair: 3 },
  ]) {
    assert.equal(
      week(q, [v])[0].starts.some((s) => s.minute === 600),
      false,
    )
  }
  for (const status of ['cancelled', 'missed'] as const)
    assert.equal(
      week({ patientId: 'P' }, [{ ...v, status }])[0].starts.find((s) => s.minute === 600)?.options
        .length,
      4,
    )
  assert.equal(week({ doctors: ['A', 'A'] })[0].starts[0].options.length, 2)
})
test('Les coupures du cabinet, congés et plages bloquées bornent toute la durée, même à la minute près', () => {
  const personal = [
    { start: 565, end: 695 },
    { start: 720, end: 985 },
  ]
  const staff = [
    {
      userId: 'A',
      week: [personal, [], [], [], [], [], []],
      absences: [{ id: 'away', from: day, until: day, start: 600, end: 640 }],
    },
  ]
  const calendar = { ...settings, staff }
  const closure = visit({
    patientId: null,
    practitionerId: null,
    chair: 2,
    kind: 'Indisponibilité',
    minute: 664,
    length: 25,
  })
  const [monday, tuesday] = week({ doctors: ['A'], chair: 2, length: 20 }, [closure], calendar)
  const times = monday.starts.map((s) => s.minute)
  assert.deepEqual(
    times.filter((t) => t < 720),
    [565, 570, 575, 580, 640],
  )
  assert.equal(
    times.find((t) => t >= 720),
    840,
  )
  assert.equal(times.at(-1), 965)
  assert.deepEqual(tuesday.starts, [])
  assert.equal(week({ earliest: 962, latest: 989, length: 24 })[0].starts[0].minute, 965)
  assert.equal(week({ earliest: 962, latest: 988, length: 24 })[0].starts.length, 0)
  assert.ok(!stillOpen(base, calendar, doctors, [], day, 580))
  assert.ok(stillOpen(base, settings, doctors, [], day, 580))
  assert.ok(!stillOpen(base, settings, doctors, [visit()], day, 580))
  assert.ok(!stillOpen(base, settings, doctors, [], day, 600))
  assert.ok(!stillOpen(base, settings, ['B'], [], day, 580))
})
test('Les bornes de date, la minute en cours, les préférences et le changement d’heure sont respectés', () => {
  const full = vacancyWeek(
    day,
    { ...filter, days: [1, 3, 5, 7], until: '2026-03-28' },
    { ...settings, workdays: [1, 2, 3, 4, 5, 6, 7] },
    [],
    day,
    540,
  )
  assert.equal(full[0].starts[0].minute, 545)
  assert.deepEqual(
    full.filter((d) => d.starts.length).map((d) => d.day),
    [day, '2026-03-25', '2026-03-27'],
  )
  const sunday = vacancyWeek('2026-03-29', filter, { ...settings, workdays: [7] }, [], day, 0)
  assert.equal(sunday[0].starts[0].minute, 540)
  assert.equal(sunday.at(-1)?.day, '2026-04-04')
  assert.equal(vacancyWeek('2100-12-29', filter, settings, [], day, 0).length, 3)
  assert.equal(
    vacancyWeek('2026-03-21', filter, settings, [], day, 1319)
      .slice(0, 3)
      .flatMap((d) => d.starts).length,
    0,
  )
  assert.equal(week({ from: '2026-03-24' })[0].starts.length, 0)
})
test('La liste exclut les demandes terminées, hors plage et les patients déjà attendus ailleurs', () => {
  const rows = [
    task(),
    task({ patientId: 'Q' }),
    task({ patientId: 'R', category: 'Rappel' }),
    task({ patientId: 'S', doneAt: 'hier' }),
    task({ patientId: 'T', availability: { ...standardAvailability, practitionerId: 'B' } }),
    task({ patientId: 'U', availability: { ...standardAvailability, earliest: 605 } }),
  ]
  assert.deepEqual(
    matchQueue({ ...base, patientId: null }, rows, [visit({ practitionerId: 'B', chair: 2 })]).map(
      (t) => t.patientId,
    ),
    ['Q'],
  )
  assert.deepEqual(
    matchQueue(base, rows, []).map((t) => t.patientId),
    ['P'],
  )
  assert.deepEqual(matchQueue({ ...base, length: 25 }, rows, []), [])
})
test('Le balayage par intervalles donne exactement les mêmes choix que le contrôle unitaire sur une semaine chargée', () => {
  const s: Settings = {
    ...settings,
    chairs: 3,
    workdays: [1, 2, 3, 4, 5, 6, 7],
    staff: [
      {
        userId: 'A',
        week: null,
        absences: [{ id: '1', start: 855, end: 900, from: day, until: '2026-03-27' }],
      },
    ],
  }
  const dates = Array.from({ length: 7 }, (_, i) => at(day).plus({ days: i }).toISODate()!)
  const events = Array.from({ length: 82 }, (_, i) =>
    visit({
      minute: 500 + ((i * 37) % 551),
      day: dates[i % 7],
      chair: ((i * 17) % 3) + 1,
      practitionerId: ['A', 'B', null, null, null][i % 5],
      length: 10 + ((i * 23) % 68),
      patientId: 'P' + (i % 8),
      status: i % 13 === 1 ? 'missed' : 'scheduled',
    }),
  )
  const result = vacancyWeek(day, { ...filter, length: 25, patientId: 'P5' }, s, events, day, 601)
  for (const date of result) {
    const expected = []
    for (let t = 540; t + 25 <= 1080; t += 5) {
      if (date.day === day && t <= 601) continue
      const options = []
      for (const practitionerId of doctors)
        for (const chair of [1, 2, 3]) {
          const v = {
            ...base,
            patientId: 'P5',
            day: date.day,
            length: 25,
            minute: t,
            chair,
            practitionerId,
          }
          if (inOpeningHours(v, s) && events.every((e) => isFree(v, e)))
            options.push({ chair, practitionerId })
        }
      if (options.length) expected.push({ minute: t, day: date.day, options })
    }
    assert.deepEqual(date.starts, expected)
  }
})
