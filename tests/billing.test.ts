import { csv } from '../shared/tabular.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addAmounts,
  allocate,
  creditable,
  creditSchema,
  nextInvoice,
  portionsFit,
  sumLines,
  unbilled,
} from '../shared/billing.ts'

const q = {
  id: 'a',
  items: [
    { label: 'Poste A', qty: 4, price: 2001 },
    { label: 'Poste B', qty: 1, price: 3002 },
  ],
}
const first = {
  id: '1',
  quoteId: q.id,
  parentId: null,
  portions: [
    { line: 0, amount: 4600 },
    { line: 1, amount: 20 },
  ],
}
const second = { id: '2', quoteId: q.id, parentId: null, portions: [{ line: 0, amount: 2000 }] }
const note = { id: '3', quoteId: q.id, parentId: '1', portions: [{ line: 0, amount: 1000 }] }
const other = { ...second, quoteId: 'b' }
test('Une facture libère exactement les lignes visées par l’avoir et ne crédite aucun autre devis', () => {
  const bills = [first, second, other, note]
  assert.deepEqual(unbilled(q, bills), [2404, 2982])
  assert.deepEqual(creditable(first, bills, 2), [3600, 20])
  assert.deepEqual(creditable(second, bills, 2), [2000, 0])
  assert.deepEqual(creditable(note, bills, 2), [0, 0])
  assert.equal(
    nextInvoice(
      [
        { date: '2025-01-03', amount: 2000 },
        { date: '2025-04-04', amount: 5700 },
      ],
      5620,
    )?.amount,
    2080,
  )
  assert.equal(nextInvoice([{ date: '2025-02-01', amount: 1 }], 1), null)
})
test('Les répartitions équilibrent les centimes sans dépasser les plafonds de chaque prestation', () => {
  const limits = [120, 0, 983, 1300]
  for (let amount = 1; amount <= sumLines(limits); amount++) {
    const portions = allocate(amount, limits)
    assert.equal(portionsFit(portions, limits), true)
    assert.equal(addAmounts(portions), amount)
  }
  for (const n of [NaN, Infinity, -5, 0, 0.5, sumLines(limits) + 1])
    assert.deepEqual(allocate(n, limits), [])
  const p = { line: 0, amount: 11 }
  for (const rows of [
    [],
    [p, p],
    [{ ...p, line: 1 }],
    [{ ...p, line: 4 }],
    [{ ...p, amount: 121 }],
    [{ ...p, amount: -1 }],
    [{ ...p, amount: NaN }],
  ])
    assert.equal(portionsFit(rows, limits), false)
  assert.equal(
    creditSchema.safeParse({ reason: 'Annulation', version: 1, portions: [p, p] }).success,
    false,
  )
  assert.equal(creditSchema.safeParse({ reason: ' ', version: 1, portions: [p] }).success, false)
})

test('Un avoir exporté est lisible comme montant signé dans un tableur', () => {
  const text = csv([
    ['Montant', 'Note'],
    ['-149,01', '-Exemple'],
    ['45,02', '-20,10 suite'],
  ])
  assert.ok(text.includes('\r\n-149,01;'))
  assert.ok(text.includes("'-Exemple"))
  assert.ok(text.includes("'-20,10 suite"))
})
