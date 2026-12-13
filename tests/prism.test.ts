import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sculpture } from '../src/prism/sculpture.ts'
import { smile, signatureVolume } from '../src/prism/smile.ts'
import { launchPoints, rootEnds } from '../src/prism/anchors.ts'
import { universe } from '../src/prism/nebula.ts'

test('La galaxie est reproductible et concentre la lumière au centre du volume', () => {
  const { gas, res, depth } = universe(72, 20)
  assert.equal(gas.length, res * res * depth * 4)
  assert.deepEqual(gas, universe(res, depth).gas)
  const at = (x: number, y: number, z: number) => (x + (y + z * res) * res) * 4
  const core = at(Math.floor(res / 2), Math.floor(res / 2), Math.floor(depth / 2))
  assert.ok(gas[core] > 120 && gas[core + 1] > 86)
  assert.ok(gas[core] > gas[at(36, 36, 0)] + 110)
  assert.ok(gas.some((v, i) => i % 4 === 3 && v > 150))
  assert.ok(gas.every((v, i) => i >= 4 || v === 0))
})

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
  for (const name of [
    'cristal',
    'cristal-mini',
    'nacre',
    'empreinte',
    'nebuleuse',
    'nebuleuse-mini',
    'sourire',
    'sourire-nacre',
    'sourire-empreinte',
    'sourire-nebuleuse',
  ]) {
    const { channels } = await sharp('public/' + name + '.webp')
      .resize(240)
      .stats()
    assert.equal(channels.length, 4)
    const [, green, blue, alpha] = channels
    assert.ok(alpha.min === 0 && alpha.max === 255, name)
    assert.ok(blue.mean > alpha.mean * 0.48 && green.mean > alpha.mean * 0.34, name)
  }
})

test('Les deux rubans suivent les racines projetées y compris après un demi-tour et un changement de taille', () => {
  const tips = rootEnds(sculpture().positions)
  assert.ok(tips.flat().every(Number.isFinite))
  assert.ok(tips[0][0] < -0.3 && tips[1][0] > 0.3)
  assert.ok(tips.every(([, y]) => y < -1.05))
  const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  const half = [-1, 0, 0, 0, 1, 0, 0, 0, -1]
  const normal = launchPoints(tips, identity, 800, 1)
  const back = launchPoints(tips, half, 800, 1)
  for (const [left, right] of [normal, back]) {
    assert.ok(left[0] < 0 && right[0] > 0 && left[1] > 0 && right[1] > 0)
  }
  assert.ok(Math.abs((back[0][0] * (6.8 + tips[1][2])) / (800 * 1.965) + tips[1][0]) < 1e-6)
  assert.deepEqual(
    launchPoints(tips, identity, 400, 0.5),
    normal.map((p) => p.map((c) => c / 4)),
  )
})

test('Les deux arcs de la signature gardent leur surface et leurs normales avec le volume réduit', () => {
  const full = sculpture(smile)
  const tight = sculpture(smile, signatureVolume)
  assert.ok(tight.field.length * 6 < full.field.length)
  assert.deepEqual(tight.faces, full.faces)
  assert.deepEqual(tight.positions, full.positions)
  assert.deepEqual(tight.normals, full.normals)
})
