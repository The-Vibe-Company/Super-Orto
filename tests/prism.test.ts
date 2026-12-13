import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sculpture } from '../src/prism/sculpture.ts'

test('Sculpture de la vitrine · maillage fermé, normales unitaires et volume sans valeur manquante', () => {
  const { positions, normals, faces, field, volume } = sculpture()
  assert.equal(positions.length, normals.length)
  assert.equal(field.length, volume[0] * volume[1] * volume[2])
  assert.ok(positions.length > 0 && positions.every(Number.isFinite) && field.every(Number.isFinite))
  for (let i = 0; i < normals.length; i += 3)
    assert.ok(Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) < 1e-5)
  const count = positions.length / 3,
    edges = new Set<number>()
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i],
      b = faces[i % 3 === 2 ? i - 2 : i + 1]
    assert.ok(a < count && b < count && a !== b)
    const key = a * count + b
    assert.ok(!edges.has(key))
    edges.add(key)
  }
  for (const key of edges) assert.ok(edges.has((key % count) * count + Math.floor(key / count)))
})

test('Les rendus de secours et la signature conservent leur éclairage sur fond transparent', async () => {
  const { default: sharp } = await import('sharp')
  for (const name of ['cristal', 'cristal-mini', 'nacre', 'empreinte', 'sourire']) {
    const { channels } = await sharp('public/' + name + '.webp')
      .resize(240)
      .stats()
    assert.equal(channels.length, 4)
    const [, green, blue, alpha] = channels
    assert.ok(alpha.min === 0 && alpha.max === 255, name)
    assert.ok(blue.mean > alpha.mean * 0.48 && green.mean > alpha.mean * 0.34, name)
  }
})
