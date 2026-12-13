import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collection, stars } from '../src/immersion/shapes.ts'
import { readSelection, linkFor } from '../src/immersion/link.ts'

test('Les trois constellations conservent leurs points, leurs normales et leur silhouette à densité réduite', () => {
  const models = collection()
  assert.equal(models.length, 3)
  for (const cloud of models) {
    assert.equal(cloud.length, 6 * stars)
    assert.ok(cloud.every(Number.isFinite))
    const limits = (n: number) => {
      let left = Infinity,
        top = -Infinity,
        right = -Infinity,
        bottom = Infinity
      for (let i = 0; i < n * 6; i += 6) {
        const [x, y, z, dx, dy, dz] = cloud.subarray(i, i + 6)
        assert.ok(Math.hypot(x, y, z) < 1.9)
        assert.ok(Math.abs(Math.hypot(dx, dy, dz) - 1) < 1e-5)
        left = Math.min(x, left)
        right = Math.max(x, right)
        top = Math.max(y, top)
        bottom = Math.min(y, bottom)
      }
      return [left, right, top, bottom]
    }
    const a = limits(stars),
      b = limits(stars / 2)
    for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 0.034)
  }
  assert.notDeepEqual(models[0].subarray(0, 6), models[1].subarray(0, 6))
  assert.notDeepEqual(models[0].subarray(0, 6), models[2].subarray(0, 6))
})

test('Un lien d’immersion ne transporte que les cinq valeurs numériques de la scène', () => {
  const pose = { progress: 1.75, yaw: -2.138, pitch: 0.688, palette: 1, time: 625.18 }
  const link = linkFor(pose)
  assert.equal(link, '/immersion?vue=1750.-2138.688.1.62518')
  assert.deepEqual(readSelection(link.split('?')[1]), pose)
  for (const param of [
    '2001.0.0.0.0',
    '0.6285.0.2.0',
    '0.0.-1511.0.9',
    '0.0.0.3.8',
    '0.0.2.0.8.9',
    'https://example.com',
    '-2.0.0.0.0',
    '0.0.0.0.NaN',
  ]) {
    assert.equal(readSelection('?vue=' + param), undefined)
  }
  const time = linkFor({ ...pose, yaw: 1100, time: 1000003 })
  assert.equal(readSelection(time.split('?')[1])?.time, 3)
})
