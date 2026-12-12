import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  splitAmount,
  parseMoney,
  accountFor,
  moneyInput,
  quoteSchema,
  type Payment,
  type Quote,
} from '../shared/finance.ts'
test('Montants exacts, centimes et saisie française', () => {
  assert.equal(parseMoney('1 234,56'), 123456)
  assert.equal(parseMoney('56.1'), 5610)
  assert.equal(parseMoney('0,05'), 5)
  for (const s of ['-2', '0,001', '', 'NaN', '1.2.3', '1e3']) assert.ok(Number.isNaN(parseMoney(s)))
  for (const n of [1, 5, 1586, 1223456, 99999999]) assert.equal(parseMoney(moneyInput(n)), n)
})
test('Fin de mois et échéancier exact avec acompte', () => {
  assert.deepEqual(splitAmount(10001, '2028-01-31', 3, 1), [
    { date: '2028-01-31', amount: 3334 },
    { date: '2028-02-29', amount: 3334 },
    { date: '2028-03-31', amount: 3333 },
  ])
  for (let n = 1; n < 40; n++) {
    const total = 270099
    const portions = splitAmount(total, '2026-03-31', n, 1, 10000)
    assert.equal(portions.length, n + 1)
    assert.equal(
      portions.reduce((a, b) => a + b.amount, 0),
      total,
    )
    assert.ok(portions.every((p) => Number.isInteger(p.amount)))
  }
})
test('Répartition du solde, retards et compensation', () => {
  const person = '77efc4d2-4790-40b4-ae57-404217ec64d5'
  const date = '2026-01-01'
  const draft = {
    patientId: person,
    date,
    title: 'Devis',
    items: [{ label: 'Suivi', qty: 3, price: 10000 }],
    schedule: splitAmount(30000, date, 3, 1),
  }
  assert.equal(quoteSchema.safeParse({ ...draft, schedule: [{ date, amount: 29999 }] }).success, false)
  const q: Quote = {
    ...quoteSchema.parse(draft),
    id: person,
    number: 1,
    version: 1,
    status: 'accepted',
    createdAt: date,
  }
  const p: Payment = {
    id: '1',
    quoteId: q.id,
    amount: 14000,
    method: 'Chèque',
    payer: 'Patient ou famille',
    author: 'Exemple',
    date,
    memo: '',
    createdAt: date,
    reversalOf: null,
    number: 1,
    patientId: person,
  }
  const state = accountFor(q, [p], '2026-03-01')
  assert.equal(state.late, 6000)
  assert.equal(state.due, 16000)
  assert.equal(state.next?.date, '2026-02-01')
  assert.equal(
    accountFor(q, [p, { ...p, id: '2', amount: -14000, reversalOf: '1' }], '2026-02-01').balance,
    30000,
  )
})
