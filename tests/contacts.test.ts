import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contactSchema, referralGroups } from '../shared/directory.ts'
import { vCard } from '../src/lib/vcard.ts'
test('Carte de visite UTF-8, coupure à 75 octets, coordonnées sans données de suivi', () => {
  const contact = contactSchema.parse({
    name: 'Dr Élise Noël',
    email: 'elise@example.com',
    practice: 'Cabinet, Nord',
    address: 'Résidence des Oliviers, bât. B\nRue de la Liberté; allée des Érables, numéro 26',
    phone: '+33 0',
    city: 'Paris',
    zip: '75016',
    notes: 'Note privée',
  })
  const card = vCard(contact)
  for (const line of card.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  const unfolded = card.replace(/\r\n /g, '')
  assert.ok(unfolded.startsWith('BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Dr Élise Noël\r\n'))
  assert.ok(unfolded.includes('ORG:Cabinet\\, Nord'))
  assert.ok(unfolded.includes('bât. B\\nRue de la Liberté\\; allée des Érables'))
  assert.ok(unfolded.includes(';Paris;;75016;\r\n'))
  assert.ok(unfolded.endsWith('END:VCARD\r\n'))
  assert.doesNotMatch(unfolded, /Note privée/)
})
test('Les rapprochements tolèrent les titres mais ne mélangent pas les groupes à confirmer', () => {
  const names = ['Dr Été', 'ETE', 'Dr. Eté', 'Dr. Eté']
  const labels = names.map((label, i) => ({ label, id: String(i), version: 1 }))
  const contacts = names.map((name, i) => ({
    ...contactSchema.parse({ name }),
    id: String(i),
    version: 1,
    archivedAt: i === 2 ? '2020-01-01' : null,
    isExample: false,
  }))
  const groups = referralGroups(labels, contacts)
  assert.equal(groups.length, 3)
  assert.equal(groups[0].profiles.length, 2)
  assert.equal(groups[0].label, 'Dr. Eté')
  assert.equal(groups[0].similar.length, 3)
})
