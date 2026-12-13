import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  collection,
  backToGallery,
  pathFor,
  selection,
  distance,
  orbit,
  layout,
  wrap,
} from '../src/galerie/collection.ts'

test('Une adresse par objet et par transformation, sans contexte de cabinet', () => {
  const links = new Set()
  for (const [at, item] of collection.entries())
    for (const other of [false, true]) {
      const link = pathFor({ at, other })
      const url = new URL(link, 'https://example.com')
      assert.deepEqual(selection(url.search), { at, other })
      assert.equal(url.searchParams.get('objet'), item.key)
      assert.equal(url.searchParams.get('vue'), other ? item.option : null)
      assert.equal(backToGallery({ gallery: link }), link)
      links.add(link)
    }
  assert.equal(links.size, 10)
  assert.deepEqual(selection('?objet=cabinet&vue=sourire'), { at: 0, other: false })
  assert.deepEqual(selection('?objet=inconnu&vue=soir'), { at: 0, other: false })
  for (const gallery of [
    null,
    {},
    ['/galerie?objet=cabinet'],
    '/app',
    '//example.org/galerie?objet=cabinet',
    '/galerie?objet=cabinet&vue=pose',
    '/galerie?objet=couleurs&nom=exemple',
    '/galerie?objet=cabinet#fiche',
    '/galerie?objet=cabinet&objet=aligneur',
  ])
    assert.equal(backToGallery({ gallery }), undefined)
})
test('Le carrousel traverse l’origine par le chemin le plus court', () => {
  assert.equal(wrap(-1), 4)
  assert.equal(distance(0, 4), -1)
  assert.equal(distance(4, 0), 1)
  for (let tick = -33; tick <= 83; tick++) {
    const from = tick / 8
    for (let target = 0; target < collection.length; target++) {
      const delta = distance(from, target)
      assert.ok(Math.abs(delta) <= 2.5)
      assert.equal(wrap(from + delta), target)
      assert.equal(distance(from + 5, target), delta)
    }
  }
})
test('Les zones tactiles et les bulles restent alignées quelle que soit la résolution du canevas', () => {
  for (const w of [288, 320, 390, 540, 768, 960, 1112, 1440, 1980, 2560])
    for (const h of [212, 360, 540, 769, 1200]) {
      const frame = layout(w, h)
      const left = orbit(frame, -1)
      const centre = orbit(frame, 0)
      const x = frame.cx - frame.shift
      const arrow = Math.max(43, Math.min(w * 0.039, 64)) / 2
      assert.equal(centre.x, frame.cx)
      assert.equal(centre.y, frame.cy)
      assert.equal(orbit(frame, 2).opacity, 0)
      assert.ok(x - arrow > left.x + left.r)
      assert.ok(x + arrow < centre.x - centre.r)
      assert.ok(x > arrow)
      for (const ratio of [0.56, 1, 1.34, 2, 2.4]) {
        const physical = layout(w * ratio, h * ratio, ratio)
        const drawn = orbit(physical, -1)
        assert.ok(Math.abs(drawn.x / ratio - left.x) < 1e-5)
        assert.ok(Math.abs(physical.shift / ratio - frame.shift) < 1e-5)
        assert.ok(Math.abs(drawn.r / ratio - left.r) < 1e-5)
      }
    }
})
