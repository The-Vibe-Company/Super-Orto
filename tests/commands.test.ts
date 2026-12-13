import { test } from 'node:test'
import assert from 'node:assert/strict'
import { commandPatients, parseCommand, timing } from '../shared/commands.ts'
import type { PatientSummary } from '../shared/models.ts'
const base = '2026-12-13'
const people = [
  { firstName: 'Louise', lastName: 'Moreau', number: 7 },
  { firstName: 'Lou', lastName: 'Colin', number: 3 },
  { firstName: 'Louise', lastName: 'Exemple', number: 9 },
  { firstName: 'Léon', lastName: 'Bernard', number: 5 },
] as PatientSummary[]
test('Interpréter les dates du cabinet sans confondre jour, heure et durée', () => {
  assert.equal(timing('demain', base).day, '2026-12-14')
  assert.equal(timing('Après-demain', base).day, '2026-12-15')
  assert.equal(timing('aujourd’hui', base).day, base)
  assert.equal(timing('lundi', base).day, '2026-12-14')
  assert.equal(timing('dimanche prochain', base).day, '2026-12-20')
  assert.equal(timing('Le 2 janvier à 9 h 30', base).day, '2027-01-02')
  assert.equal(timing('le 1er août 2027', base).day, '2027-08-01')
  assert.equal(timing('le 15/01/27', base).day, '2027-01-15')
  assert.equal(timing('dans 2 semaines', base).day, '2026-12-27')
  assert.equal(timing('dans 3 jours', base).day, '2026-12-16')
  assert.equal(timing('14 h 30', base).minute, 870)
  assert.equal(timing('14:35', base).minute, 875)
  assert.equal(timing('14h', base).minute, 840)
  assert.equal(timing('à 15', base).minute, 900)
  assert.ok(timing('31/02/2027', base).issue)
  assert.ok(timing('Contrôle 23h', base).issue)
  assert.ok(timing('lundi 2026-12-15', base).issue)
  assert.ok(timing('16h70', base).issue)
  assert.ok(parseCommand('rdv 21h50 30 min', base).error)
  const draft = parseCommand('Contrôle Louise mardi à 14h30, 40 min fauteuil 2', base)
  assert.equal(draft.length, 40)
  assert.equal(draft.day, '2026-12-15')
  assert.equal(draft.minute, 870)
  assert.equal(draft.chair, 2)
  assert.equal(draft.kind, 'Contrôle')
  assert.equal(draft.action, 'book')
})
test('Recherche en français, priorités et prénoms proches', () => {
  const results = (text: string) => commandPatients(text, people).map((p) => p.number)
  assert.deepEqual(results('Contrôle Louise mardi à 14 h'), [7, 9])
  assert.deepEqual(results('Prochain rendez-vous de Lou'), [3])
  assert.deepEqual(results('Photos de Louise Moreau'), [7])
  assert.deepEqual(results('Présenter le suivi de Louise'), [7, 9])
  assert.deepEqual(results('Présentation du dossier de Louise Moreau'), [7])
  assert.equal(parseCommand('Présenter le suivi de Louise').section, 'presentation')
  assert.deepEqual(results('Nouveau devis P-00007'), [7])
  assert.deepEqual(results('Rappeler Leon demain'), [5])
  assert.deepEqual(results('Rdv Louise Inconnue demain'), [])
  assert.deepEqual(results('Photos de Martin'), [])
  assert.equal(parseCommand('Préparer un devis pour Louise').action, 'quote')
  assert.equal(parseCommand('Rédiger un courrier pour Léon').action, 'letter')
  assert.equal(parseCommand('Quand est le prochain rendez-vous de Louise ?').action, 'lookup')
  assert.equal(parseCommand('Déplacer le rdv de Louise mardi').action, 'lookup')
  assert.equal(parseCommand('Liste d’attente Louise').waiting, true)
  assert.equal(parseCommand('Créneaux après l’école').afterSchool, true)
  assert.equal(parseCommand('Montre le schéma de Léon').section, 'schema')
})
