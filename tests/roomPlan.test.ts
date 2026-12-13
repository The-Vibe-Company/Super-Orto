import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicSettingsSchema } from '../shared/models.ts'
import type { Visit } from '../shared/planning.ts'
import { chairPlan } from '../src/lib/roomPlan.ts'

const day = '2026-03-16'
const settings = clinicSettingsSchema.parse({})
const epoch = Date.parse('2026-03-16T09:00:00Z')
const stamp = (seconds: number) => new Date(epoch + seconds * 1000).toISOString()
const row = (id: string, fields: Partial<Visit> = {}): Visit => ({
  id,
  version: 1,
  patientId: id,
  practitionerId: null,
  day,
  minute: 590,
  length: 20,
  chair: 1,
  kind: 'Contrôle',
  remark: '',
  status: 'scheduled',
  arrivedAt: null,
  startedAt: null,
  endedAt: null,
  ...fields,
})
test('Le plan sépare séance, appel en cours, attente par arrivée et rendez-vous à venir', () => {
  const rows = [
    row('plus tard', { minute: 800, status: 'confirmed' }),
    row('arrivée tardive', { minute: 530, status: 'waiting', arrivedAt: stamp(-320) }),
    row('patient appelé', {
      minute: 550,
      status: 'waiting',
      arrivedAt: stamp(-1100),
      calledAt: stamp(-179),
    }),
    row('plus tôt', { minute: 750 }),
    row('déjà en salle', { minute: 570, status: 'waiting', arrivedAt: stamp(-550) }),
    row('séance', { chair: 2, status: 'seated', startedAt: stamp(-350) }),
    row('terminé', { status: 'done' }),
    row('manqué', { status: 'missed' }),
    row('annulé', { status: 'cancelled' }),
    row('autre jour', { day: '2026-03-17' }),
  ]
  const [one, two] = chairPlan(settings, rows, day, 600, epoch)
  assert.equal(one.active?.id, 'patient appelé')
  assert.deepEqual(
    one.waiting.map((v) => v.id),
    ['déjà en salle', 'arrivée tardive'],
  )
  assert.deepEqual(
    one.expected.map((v) => v.id),
    ['plus tôt', 'plus tard'],
  )
  assert.equal(two.active?.id, 'séance')
  assert.deepEqual(two.expected, [])
  const [after] = chairPlan(settings, rows, day, 600, epoch + 1000)
  assert.equal(after.active, undefined)
  assert.deepEqual(
    after.waiting.map((v) => v.id),
    ['patient appelé', 'déjà en salle', 'arrivée tardive'],
  )
})
test('Le plan respecte les plages bloquées, les fermetures et les changements du nombre de fauteuils', () => {
  const block = row('bloqué', { patientId: null, kind: 'Indisponibilité', minute: 600, chair: 2 })
  const late = row('ancien fauteuil', { chair: 5, minute: 900 })
  const rows = [block, late, row('clôturé', { chair: 6, status: 'done' })]
  const live = chairPlan(settings, rows, day, 600, epoch)
  assert.deepEqual(
    live.map((c) => c.chair),
    [1, 2, 5],
  )
  assert.equal(live[1].blocked, block)
  assert.equal(live[1].expected.length, 0)
  assert.equal(live[0].open, true)
  assert.equal(live[2].open, false)
  assert.deepEqual(live[2].expected, [late])
  for (const minute of [599, 620])
    assert.equal(chairPlan(settings, rows, day, minute, epoch)[1].blocked, undefined)
  assert.equal(chairPlan(settings, [], day, 360, epoch)[0].open, false)
  assert.equal(chairPlan(settings, [], '2026-03-15', 600, epoch)[0].open, false)
  for (const chairs of [1, 2, 3, 4, 5, 6])
    assert.equal(chairPlan({ ...settings, chairs }, [], day, 600, epoch).length, chairs)
})
