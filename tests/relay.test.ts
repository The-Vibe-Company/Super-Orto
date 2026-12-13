import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextScene, startScene, relayActions, type RelayAction } from '../shared/relay.ts'
import { phoneMesh } from '../src/relay/casing.ts'

test('Le téléphone et la réception avancent chacun leur partie du rendez-vous', () => {
  let scene = startScene()
  const play = (action: RelayAction, side: 'desk' | 'family') => {
    assert.equal(nextScene(scene, action, side === 'desk' ? 'family' : 'desk'), undefined)
    const previous = structuredClone(scene)
    const other = scene.child ? 0 : 1
    const fresh = nextScene(scene, action, side)
    assert.ok(fresh)
    assert.deepEqual(scene, previous)
    assert.equal(fresh.visits[other], previous.visits[other])
    assert.deepEqual(fresh, nextScene(scene, action, 'both'))
    assert.equal(nextScene(fresh, action, side), undefined)
    scene = fresh
  }
  for (const action of ['arrive', 'advance', 'call', 'early', 'late'] as const)
    assert.equal(nextScene(scene, action, 'both'), undefined)
  play('confirm', 'family')
  play('advance', 'desk')
  play('arrive', 'family')
  scene = nextScene(scene, 'zoe', 'family')!
  assert.equal(nextScene(scene, 'confirm', 'both'), undefined)
  play('late', 'family')
  assert.equal(scene.slot, 1)
  assert.equal(nextScene(scene, 'early', 'family'), undefined)
  play('advance', 'desk')
  play('arrive', 'family')
  play('call', 'desk')
  scene = nextScene(scene, 'jade', 'desk')!
  play('call', 'desk')
  assert.deepEqual(scene.visits, ['called', 'called'])
  for (const action of relayActions)
    if (!['restart', 'jade', 'zoe'].includes(action))
      assert.equal(nextScene(scene, action, 'both'), undefined)
  assert.equal(nextScene(scene, 'restart', 'family'), undefined)
  assert.deepEqual(nextScene(scene, 'restart', 'desk'), startScene())
})

test('Les deux faces et les boutons du téléphone forment un volume régulier et indexable', () => {
  const { points, indices } = phoneMesh()
  const count = points.length / 7
  assert.ok(count < 65536)
  assert.ok(points.every(Number.isFinite))
  assert.ok(indices.every((index) => index < count))
  assert.equal(indices.length % 3, 0)
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i += 7) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], points[i + k])
      max[k] = Math.max(max[k], points[i + k])
    }
    assert.ok(Math.abs(Math.hypot(points[i + 3], points[i + 4], points[i + 5]) - 1) < 1e-5)
  }
  assert.ok(min[0] < -137 && max[0] > 137)
  assert.ok(min[1] <= -269 && max[1] >= 269)
  assert.ok(min[2] < -33 && max[2] > 17)
})
