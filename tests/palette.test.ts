import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OrthographicCamera, Scene } from 'three'
import { assembly } from '../src/attaches/assembly.ts'
import {
  apply,
  collectionOf,
  collections,
  decode,
  encode,
  initialStyle,
  linkFor,
  mix,
  pigments,
  positions,
} from '../src/attaches/palette.ts'
import { lightFields } from '../src/attaches/light.ts'
import { projectScene } from '../src/model/canvas/projection.ts'
import { diskSize } from '../src/model/canvas/lighting.ts'

test('Le lien reconnaît exactement la matière et douze choix parmi seize couleurs', () => {
  const base = initialStyle()
  assert.equal(encode(base), 'm4556679abcc1')
  for (const [index, c] of collections.entries())
    for (const finish of ['ceramic', 'metal'] as const) {
      const sample = { finish, bands: c.bands }
      assert.deepEqual(decode(encode(sample)), sample)
      assert.equal(collectionOf(sample), index)
    }
  for (const invalid of [
    '',
    'm123',
    'm123456789abg',
    'c123456789abc0',
    't123456789abc',
    'm123456789abc\n',
    'c123456789abc&x=3',
    null,
  ])
    assert.equal(decode(invalid), null)
  assert.throws(() => encode({ ...base, bands: [1, 3] }))
  assert.throws(() => encode({ ...base, bands: base.bands.with(2, 16) }))
  const extra = { ...base, patient: 'Jamais dans une URL', day: '2020-04-14' }
  assert.equal(linkFor(extra), '/couleurs?style=m4556679abcc1')
})
test('Les choix alternés, individuels ou communs sont réversibles sans mutation', () => {
  const base = initialStyle()
  const a = apply(base, 15, 'all', 0)
  assert.equal(encode(a), 'mffffffffffff')
  const b = apply(a, 0, 'even', 2)
  assert.equal(encode(b), 'mf0f0f0f0f0f0')
  const c = apply(b, 10, 'odd', 0)
  assert.equal(encode(c), 'ma0a0a0a0a0a0')
  const d = apply(c, 8, 'one', 6)
  assert.equal(encode(d), 'ma0a0a080a0a0')
  assert.deepEqual(base, initialStyle())
  for (const n of [0, 0.333, 0.555, 0.666, 0.9, 0.99999]) {
    const shuffled = mix(a, () => n)
    assert.notEqual(encode(shuffled), encode(a))
    assert.deepEqual(decode(encode(shuffled)), shuffled)
  }
})
test('Les reflets sont finis et utilisent la même résolution en WebGL et en Canvas', () => {
  const sheets = lightFields()
  assert.equal(Object.keys(sheets).length, 5)
  for (const sheet of Object.values(sheets)) {
    assert.equal(sheet.length, diskSize * diskSize * 4)
    assert(sheet.every((x) => Number.isFinite(x) && x >= 0))
  }
  assert.notDeepEqual(sheets.chrome, sheets.ceramic)
})
test('L’éclaté déplace trois couches indépendantes puis restitue le modèle original, fil compris', () => {
  const art = assembly()
  const scene = new Scene()
  scene.add(art.root)
  try {
    assert.deepEqual(
      art.anchors.map((a) => a.crown.userData.tooth),
      positions,
    )
    assert.equal(new Set(art.anchors.map((a) => a.band.material)).size, 12)
    const style = initialStyle()
    art.paint(style)
    const line = art.wire.geometry.getAttribute('position').array
    const saved = line.slice()
    const c = art.anchors[0].crown.geometry.getAttribute('color').array
    const initial = c.slice()
    const camera = new OrthographicCamera(-55, 55, 55, -55, 0.1, 250)
    camera.position.set(45, -28, 103)
    camera.lookAt(0, 0, 0)
    const project = projectScene()
    for (const t of [0.5, 1, 0.75]) {
      art.separate(t)
      for (const [i, a] of art.anchors.entries()) {
        assert(a.band.position.z > a.bracket.position.z && a.bracket.position.z > 0)
        assert.equal(a.band.material.color.getHexString(), pigments[style.bands[i]][1].slice(1))
      }
      assert.notDeepEqual(saved, line)
      assert.notDeepEqual(initial, c)
      const parts = project(scene, camera)
      assert.equal(parts.length, 40)
      assert(parts.every((part) => part.vertices.every(Number.isFinite)))
    }
    art.separate(0)
    assert.deepEqual(saved, line)
    assert.deepEqual(initial, c)
    art.paint({ ...style, finish: 'ceramic' })
    assert(art.anchors.every((a) => a.bracket.material.name === 'ceramic'))
    assert.equal(art.wire.material.name, 'chrome')
  } finally {
    art.dispose()
  }
})
