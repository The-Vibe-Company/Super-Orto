import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coverageSchema, reminder } from '../shared/coverage.ts'
test('Repères de suivi administratif, sans modification de statut', () => {
  const base = {
    patientId: 'c76f429c-5f5e-46ae-baac-139f112b6bf3',
    form: 'S3150',
    kind: 'Première demande',
    period: 'Essai',
    state: 'sent',
    sent: '2024-12-20',
  }
  const sent = coverageSchema.parse(base)
  assert.equal(reminder(sent), '2025-01-04')
  assert.equal(sent.state, 'sent')
  const accepted = coverageSchema.parse({ ...base, state: 'approved', decision: '2025-01-31' })
  assert.equal(reminder(accepted), '2025-07-31')
  assert.equal(reminder({ ...accepted, review: '2025-05-01' }), '2025-05-01')
  assert.equal(reminder({ ...accepted, state: 'closed' }), '')
  assert.equal(
    coverageSchema.safeParse({ ...base, state: 'approved', decision: '2024-01-01' }).success,
    false,
  )
  assert.equal(coverageSchema.safeParse({ ...base, state: 'approved' }).success, false)
})
