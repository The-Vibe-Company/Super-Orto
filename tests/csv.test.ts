import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportProfiles, parseSheet, reviewSheet, sampleCsv } from '../src/lib/csv.ts'
import { profileSchema } from '../shared/models.ts'
test('Modèle, séparateurs et dates françaises', () => {
  const text = sampleCsv()
  for (const delimiter of [';', ',', '\t']) {
    const sheet = parseSheet(text.replaceAll(';', delimiter))
    const { profiles, problems } = reviewSheet(sheet, [])
    assert.equal(problems.length, 0)
    assert.equal(profiles[0].stage, 'active')
    assert.equal(profiles[0].birthDate, '2011-07-13')
    assert.equal(profiles[1].firstName, 'Jules')
  }
})
test('CSV, accents, colonnes et prévention des doublons', () => {
  const sheet = parseSheet(
    'nom;prenom;ddn\nNoël;Léo;01/01/2011\nNOEL;Leo;01/01/2011\nNoël;Léo;01/01/2012\nX;Anna;31/02/2016',
  )
  const result = reviewSheet(sheet, [])
  assert.equal(result.profiles.length, 2)
  assert.equal(result.problems.length, 2)
  assert.equal(
    reviewSheet(sheet, [{ firstName: 'Leo', lastName: 'Noel', birthDate: '' }]).profiles.length,
    0,
  )
})
test('Aller-retour des fiches, numéros internationaux et cellules interprétables', () => {
  const profile = profileSchema.parse({
    firstName: '=Test',
    lastName: 'X',
    phone: '+33 0',
    plan: 'Une ligne\nPuis une autre',
    comment: 'abc;"test"',
  })
  const text = exportProfiles([{ profile, archived: false, number: 1 }])
  assert.match(text, /'=Test/)
  assert.match(text, /'\+33 0/)
  assert.deepEqual(reviewSheet(parseSheet(text), []).profiles, [profile])
})
