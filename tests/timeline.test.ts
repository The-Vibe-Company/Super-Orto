import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  allHistory,
  atPeriod,
  eventKey,
  eventUrl,
  filterEvents,
  groupDates,
  periods,
  recordEvents,
  type EventItem,
} from '../shared/timeline.ts'
import { parseCommand, commandPatients } from '../shared/commands.ts'
import type { PatientSummary } from '../shared/models.ts'
const now = '2026-03-29'
const visit = (day: string, id = day): EventItem => ({ day, title: 'Contrôle', id, source: 'visit' })
const model = { id: 'a', createdAt: '2026-03-28T23:10:17Z', archivedAt: null }
const note = {
  id: '1',
  author: 'Import CSV · Cabinet fictif',
  date: '2023-02-13',
  title: 'Transmission',
  body: 'Pochette émeraude',
  category: 'Administratif' as const,
  createdAt: model.createdAt,
}

test('Fil du dossier · la date de la note prime sur l’import. La journée commence à Paris.', () => {
  const events = recordEvents([{ ...visit(now), minute: 760 }, visit('2026-04-06')], model, [note])
  const history = filterEvents(events, allHistory, now)
  assert.deepEqual(
    groupDates(history).map((d) => [d.day, d.entries.length]),
    [
      [now, 2],
      [note.date, 1],
    ],
  )
  assert.equal(history[0].minute, 760)
  assert.equal(filterEvents(events, { ...allHistory, scope: 'future' }, now)[0].day, '2026-04-06')
  assert.equal(
    filterEvents(events, { ...allHistory, search: 'emeraude CSV 13/02/2023' }, now)[0].id,
    note.id,
  )
  assert.equal(
    filterEvents(events, { ...allHistory, search: '12:40 controle', section: 'encounters' }, now).length,
    1,
  )
  assert.equal(
    filterEvents(events, { ...allHistory, search: 'emeraude', section: 'money' }, now).length,
    0,
  )
  assert.equal(filterEvents(events, { ...allHistory, scope: 'all', from: now, to: now }, now).length, 2)
})
test('Périodes · de 1900 à 2100, chaque date est comptée une seule fois même les jours intercalaires', () => {
  const corpus = [
    '1900-01-01',
    '1900-12-31',
    '1918-11-11',
    '1999-12-31',
    '2000-02-29',
    '2024-02-29',
    '2025-01-01',
    '2026-12-01',
    '2027-01-01',
    '2099-12-31',
    '2100-01-01',
    '2100-12-31',
  ].map((d) => visit(d))
  for (let i = 0; i < corpus.length; i++)
    for (let j = i + 1; j <= corpus.length; j++) {
      const data = corpus.slice(i, j)
      const blocks = periods(data, now)
      assert.ok(blocks.length <= 12)
      assert.equal(
        blocks.reduce((sum, b) => sum + b.count, 0),
        data.length,
      )
      assert.deepEqual(
        blocks.flatMap((b) => atPeriod(data, b)),
        data,
      )
      assert.equal(
        blocks.reduce((sum, b) => sum + (b.totals.get('encounters') || 0), 0),
        data.length,
      )
      const single = periods([data[0]], now, data)
      assert.deepEqual(
        single.map((p) => p.id),
        blocks.map((p) => p.id),
      )
    }
  assert.ok(periods([], now).every((p) => !p.count))
})
test('Les liens retrouvent la version précise sans copier les libellés, montants ni commentaires', () => {
  const file: EventItem = {
    ...visit(now),
    source: 'annotation',
    title: 'Titre privé',
    text: 'Détails',
    part: '3',
  }
  const chart: EventItem = { ...file, source: 'chart', version: 7 }
  assert.equal(eventUrl('p', file), '/app/patients/p?onglet=documents&piece=2026-03-29&annotation=3')
  assert.equal(eventUrl('p', chart), '/app/patients/p?onglet=schema&vue=3d&version=7')
  assert.notEqual(eventKey(file), eventKey({ ...file, part: '5' }))
  const phrase = parseCommand('Chronologie Louise', now)
  assert.equal(phrase.section, 'historique')
  assert.equal(
    commandPatients(phrase.input, [{ firstName: 'Louise', lastName: 'Moreau' }] as PatientSummary[])
      .length,
    1,
  )
})
