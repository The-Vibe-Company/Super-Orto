import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accepts, examples, formSchema, invalidAnswer } from '../shared/forms.ts'

test('Les questionnaires contrôlent les choix, les doublons et les réponses obligatoires', () => {
  for (const t of examples) assert.ok(formSchema.safeParse(t.spec).success)
  const spec = examples[0].spec
  const valid = [['Un proche'], ['Midi', 'Matin'], ['Oui'], []]
  assert.ok(accepts(spec, valid))
  for (const other of [
    [[], ...valid.slice(1)],
    [['Un proche', 'Internet'], ...valid.slice(1)],
    [valid[0], ['Midi', 'Midi'], ...valid.slice(2)],
    [valid[0], valid[1], ['Sans avis'], []],
    valid.slice(0, 3),
    [...valid, []],
  ])
    assert.equal(accepts(spec, other), false)
  assert.ok(
    !formSchema.safeParse({ ...spec, fields: [{ ...spec.fields[0], options: ['Été', 'ete'] }] }).success,
  )
})
test('Dates de questionnaire, année bissextile et moment de validation', () => {
  const date = { label: 'Quand ?', kind: 'date', required: false, options: [] } as const
  const d = { ...date, options: [] }
  assert.ok(!invalidAnswer(d, ['2024-02-29']))
  assert.ok(invalidAnswer(d, ['2023-02-29']))
  assert.ok(invalidAnswer(d, ['1800-01-01']))
  assert.ok(!invalidAnswer(d, []))
  assert.ok(!accepts({ ...examples[0].spec, fields: [d] }, [[]]))
})
