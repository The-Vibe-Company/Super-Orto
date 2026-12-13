import { test } from 'node:test'
import assert from 'node:assert/strict'
import { callActive, canArrive, ticketNumber } from '../shared/reception.ts'
test('Le signalement d’arrivée est limité au rendez-vous à partir de 30 minutes avant et jusqu’à 20 minutes après', () => {
  const day = '2026-03-30'
  const v = { day, minute: 600, status: 'confirmed' } as const
  assert.equal(canArrive(v, day, 569), false)
  assert.equal(canArrive(v, day, 570), true)
  assert.equal(canArrive(v, day, 620), true)
  assert.equal(canArrive(v, day, 621), false)
  assert.equal(canArrive(v, '2026-03-31', 590), false)
  assert.equal(canArrive({ ...v, status: 'waiting' }, day, 590), false)
  assert.equal(canArrive({ ...v, status: 'cancelled' }, day, 590), false)
})
test('Numéros de passage et limite des trois minutes', () => {
  assert.equal(ticketNumber(1), 'A01')
  assert.equal(ticketNumber(127), 'A127')
  const minute = '2026-03-29T05:30:00Z'
  assert.equal(callActive(minute, Date.parse(minute) + 179999), true)
  assert.equal(callActive(minute, Date.parse(minute) + 180000), false)
  assert.equal(callActive(null), false)
})
