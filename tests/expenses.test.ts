import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addExpenseSchema, forecast, recurring, type Expense } from '../shared/expenses.ts'
import type { Ledger, Quote } from '../shared/finance.ts'

test('Une récurrence suit la date de départ, paiement initial unique', () => {
  const input = addExpenseSchema.parse({
    expense: {
      supplier: 'Atelier',
      title: 'Prestation',
      category: 'Laboratoire',
      amount: 32515,
      dueOn: '2028-01-31',
    },
    count: 3,
    payment: { paidOn: '2025-01-01', method: 'Virement' },
  })
  const list = recurring(input)
  assert.deepEqual(
    list.map((i) => i.dueOn),
    ['2028-01-31', '2028-02-29', '2028-03-31'],
  )
  assert.equal(list.filter((i) => i.payment).length, 1)
  assert.equal(
    addExpenseSchema.safeParse({ ...input, expense: { ...input.expense, dueOn: '2100-12-01' } }).success,
    false,
  )
})
test('Le budget exclut les annulations et évite de doubler règlement et prévision', () => {
  const quote = {
    id: 'q',
    number: 3,
    status: 'accepted',
    items: [{ qty: 2, price: 20000 }],
    schedule: [
      { date: '2026-03-31', amount: 20000 },
      { date: '2026-04-30', amount: 20000 },
    ],
  } as Quote
  const ledger = {
    quotes: [quote, { ...quote, id: 'd', status: 'draft' }],
    payments: [
      { date: '2026-03-31', amount: 18000, quoteId: 'q' },
      { date: '2026-03-31', amount: -6000, quoteId: 'q' },
    ],
  } as Ledger
  const expenses = [
    { amount: 2350, dueOn: '2026-03-20', paidOn: null },
    { amount: 1500, paidOn: '2026-04-01', dueOn: '2026-03-19' },
    { amount: 17700, paidOn: '2026-03-10', dueOn: '2026-03-05', voidedAt: '2026-03-19' },
  ] as Expense[]
  const forecastFor = forecast(ledger, expenses)
  const march = forecastFor('2026-03')
  assert.equal(march.income, 12000)
  assert.equal(march.spending, 0)
  assert.equal(march.toCollect, 8000)
  assert.equal(march.projected, 17650)
  assert.equal(forecastFor('2026-04').actual, -1500)
  assert.equal(forecastFor('2026-04').projected, 18500)
})
