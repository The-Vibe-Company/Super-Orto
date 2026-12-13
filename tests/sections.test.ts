import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sculpture } from '../src/prism/sculpture.ts'
import { sectionMesh, spacing, stride } from '../src/prism/sections.ts'

function volume(vertices: Float32Array, faces: Uint32Array, size: number) {
  let v = 0
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * size,
      b = faces[i + 1] * size,
      c = faces[i + 2] * size
    v +=
      vertices[a] * (vertices[b + 1] * vertices[c + 2] - vertices[b + 2] * vertices[c + 1]) +
      vertices[a + 1] * (vertices[b + 2] * vertices[c] - vertices[b] * vertices[c + 2]) +
      vertices[a + 2] * (vertices[b] * vertices[c + 1] - vertices[b + 1] * vertices[c])
  }
  return v / 6
}
test('Les onze lamelles ont des contours fermés et conservent le volume initial du cristal', () => {
  const shell = sculpture()
  const { indices, attributes, profiles } = sectionMesh(shell)
  assert.ok(profiles.length > 15000)
  const n = attributes.length / stride
  const shared = new Map<string, number>(),
    ids = new Uint32Array(n)
  const seen = new Set<number>()
  for (let i = 0; i < n; i++) {
    const start = i * stride
    const [x, y, z, nx, ny, nz, level, side] = attributes.subarray(start, start + stride)
    assert.ok([x, y, z, nx, ny, nz].every(Number.isFinite))
    seen.add(level)
    assert.ok(Math.abs(y - level * spacing) <= spacing * 0.5 + 1e-6)
    if (side) {
      assert.equal(ny, side)
      assert.ok(Math.abs(y - (level + side * 0.5) * spacing) < 1e-6)
    }
    const key = [level, x, y, z].join('/')
    const id = shared.get(key) ?? i
    shared.set(key, id)
    ids[i] = id
  }
  assert.deepEqual(
    [...seen].sort((a, b) => a - b),
    [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5],
  )
  const open = new Set<number>()
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i],
      b = indices[i % 3 === 2 ? i - 2 : i + 1]
    assert.equal(attributes[a * stride + 6], attributes[b * stride + 6])
    assert.notEqual(ids[a], ids[b])
    const edge = ids[a] * n + ids[b]
    assert.ok(!open.has(edge))
    if (!open.delete(ids[b] * n + ids[a])) open.add(edge)
  }
  assert.equal(open.size, 0)
  const v = volume(shell.positions, shell.faces, 3)
  assert.ok(v > 0)
  assert.ok(Math.abs(volume(attributes, indices, stride) - v) < v * 1e-6)
})

import { crystalPose, crystalPath } from '../shared/crystal.ts'
test('Le lien du cristal ne conserve que la matière, l’ouverture et les angles possibles', () => {
  const pose = crystalPose('empreinte.71.342.-53')!
  assert.deepEqual(pose, { finish: 2, opening: 71, yaw: 342, pitch: -53 })
  assert.equal(crystalPath(pose), '/?sculpture=empreinte.71.342.-53')
  assert.equal(crystalPath(crystalPose('cristal.100.0.0')!), '/?sculpture=cristal.100')
  assert.equal(crystalPath(crystalPose('nebuleuse.0')!), '/?sculpture=nebuleuse.0')
  assert.deepEqual(crystalPose('nebuleuse.73.198.-6'), { finish: 3, opening: 73, yaw: 198, pitch: -6 })
  for (const bad of [
    null,
    [],
    ['nacre.40'],
    'nacre',
    'verre.2',
    'nébuleuse.40',
    'nacre.101',
    'nacre.99.360.0',
    'cristal.78.13.-85',
    'cristal.80.30.62',
    'empreinte.43.67.30.autre',
    'nacre.12.est',
  ])
    assert.equal(crystalPose(bad), null)
})
