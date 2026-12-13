import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { topics } from '../shared/guide.ts'
import { unpack } from '../src/maquette/unpack.ts'
import { camera, approach, orbit, overview, type Point } from '../src/maquette/camera.ts'
import { rooms, address, arrival, frame, poster } from '../src/maquette/places.ts'
import { preview, spaces } from '../shared/azur.ts'
import sharp from 'sharp'

test('Chaque pièce et la miniature ont deux vignettes de partage, sans donnée de visite', async () => {
  const pictures = new Set<string>()
  assert.deepEqual(
    Object.keys(spaces),
    rooms.map((r) => r.slug),
  )
  for (const place of ['plan' as const, ...rooms.map((r) => r.slug)]) {
    for (const evening of [false, true]) {
      for (const mini of place === 'plan' ? [false, true] : [false]) {
        const { image, title, alt } = preview({ place, evening }, mini)
        const info = await sharp('public' + image).metadata()
        assert.deepEqual([info.width, info.height, info.format], [1200, 630, 'jpeg'])
        assert.ok(info.size === undefined || info.size < 190000)
        assert.equal(title.endsWith(' · Soir'), evening)
        assert.equal(alt.endsWith('au coucher du soleil.'), evening)
        pictures.add(image)
      }
    }
  }
  assert.equal(pictures.size, 12)
  assert.deepEqual(
    preview(arrival('?piece=toString&heure=non')),
    preview({ place: 'plan', evening: false }),
  )
  assert.deepEqual(
    preview(arrival('?piece=soins&heure=soir&texte=confidentiel'), true),
    preview({ place: 'plan', evening: true }, true),
  )
})

test('Le plan ouvre chacun des parcours une seule fois et ne partage que la pièce et la lumière', () => {
  const keys = rooms.flatMap((r) => r.actions.map((a) => a[0]))
  assert.deepEqual(keys.sort(), topics.map((t) => t.slug).sort())
  for (const place of ['plan' as const, ...rooms.map((r) => r.slug)])
    for (const evening of [false, true]) {
      const choice = { place, evening }
      assert.deepEqual(arrival(new URL(address(choice), 'https://example.com').search), choice)
      assert.ok(existsSync('public' + poster(choice)))
    }
  assert.equal(address(arrival('?piece=agenda&heure=jour&patient=Jean')), '/cabinet-3d')
  assert.equal(address(arrival('?piece=soins&heure=soir&ref=17')), '/cabinet-3d?piece=soins&heure=soir')
})

test('Maquette du cabinet · mailles, matières, intensités et coordonnées après décompression', () => {
  const bytes = readFileSync('src/maquette/azur.pack')
  assert.ok(bytes.byteLength < 840000)
  const { attributes, indices, opaque } = unpack(bytes)
  assert.ok(opaque > 180000 && opaque < indices.length)
  assert.equal(opaque % 3, 0)
  const data = new DataView(attributes.buffer)
  let varied = 0,
    unlit = 0
  const zones = new Set<number>(),
    shaders = new Set<number>()
  for (let i = 0; i < attributes.length; i += 18) {
    const x = data.getInt16(i, true) / 4096,
      y = data.getInt16(i + 2, true) / 4096,
      z = data.getInt16(i + 4, true) / 4096
    assert.ok(Math.abs(x) < 6 && y > -0.55 && y < 3.31 && Math.abs(z) < 4.5)
    const norm = Math.hypot(data.getInt8(i + 6), data.getInt8(i + 7), data.getInt8(i + 8))
    if (norm < 126 || norm > 128) unlit++
    zones.add(attributes[i + 10])
    shaders.add(attributes[i + 9])
    if (attributes[i + 12] !== attributes[i + 15]) varied++
  }
  assert.ok(unlit < (attributes.length / 18) * 0.02)
  assert.ok(varied > (attributes.length / 18) * 0.61)
  assert.deepEqual([...zones].sort(), [0, 1, 2, 3, 4, 5, 6])
  assert.ok(shaders.has(9) && shaders.has(18))
  assert.ok(indices.every((i) => i < attributes.length / 18))
  for (let i = opaque; i < indices.length; i++)
    assert.ok([8, 9, 18].includes(attributes[indices[i] * 18 + 9]))
  assert.throws(() => unpack(bytes.subarray(0, bytes.length - 260)))
})
test('Les repères restent distincts et tout le plateau reste visible aux limites de l’orbite', () => {
  for (let i = -1; i < 60; i++)
    for (let j = -1; j < 48; j++) {
      const current = orbit(overview, i * 0.028 - overview.yaw, j * 0.031 - overview.altitude, true)
      const { project } = camera(current, 280, 207.76)
      const pins = rooms.map((r) => project([...r.pin]))
      for (const [k, p] of pins.entries()) {
        assert.ok(p.x > 19 && p.x < 261 && p.y > 19 && p.y < 188)
        for (const q of pins.slice(k + 1))
          assert.ok(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) >= 40)
      }
      for (const x of [-5.91, 5.91])
        for (const z of [-4.45, 4.45])
          for (const y of [-0.51, 3.166]) {
            const { x: u, y: v } = project([x, y, z] as Point)
            assert.ok(u > 0 && u < 280 && v > 0 && v < 207.76)
          }
    }
  for (const r of rooms) {
    const goal = frame({ place: r.slug, evening: true })
    assert.deepEqual(approach(overview, goal, 1), goal)
    assert.deepEqual(approach(overview, goal, 0), overview)
    assert.equal(approach(overview, goal, 0.5).light, 0.5)
  }
})
