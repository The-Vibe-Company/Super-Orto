import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sectionPages } from '../src/lib/sectionPages.ts'

test('Les groupes de rubriques occupent le moins de pages possible, sans isoler le dernier bouton', () => {
  assert.deepEqual(sectionPages([], 100, 2), [])
  assert.deepEqual(sectionPages([48, 50], 100, 2), [2])
  assert.deepEqual(sectionPages([48, 51], 100, 2), [1, 2])
  assert.deepEqual(sectionPages([41, 40, 41, 40], 128, 2), [2, 4])
  assert.deepEqual(sectionPages([122, 52, 29, 111], 100, 2), [1, 3, 4])
})

test('Un nom complet tient sur sa page avec icône, espacement et police variable', () => {
  const tabs = [91, 113, 89, 162, 125, 132, 107, 99, 110, 132, 105, 82, 133]
  for (let width = 158; width <= 1800; width++) {
    let first = 0
    const ends = sectionPages(tabs, width, 2)
    for (const end of ends) {
      assert.ok(end > first)
      const group = tabs.slice(first, end)
      const size = group.reduce((sum, item) => sum + item + 2, -2)
      assert.ok(size <= width || end - first === 1)
      first = end
    }
    assert.equal(first, tabs.length)
    let room = width
    let pages = 1
    for (const w of tabs) {
      if (w > room && room !== width) {
        pages++
        room = width
      }
      room -= w + 2
    }
    assert.equal(ends.length, pages)
  }
})
