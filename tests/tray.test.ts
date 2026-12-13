import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decorativeRelief } from '../src/model/arcade.ts'
import { trayMesh } from '../src/model/trayMesh.ts'

test('L’aligneur fictif forme un seul volume fermé autour du relief prédéfini', () => {
  const pattern = decorativeRelief()
  assert.equal(pattern.shells.length, 14)
  const { positions, normals, faces, edge } = trayMesh(pattern)
  const count = positions.length / 3
  assert.ok(count > 10000)
  assert.equal(normals.length, positions.length)
  assert.ok(positions.every(Number.isFinite))
  assert.equal(edge.length, count)
  assert.ok(edge.every(Number.isFinite) && edge.some((s) => s > 0) && edge.some((s) => s < 0))
  for (let i = 0; i < normals.length; i += 3)
    assert.ok(Math.abs(Math.hypot(normals[i], normals[i + 1], normals[i + 2]) - 1) < 1e-5)
  const edges = new Set<number>()
  const parents = Array.from({ length: count }, (_, i) => i)
  function root(i: number): number {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]]
      i = parents[i]
    }
    return i
  }
  for (let i = 0; i < faces.length; i++) {
    const a = faces[i],
      b = faces[i % 3 === 2 ? i - 2 : i + 1]
    assert.ok(a < count && b < count && a !== b)
    const key = a * count + b
    assert.ok(!edges.has(key))
    edges.add(key)
    parents[root(a)] = root(b)
  }
  for (const key of edges) assert.ok(edges.has((key % count) * count + Math.floor(key / count)))
  assert.equal(new Set(parents.map(root)).size, 1)
  assert.equal(count - edges.size / 2 + faces.length / 3, 2)
})
