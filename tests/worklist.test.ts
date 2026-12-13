import { test } from 'node:test'
import assert from 'node:assert/strict'
import { occurrences, cycleSchema } from '../shared/worklist.ts'
test('Les tâches mensuelles restent ancrées au premier jour choisi, y compris les années bissextiles', () => {
  assert.deepEqual(occurrences('2028-01-31', 'month', 4), [
    '2028-01-31',
    '2028-02-29',
    '2028-03-31',
    '2028-04-30',
  ])
  assert.deepEqual(occurrences('2027-01-31', 'month', 3), ['2027-01-31', '2027-02-28', '2027-03-31'])
  assert.deepEqual(occurrences('2027-03-22', 'fortnight', 3), ['2027-03-22', '2027-04-05', '2027-04-19'])
  assert.equal(occurrences('2028-02-29', 'year', 5)[4], '2032-02-29')
  assert.equal(
    cycleSchema.safeParse({
      task: { title: 'Demande', dueOn: '2027-01-01', category: 'Liste d’attente' },
      cadence: 'week',
      count: 2,
    }).success,
    false,
  )
})
