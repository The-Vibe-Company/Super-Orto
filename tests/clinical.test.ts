import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isTooth, chartSchema, toothMap } from '../shared/clinical.ts'
test('Numéros de dents et révisions', () => {
  assert.equal(Array.from({ length: 100 }, (_, n) => n).filter(isTooth).length, 52)
  assert.equal(chartSchema.safeParse({ teeth: [19], marking: 'watch', version: 0 }).success, false)
  assert.equal(chartSchema.safeParse({ teeth: [21, 21], marking: 'watch', version: 0 }).success, false)
  const old = {
    id: 'a',
    marking: 'bracket',
    teeth: [11, 21],
    version: 1,
    detail: '',
    author: null,
    createdAt: '',
  } as const
  const chart = toothMap([
    { ...old, teeth: [21], version: 2, marking: 'clear' },
    { ...old, teeth: [11, 21] },
  ])
  assert.equal(chart.has(21), false)
  assert.equal(chart.get(11)?.marking, 'bracket')
})
