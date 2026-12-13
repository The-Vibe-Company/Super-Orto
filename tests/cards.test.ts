import { test } from 'node:test'
import assert from 'node:assert/strict'
import { finishes } from '../shared/crystal.ts'
import { collection, invitationPath } from '../shared/invitation.ts'
import { profile } from '../src/cartes/profile.ts'
import sharp from 'sharp'

test('Une invitation ne reprend que son édition et la face choisie', async () => {
  for (const edition of finishes) {
    for (const back of [false, true]) {
      const addr = new URL(invitationPath(edition, back), 'https://example.com')
      assert.equal(addr.pathname, '/carte')
      assert.deepEqual(collection(addr.search), { edition, back })
    }
    const image = await sharp('public/cartes/' + edition + '.jpg').metadata()
    assert.deepEqual([image.width, image.height], [1200, 630])
  }
  assert.deepEqual(collection('?matiere=inconnue&lien=confidentiel&face=2'), {
    edition: 'cristal',
    back: false,
  })
  assert.deepEqual(collection('?matiere=nacre&href=externe&face=dos&label=nom'), {
    edition: 'nacre',
    back: true,
  })
})

test('La carte mesure 85 × 55 mm. Les deux faces rejoignent le biseau sans trou ni pli inversé.', () => {
  const { vertices: v, indices: t } = profile()
  const xyz = [[], [], []] as number[][]
  const edges = new Map<string, number>()
  const keys: string[] = []
  for (let i = 0; i < v.length; i += 7) {
    for (let k = 0; k < 3; k++) xyz[k].push(v[i + k])
    const p = Array.from(v.slice(i, i + 3))
      .map((x) => Math.round(x * 1e4))
      .join(',')
    keys.push(p)
    assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 1e-6)
  }
  assert.deepEqual(
    xyz.map((xs) => Math.round((Math.max(...xs) - Math.min(...xs)) * 100)),
    [8500, 5500, 136],
  )
  const vector = (i: number, j: number) => [0, 1, 2].map((n) => v[7 * j + n] - v[7 * i + n])
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = t.subarray(i, i + 3)
    const [x, y, z] = vector(a, b),
      [u, w, s] = vector(a, c)
    const n = [y * s - z * w, z * u - x * s, x * w - y * u]
    for (const [j, k] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const edge = keys[j] + '>' + keys[k]
      edges.set(edge, (edges.get(edge) ?? 0) + 1)
      assert.ok(n.reduce((a, b, i) => a + b * v[7 * j + 3 + i], 0) > 0)
    }
  }
  for (const [key, count] of edges) {
    assert.equal(count, 1)
    assert.equal(edges.get(key.split('>').reverse().join('>')), 1)
  }
})
