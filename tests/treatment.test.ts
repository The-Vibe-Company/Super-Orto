import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  careSchema,
  scheduledMilestones,
  validateCare,
  distributed,
  canAdvance,
  type Treatment,
  type CareItem,
} from '../shared/treatment.ts'

const p: Treatment = {
  appliance: 'Aligneurs',
  stage: 'active',
  total: 14,
  step: 8,
  startDate: '',
  endDate: '',
  nextCheck: '',
}
test('Calendrier du parcours · le nombre de jours est conservé au changement d’heure', () => {
  const planned = careSchema.parse({
    kind: 'milestone',
    title: 'Point',
    count: 3,
    interval: 7,
    day: '2026-03-22',
    step: 12,
    version: 1,
  })
  assert.equal(planned.kind, 'milestone')
  if (planned.kind !== 'milestone') throw new Error('inattendu')
  assert.deepEqual(scheduledMilestones(planned), [
    { step: 12, day: '2026-03-22' },
    { step: 13, day: '2026-03-29' },
    { step: 14, day: '2026-04-05' },
  ])
  assert.equal(validateCare(planned, p), '')
  assert.ok(validateCare({ ...planned, count: 4 }, p))
  assert.equal(careSchema.safeParse({ ...planned, interval: 0 }).success, false)
  assert.ok(validateCare({ ...planned, day: '2100-12-31' }, p))
})
test('Les remises sont dédoublonnées séparément pour les deux arcades', () => {
  const lot = { arch: 'Haut', first: 7, last: 9, appliance: 'Aligneurs', kind: 'delivery', total: 14 }
  const items = [
    lot,
    { ...lot, first: 9, last: 10 },
    { ...lot, first: 1, last: 3, arch: 'Haut et bas' },
    { ...lot, first: 11, last: 14, arch: 'Bas', withdrawnAt: '2026-01-03' },
  ] as CareItem[]
  const { upper, lower } = distributed(items, p)
  assert.equal(upper.size, 7)
  assert.equal(lower.size, 3)
  assert.equal(lower.has(11), false)
  assert.equal(distributed(items, { ...p, appliance: 'Multi-attaches' }).upper.size, 0)
})
test('Une étape du calendrier ne peut faire reculer le traitement ou modifier une autre série', () => {
  const item = { kind: 'milestone', step: 9, total: 14, appliance: 'Aligneurs' } as CareItem
  assert.ok(canAdvance(item, p))
  assert.equal(canAdvance(item, { ...p, step: 10 }), false)
  assert.equal(canAdvance(item, { ...p, total: 20 }), false)
  assert.equal(canAdvance(item, { ...p, appliance: 'Autre' }), false)
})
