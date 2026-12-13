import test from 'node:test'
import assert from 'node:assert/strict'
import { consolidate } from '../shared/statements.ts'
import { accountFor, type Quote, type Payment } from '../shared/finance.ts'
const dates = ['2026-03-01', '2026-03-02', '2026-04-01', '2026-05-01', '2026-05-31', '2026-06-01']
const quote: Quote = {
  id: 'a',
  number: 1,
  version: 1,
  createdAt: '',
  status: 'accepted',
  patientId: 'p',
  title: 'Exemple',
  comment: '',
  date: '2026-01-01',
  items: [{ label: 'Suivi', qty: 1, price: 600 }],
  schedule: dates.map((date) => ({ date, amount: 100 })),
}
const payment: Payment = {
  id: 'b',
  quoteId: 'a',
  patientId: 'p',
  number: 1,
  date: '2026-03-01',
  amount: 60,
  method: 'Chèque',
  payer: 'Patient ou famille',
  memo: '',
  author: null,
  createdAt: '',
  reversalOf: null,
}
test('Ancienneté par échéance, règlement partiel et changement d’heure', () => {
  const day = '2026-05-31'
  const lines = [accountFor(quote, [payment], day), accountFor({ ...quote, status: 'draft' }, [], day)]
  const data = consolidate(lines, day)
  assert.deepEqual(data.aging, [100, 100, 100, 100, 100, 40])
  assert.equal(data.total, 600)
  assert.equal(data.paid, 60)
  assert.equal(data.balance, 540)
  assert.equal(data.late, 340)
  assert.equal(data.due, 440)
  assert.equal(data.open.length, 6)
})
test('Une compensation remet le montant en attente, sans effacer l’historique', () => {
  const day = '2026-06-02'
  const data = consolidate(
    [
      accountFor(
        quote,
        [payment, { ...payment, id: 'c', number: 2, amount: -60, reversalOf: 'b' }],
        day,
      ),
    ],
    day,
  )
  assert.equal(data.paid, 0)
  assert.equal(data.late, 600)
  assert.equal(data.payments.length, 2)
})
