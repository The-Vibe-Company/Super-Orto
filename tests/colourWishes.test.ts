import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  acceptsColour,
  localColour,
  colourInviteSchema,
  colourReplySchema,
  colourState,
  type ColourWish,
} from '../shared/colours.ts'
import { currentGuide, guidesFor } from '../src/lib/guidebook.ts'

test('Une invitation reste accessible en salle d’attente et prend fin au fauteuil', () => {
  const day = '2026-02-14'
  const slot = { day, minute: 590, status: 'scheduled' as const }
  assert.ok(acceptsColour(slot, day, 589))
  assert.equal(acceptsColour(slot, day, 590), false)
  assert.ok(acceptsColour({ ...slot, status: 'waiting' }, day, 612))
  assert.equal(acceptsColour({ ...slot, status: 'waiting' }, '2026-02-15', 610), false)
  assert.equal(acceptsColour({ ...slot, status: 'seated' }, day, 550), false)
  assert.ok(localColour({ ...slot, status: 'seated' }, day))
  assert.equal(localColour({ ...slot, status: 'done' }, day), false)
  const item = { day, reason: null, style: null, reviewedAt: null } as ColourWish
  assert.equal(colourState(item, day), 'invited')
  const answer = { ...item, style: 'm0123456789ab' }
  assert.equal(colourState(answer, day), 'answer')
  assert.equal(colourState({ ...answer, reviewedAt: day }, day), 'seen')
  assert.equal(colourState(answer, '2026-02-15'), 'history')
  assert.equal(colourState({ ...answer, reason: 'changed' }, day), 'history')
})
test('Les choix du cabinet et de la famille sont séparés et limités aux douze positions de l’illustration', () => {
  const style = 'c0123456789ab'
  const reference = { visitVersion: 2, patientId: randomUUID() }
  const request = { ...reference, action: 'ask', linkId: randomUUID() }
  const reply = { id: randomUUID(), version: 1, key: 'a'.repeat(43), style }
  assert.ok(colourInviteSchema.safeParse(request).success)
  assert.ok(colourInviteSchema.safeParse({ ...reference, action: 'keep', style }).success)
  assert.equal(colourInviteSchema.safeParse({ ...request, style }).success, false)
  assert.equal(
    colourInviteSchema.safeParse({ ...reference, action: 'keep', linkId: randomUUID(), style }).success,
    false,
  )
  assert.ok(colourReplySchema.safeParse(reply).success)
  assert.equal(colourReplySchema.safeParse({ ...reply, ...reference }).success, false)
  for (const value of [
    style + '0',
    'x0123456789ab',
    style.slice(1),
    style.toUpperCase(),
    style + '\n',
    'commentaire',
  ])
    assert.equal(colourReplySchema.safeParse({ ...reply, style: value }).success, false)
})
test('Les deux ateliers ont une aide distincte. La collecte est réservée aux praticiens.', () => {
  const query = new URLSearchParams('vue=couleurs')
  for (const role of ['owner', 'practitioner'] as const) {
    const list = guidesFor(role, false)
    assert.equal(currentGuide(list, '/app/familles', query).id, 'palettes')
    assert.equal(
      currentGuide(
        list,
        '/app/patients/' + randomUUID(),
        new URLSearchParams('onglet=famille&vue=couleurs'),
      ).id,
      'palettes',
    )
    assert.ok(list.some((item) => item.id === 'couleurs'))
  }
  assert.equal(
    guidesFor('assistant', false).some((g) => g.id === 'palettes'),
    false,
  )
})
