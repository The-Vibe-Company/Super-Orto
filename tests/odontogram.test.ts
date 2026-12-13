import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mesh } from 'three'
import { chartArch, illustration } from '../src/model/arcade.ts'
import {
  isTooth,
  toothNumbers,
  toothMap,
  toothChanges,
  type ChartEntry,
  type Marking,
} from '../shared/clinical.ts'
import { parseCommand, commandPatients } from '../shared/commands.ts'
import type { PatientSummary } from '../shared/models.ts'

test('Les 52 positions numérotées FDI se retrouvent à l’identique en 2D et en 3D', () => {
  const all: number[] = []
  for (const temporary of [false, true]) {
    const ids = toothNumbers(temporary)
    const group = [chartArch(true, temporary), chartArch(false, temporary)]
    const meshes = group.flatMap((arch) => arch.children.filter((m) => m.userData.tooth))
    assert.equal(ids.length, temporary ? 20 : 32)
    assert.deepEqual(
      meshes.map((m) => m.userData.tooth),
      ids,
    )
    assert.equal(ids[0], temporary ? 55 : 18)
    assert.equal(ids.at(-1), temporary ? 75 : 38)
    for (const crown of meshes) {
      assert.ok(crown instanceof Mesh)
      const n = crown.userData.tooth
      assert.ok(isTooth(n))
      assert.equal(crown.position.x < 0, [1, 4, 5, 8].includes(Math.floor(n / 10)))
      assert.ok(crown.geometry.getAttribute('position').array.every(Number.isFinite))
      assert.ok(crown.geometry.getAttribute('normal').array.every(Number.isFinite))
    }
    all.push(...ids)
  }
  assert.equal(new Set(all).size, 52)
  assert.equal(illustration().children.filter((m) => m.userData.tooth).length, 14)
})
test('Les corrections, retraits et notes se relisent à leur version sans modifier la suite', () => {
  const entry = (version: number, teeth: number[], marking: Marking, detail = ''): ChartEntry => ({
    id: String(version),
    teeth,
    version,
    marking,
    detail,
    author: 'Exemple',
    createdAt: '2026-07-14',
  })
  const all = [
    entry(4, [12], 'clear'),
    entry(2, [12], 'ring'),
    entry(5, [55], 'note'),
    entry(3, [11], 'watch', 'Texte modifié'),
    entry(1, [11, 12, 13], 'watch'),
  ]
  const current = toothMap(all)
  assert.equal(current.has(12), false)
  assert.equal(toothMap(all, 0).size, 0)
  assert.equal(toothMap(all, 2).get(12)?.marking, 'ring')
  assert.equal(toothMap(all, 1).get(11)?.detail, '')
  assert.deepEqual(toothChanges(toothMap(all, 1), current, false), [12, 11])
  assert.deepEqual(toothChanges(toothMap(all, 2), current, true), [55])
  assert.deepEqual(toothChanges(toothMap(all, 4), current, false), [])
  assert.equal(current.get(11)?.detail, 'Texte modifié')
})
test('La commande Schéma 3D ouvre les repères sans détourner les demandes de modèles STL', () => {
  const people = [{ firstName: 'Louise', lastName: 'Moreau', number: 7 }] as PatientSummary[]
  for (const query of [
    'schéma dentaire 3d de Louise',
    'odontogramme 3D Louise',
    'Dents de Louise en 3D',
  ]) {
    assert.equal(parseCommand(query).section, 'schema')
    assert.deepEqual(commandPatients(query, people), people)
  }
  assert.equal(parseCommand('Modèle 3D de Louise').section, '3d')
  assert.equal(parseCommand('STL de Louise').section, '3d')
})
