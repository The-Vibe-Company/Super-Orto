import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drawingSchema, type Mark } from '../shared/annotations.ts'
import { angleAt, readings, segment } from '../shared/geometry.ts'

const arrow: Mark = {
  kind: 'distance',
  caption: '',
  color: 'Bleu',
  width: 1,
  points: [
    [1000, 1000],
    [6000, 1000],
  ],
}
const scale: Mark = {
  ...arrow,
  kind: 'scale',
  millimeters: 15,
  points: [
    [4000, 1000],
    [4000, 6000],
  ],
}
const corner: Mark = {
  ...arrow,
  kind: 'angle',
  points: [
    [1000, 5000],
    [5000, 5000],
    [1000, 1000],
  ],
}

test('Mesures sur une grille rectangulaire, indépendamment de la résolution affichée', () => {
  assert.equal(segment([0, 0], [10000, 10000], 300, 400), 500)
  assert.equal(angleAt([0, 0], [0, 1000], [1000, 1000], 400, 500), 90)
  assert.equal(angleAt([0, 0], [0, 0], [1000, 1000], 400, 500), null)
  assert.equal(readings([arrow], 1600, 800)[0].label, '800 px')
  const [a, b, c] = readings([scale, arrow, corner], 1600, 800)
  assert.equal(a.label, 'Réf. 15 mm')
  assert.equal(b.label, '30 mm')
  assert.equal(c.label, '26,57°')
  assert.deepEqual(readings([scale, arrow, corner], 400, 200), [a, b, c])
  assert.equal(readings([corner], 600, 600)[0].value, 45)
  assert.equal(readings([arrow, scale], 200, 200)[0].value, 15)
})
test('Une seule référence positive et des points successifs distincts', () => {
  const valid = (marks: Mark[]) => drawingSchema.safeParse({ title: 'Photo', notes: '', marks }).success
  assert.ok(valid([scale, arrow, corner]))
  assert.ok(!valid([scale, scale]))
  assert.ok(!valid([{ ...scale, millimeters: 0 }]))
  assert.ok(!valid([{ ...arrow, millimeters: 1 }]))
  assert.ok(
    !valid([
      {
        ...corner,
        points: [
          [1000, 1000],
          [1000, 1000],
          [0, 0],
        ],
      },
    ]),
  )
  assert.ok(
    !valid([
      {
        ...corner,
        points: [
          [1000, 1000],
          [0, 0],
        ],
      },
    ]),
  )
})
