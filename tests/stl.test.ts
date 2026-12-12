import { test } from 'node:test'
import assert from 'node:assert/strict'
import { looksLikeStl, parseStl } from '../shared/stl.ts'
const facet =
  'facet normal 0 0 1\n outer loop\n vertex 0 0 -0.5\n vertex 1e1 0 0\n vertex -2 1 0\n endloop\nendfacet'
const ascii = Buffer.from('solid exemple\r\n' + facet + '\r\nendsolid exemple\n')
test('Lecture des facettes ASCII et binaires, même lorsque le titre binaire commence par solid', () => {
  const expected = [0, 0, -0.5, 10, 0, 0, -2, 1, 0]
  const binary = Buffer.alloc(134)
  binary.write('solid exemple')
  binary.writeUInt32LE(1, 80)
  for (const [i, n] of expected.entries()) binary.writeFloatLE(n, 96 + 4 * i)
  for (const bytes of [binary, ascii]) {
    assert.ok(looksLikeStl(bytes))
    assert.deepEqual(Array.from(parseStl(bytes)), expected)
  }
  binary.writeFloatLE(NaN, 96)
  assert.throws(() => parseStl(binary))
  binary.writeUInt32LE(5, 80)
  assert.throws(() => parseStl(binary))
})
test('Rejet des géométries absentes ou incomplètes', () => {
  const blank = Buffer.alloc(134)
  blank.writeUInt32LE(1, 80)
  assert.throws(() => parseStl(blank))
  assert.throws(() => parseStl(ascii.subarray(0, 60)))
  assert.throws(() => parseStl(Buffer.from('solid objet\nendsolid objet')))
})
