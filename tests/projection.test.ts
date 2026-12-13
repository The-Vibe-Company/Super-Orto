import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { topics } from '../shared/guide.ts'
import { rooms } from '../src/maquette/places.ts'
import { findSlide, sequence, seconds, roomSlide, turn } from '../src/salon/sequence.ts'

test('Le parcours projeté réunit tous les modules publics, chaque pièce et une seule invitation', () => {
  assert.equal(sequence.length, 7 + rooms.length + topics.length)
  assert.deepEqual(
    sequence.slice(-4).map((scene) => scene.id),
    ['telephone', 'galerie', 'cristal', 'invitation'],
  )
  assert.equal(new Set(sequence.map((s) => s.id)).size, sequence.length)
  assert.deepEqual(
    sequence
      .filter((s) => s.kind === 'software')
      .map((s) => s.topic.slug)
      .sort(),
    topics.map((t) => t.slug).sort(),
  )
  for (const [i, s] of sequence.entries()) {
    assert.equal(findSlide(s.id), i)
    assert.match(s.id, /^[a-z-]+$/)
    assert.ok(seconds(s) >= 5)
    assert.equal(turn(turn(i, 1), -1), i)
    if (s.kind === 'software') {
      assert.ok(existsSync('public/visite/' + s.topic.slug + '.webp'))
      assert.ok(existsSync('public/visite/' + s.topic.slug + '-mobile.webp'))
    }
  }
  for (const room of rooms) {
    const step = roomSlide(room.slug)
    assert.equal(sequence[step].name, room.label)
    assert.deepEqual(
      sequence.slice(step + 1, step + 1 + room.actions.length).map((s) => s.id),
      room.actions.map(([slug]) => slug),
    )
  }
  assert.equal(sequence[turn(0, -1)].kind, 'end')
  assert.equal(turn(sequence.length - 1, 1), 0)
  assert.equal(findSlide('patient/123?nom=Alice'), 0)
  assert.equal(findSlide('https://example.com'), 0)
})
