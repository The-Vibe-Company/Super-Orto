import { test } from 'node:test'
import assert from 'node:assert/strict'
import { offeredSlots, portalSchema, applicantSchema, effectiveState } from '../shared/booking.ts'
import { clinicSettingsSchema } from '../shared/models.ts'
const portal = portalSchema.parse({
  label: 'Exemple',
  length: 45,
  chair: 1,
  practitionerId: 'owner',
  delay: 1,
  horizon: 7,
  weekdays: [1, 5, 7],
  window: 'day',
})
const office = clinicSettingsSchema.parse({})
test('Les créneaux proposés excluent les pauses, fermetures et disponibilités déjà prises', () => {
  const day = '2026-03-30'
  const slots = offeredSlots(portal, office, [{ day, minute: 565, length: 95 }], '2026-03-27')
  assert.ok(slots.length > 0)
  assert.deepEqual([...new Set(slots.map((s) => s.day))], [day, '2026-04-03'])
  assert.ok(slots.every((s) => s.day !== day || s.minute >= 660))
  assert.ok(slots.every((s) => s.minute >= 840 || s.minute + s.length <= 720))
  assert.equal(offeredSlots({ ...portal, chair: 3 }, office, [], '2026-03-27').length, 0)
  assert.ok(
    offeredSlots({ ...portal, window: 'late' }, office, [], '2026-03-27').every((s) => s.minute >= 960),
  )
})
test('Le parcours public limite les données à un contact de démonstration', () => {
  const p = { firstName: 'Eléa', lastName: 'Exemple', email: 'elea@example.com' }
  assert.equal(applicantSchema.safeParse(p).success, true)
  assert.equal(applicantSchema.safeParse({ ...p, email: 'elea@cabinet.fr' }).success, false)
  assert.equal(applicantSchema.safeParse({ ...p, note: 'texte' }).success, false)
  assert.equal(
    effectiveState({ state: 'pending', day: '2026-05-04', minute: 600 }, '2026-05-04', 600),
    'expired',
  )
  assert.equal(
    effectiveState({ state: 'approved', day: '2026-05-04', minute: 600 }, '2026-05-05', 720),
    'approved',
  )
})
test('Le visuel choisi fait partie du catalogue public. Les publications antérieures restent valides.', () => {
  assert.equal(portal.cover, undefined)
  for (const cover of ['accueil', 'cristal', 'nacre', 'empreinte', 'nebuleuse'])
    assert.equal(portalSchema.parse({ ...portal, cover }).cover, cover)
  assert.equal(portalSchema.safeParse({ ...portal, cover: 'ma propre image' }).success, false)
})
