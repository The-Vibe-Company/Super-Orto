import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { clinicSettingsSchema } from '../shared/models.ts'
import { type Identifiers } from '../shared/historyImport.ts'
import {
  asTime,
  historyTemplate,
  missingFields,
  parseNotes,
  parseVisits,
  reviewNotes,
  reviewVisits,
} from '../src/lib/historyCsv.ts'
import { now } from '../shared/dates.ts'
import { csvPassages } from '../src/lib/passageText.ts'
const patient: Identifiers = {
  id: randomUUID(),
  number: 56,
  sourceRef: 'AB-030',
  firstName: 'Léo',
  lastName: 'Noël',
  birthDate: '2011-07-14',
  version: 1,
  archivedAt: null,
}
const patients = [
  patient,
  { ...patient, firstName: 'Eva', id: randomUUID(), number: 57, sourceRef: 'EA-031' },
]
const clinic = {
  members: [
    { id: 'practitioner', role: 'owner' as const, name: 'Anne Été', email: 'anne@example.com' },
    { id: 'assistant', role: 'assistant' as const, name: 'Paul', email: 'paul@example.com' },
  ],
  settings: clinicSettingsSchema.parse({}),
}
test('La reprise conserve les passages explicites, vérifie les plages et laisse les anciennes séances entières', () => {
  const day = now().startOf('week').plus({ weeks: 2 }).toISODate()!
  const check = (windows: string, staff = 'Anne Eté') =>
    reviewVisits(
      parseVisits(
        [
          'N° patient;Date;Heure;Durée;Motif;Fauteuil;Praticien;Passages praticien',
          'ab-030;' + day + ';9h;30;Controle;1;Anne Eté;9h – 9h10 · 9h20 - 09:30',
          'ea-031;' + day + ';9h;30;Contrôle;2;' + staff + ';' + windows,
        ].join('\n'),
      ),
      patients,
      clinic,
      [],
    )
  const [a, b] = check('09:10-09:20')
  assert.equal(a.error, '')
  assert.equal(b.error, '')
  assert.equal(csvPassages(a.record!.slot), '09:00-09:10 / 09:20-09:30')
  assert.equal(csvPassages(b.record!.slot), '09:10-09:20')
  assert.deepEqual(b.record?.slot.passages, [{ start: 10, end: 20 }])
  assert.match(check('')[1].error, /Praticien déjà/)
  assert.match(check(csvPassages(a.record!.slot))[1].error, /Praticien déjà/)
  assert.match(check('9h10-9h20', '')[1].error, /Indiquez le praticien/)
  for (const raw of [
    '9h',
    '09:10-09:16',
    '09:10-09:35',
    '9h20-9h10',
    '9h10-9h15 /',
    '9h10-9h20 | 9h15-9h25',
  ])
    assert.match(check(raw)[1].error, /Vérifiez les passages/)
})
test('Les dossiers historiques sont résolus sans ambiguïté et toutes les indications doivent concorder', () => {
  const header = 'Référence source;N° Super Orto;Prénom;Nom;Naissance;Date;Note;Catégorie;Auteur'
  const row = ';;Leo;Noel;14/7/2011;02/04/2022;Démonstration;Bilan;Dr Exemple'
  const sheet = parseNotes(
    [
      header,
      row,
      'ab-030;P-0056;;;;01/03/2024;Note;;',
      'EA-031;P-0056;;;;01/03/2024;Note;;',
      'AB-030;;Eva;;;01/03/2024;Note;;',
      ';;;Noël;;01/03/2024;Note;;',
      'AB-030;;;;;01/01/2000;Trop tôt;;',
      'EA-031;;;;;01/03/2024;Note;;',
      'ab-030;;;;;01/03/2024;Note;;',
      'A-42;;;;;01/03/2024;Inconnu;;',
    ].join('\n'),
  )
  assert.equal(missingFields(sheet.mapping, 'notes'), '')
  const rows = reviewNotes(sheet, patients)
  assert.equal(rows[0].record?.patientId, patient.id)
  assert.equal(rows[0].record?.note.date, '2022-04-02')
  assert.equal(rows[0].record?.sourceAuthor, 'Dr Exemple')
  assert.equal(rows[1].record?.note.category, 'Séance')
  assert.match(rows[2].error, /même dossier/)
  assert.match(rows[3].error, /même dossier/)
  assert.match(rows[4].error, /naissance/)
  assert.match(rows[5].error, /précède/)
  assert.equal(rows[6].error, '')
  assert.match(rows[7].error, /identique/)
  assert.match(rows[8].error, /inconnue/)
  const ambiguous = [...patients, { ...patient, id: randomUUID(), number: 80, sourceRef: null }]
  assert.match(reviewNotes(sheet, ambiguous)[0].error, /Plusieurs/)
  assert.match(reviewNotes(sheet, [{ ...patient, archivedAt: '2025-01-01' }])[1].error, /archivé/)
})
test('Les heures françaises, les créneaux et les affectations sont vérifiés ligne par ligne', () => {
  assert.equal(asTime('9h'), 540)
  assert.equal(asTime('9 h 30'), 570)
  assert.equal(asTime('09:30:00'), 570)
  assert.equal(asTime('1:05', true), 65)
  assert.equal(asTime('30 minutes', true), 30)
  assert.ok(Number.isNaN(asTime('9:60')))
  const day = now().startOf('week').plus({ weeks: 2 }).toISODate()!
  const form = [
    'N° patient;Date;Heure;Durée;Motif;Fauteuil;Praticien;Statut',
    'ab-030;' + day + ';9h;25;Controle;1;Anne Ete;Confirmé',
    'ea-031;' + day + ';09:15;20;Contrôle;2;anne@example.com;Planifié',
    'ea-031;' + day + ';09:15;20;Contrôle;1;;Planifié',
    'ab-030;' + day + ';09:15;20;Urgence;2;;Planifié',
    'ea-031;' + day + ';09:15;20;Contrôle;1;;Annulé',
    'ea-031;' + day + ';09:25;20;Contrôle;1;Paul;Planifié',
    'ea-031;' + day + ';09:25;20;Contrôle;1;;',
    'ea-031;' + day + ';12:25;20;Contrôle;1;;',
    'ea-031;' + day + ';16:25;20;Contrôle;1;;Terminé',
    'ea-031;2020-03-04;16:25;20;Contrôle;1;;',
    'ea-031;2020-03-04;16:25;20;Contrôle;1;;Terminé',
    'ea-031;2020-03-04;16:25;20;Contrôle;1;;Terminé',
    'ea-031;2020-03-04;16:25;20;Indisponibilité;1;;Terminé',
    'ea-031;2020-03-04;16:25;20;Contrôle;1;;Au fauteuil',
  ].join('\n')
  const table = parseVisits(form)
  assert.equal(missingFields(table.mapping, 'visits'), '')
  const rows = reviewVisits(table, patients, clinic, [])
  assert.equal(rows[0].record?.status, 'confirmed')
  assert.equal(rows[0].record?.slot.practitionerId, 'practitioner')
  assert.match(rows[1].error, /Praticien déjà/)
  assert.match(rows[2].error, /Fauteuil déjà/)
  assert.match(rows[3].error, /Patient déjà/)
  assert.equal(rows[4].error, '')
  assert.match(rows[5].error, /Praticien inconnu/)
  assert.equal(rows[6].record?.status, 'scheduled')
  assert.match(rows[7].error, /horaires/)
  assert.match(rows[8].error, /n’est pas terminé/)
  assert.match(rows[9].error, /passé/)
  assert.equal(rows[10].error, '')
  assert.match(rows[11].error, /déjà présent/)
  assert.match(rows[12].error, /Motif inconnu/)
  assert.match(rows[13].error, /Statut inconnu/)
})
test('Les modèles de notes et rendez-vous s’adaptent aux anciens et nouveaux numéros', () => {
  for (const patientList of [patients, [{ ...patient, sourceRef: null }]]) {
    const text = historyTemplate('notes', patientList, clinic, [])
    const upcoming = historyTemplate('visits', patientList, clinic, [])
    assert.equal(reviewNotes(parseNotes(text), patientList)[0].record?.patientId, patient.id)
    const visit = reviewVisits(parseVisits(upcoming), patientList, clinic, [])[0]
    assert.equal(visit.record?.slot.patientId, patient.id)
    assert.equal(visit.error, '')
  }
})
