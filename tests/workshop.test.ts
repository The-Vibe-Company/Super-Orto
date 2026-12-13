import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  workshops,
  findWorkshop,
  exercisePath,
  exerciseTopic,
  initialProgress,
  workshopLink,
  restoreProgress,
} from '../src/lib/workshops.ts'
import type { PatientSummary } from '../shared/models.ts'

test('Les douze gestes utilisent des commandes distinctes et un dossier fictif explicite', () => {
  const people = [
    { firstName: 'Louise', id: 'personal', isExample: false },
    { firstName: 'Louise', id: 'old', isExample: true, archivedAt: '2026-01-01' },
    { firstName: 'Louise', id: 'demo', isExample: true },
  ] as PatientSummary[]
  assert.equal(new Set(workshops.flatMap((w) => w.steps.map((s) => s.target))).size, 12)
  for (const w of workshops) {
    assert.equal(findWorkshop(w.slug), w)
    assert.equal(workshopLink(w), '/demo?visite=' + w.slug)
    for (const s of w.steps) {
      assert.equal(exerciseTopic(s).slug, s.topic)
      const route = exercisePath(s, people)
      assert.match(route, /^\/app\//)
      assert.doesNotMatch(route, /personal|old|presentation/)
      if (w.slug === 'soins') {
        assert.match(route, /^\/app\/patients\/demo/)
        assert.equal(exercisePath(s, people.slice(0, 2)), '/app/patients')
      }
      if (s.topic === 'imagerie') assert.ok(route.endsWith('?onglet=documents'))
    }
  }
  assert.equal(findWorkshop('soins&nom=une-personne'), undefined)
  assert.equal(findWorkshop('autre'), undefined)
})

test('Un essai se reprend au même geste dans la même démo et écarte les données incompatibles', () => {
  const course = workshops[1]
  assert.deepEqual(initialProgress(course), { course, index: 0, done: [false, false, false, false] })
  const until = '2026-06-05T13:00:00Z'
  const done = [true, false, true, false]
  const valid = { slug: course.slug, until, index: 2, done }
  assert.deepEqual(restoreProgress(until, JSON.stringify({ ...valid, name: 'inconnu' })), {
    course,
    index: 2,
    done,
  })
  for (const patch of [
    { index: 4 },
    { index: 0.1 },
    { index: -1 },
    { done: [true] },
    { done: [true, false, 1, false] },
    { slug: 'extérieur' },
    { until: 'expired' },
  ]) {
    assert.equal(restoreProgress(until, JSON.stringify({ ...valid, ...patch })), null)
  }
  assert.equal(restoreProgress(undefined, JSON.stringify(valid)), null)
  for (const value of [null, '', '{}', 'garbage', 'null', '"foo"'])
    assert.equal(restoreProgress(until, value), null)
})
