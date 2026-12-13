import { test } from 'node:test'
import assert from 'node:assert/strict'
import { returnRoute, signInFor } from '../src/lib/returnRoute.ts'

const interrupted = (path: string) => {
  const url = new URL(path, 'https://exemple.fr')
  const login = signInFor(url.pathname, url.search)
  return [login, returnRoute(new URL(login, 'https://exemple.fr').searchParams).path]
}
test('Un lien de navigation garde l’onglet et une date réelle après identification', () => {
  const keys = [
    'parametres?onglet=motifs',
    'agenda?vue=jour&date=2028-02-29&par=praticien',
    'finances?vue=bills',
    'disponibilites?date=2027-01-02',
    'passages?date=2027-01-11&exemple=1',
    'departs?date=2027-01-02',
    'reprise?vue=files',
    'plan?piece=soins&heure=soir',
    'stock?vue=orders',
    'familles/premiere-visite',
    'horaires?vue=equipe',
    'correspondants/courriers',
    'aide?sujet=chronologie',
  ]
  for (const name of keys) assert.equal(interrupted('/app/' + name)[1], '/app/' + name)
  assert.equal(interrupted('/app/agenda?vue=semaine&date=2027-02-29')[1], '/app/agenda?vue=semaine')
  assert.equal(interrupted('/app/plan?piece=autre&heure=soir')[1], '/app/plan?heure=soir')
})
test('Le parcours de connexion écarte les dossiers, les recherches, les brouillons et les adresses libres', () => {
  const privateRoute = '/app/patients/123?onglet=historique&nom=Camille&vue=parcours'
  assert.deepEqual(interrupted(privateRoute), ['/connexion?rubrique=patients', '/app/patients'])
  assert.deepEqual(interrupted('/app/taches?vue=reminders&dossier=123&sujet=autre#secret'), [
    '/connexion?rubrique=taches&vue=reminders',
    '/app/taches?vue=reminders',
  ])
  assert.deepEqual(interrupted('/app/briefing?date=2027-02-01&rdv=123'), [
    '/connexion?rubrique=briefing&date=2027-02-01',
    '/app/briefing?date=2027-02-01',
  ])
  assert.equal(
    interrupted('/app/correspondants/courriers?nouveau=123')[1],
    '/app/correspondants/courriers',
  )
  for (const name of [
    '__proto__',
    'constructor',
    'https://exemple.fr',
    '../agenda',
    '/agenda',
    'inconnue',
  ]) {
    assert.equal(returnRoute(new URLSearchParams({ rubrique: name })).path, '/app')
  }
  assert.equal(
    returnRoute(new URLSearchParams('rubrique=agenda&vue=autre&autre=ignorer')).path,
    '/app/agenda',
  )
})
test('Les liens de stock et invitations gardent leurs propres destinations', () => {
  const id = 'a2f50e5b-b198-418b-8ad6-e31fde18b964'
  const stock = '/app/stock?lot=' + id + '&cabinet=' + id
  assert.equal(interrupted(stock + '&rubrique=agenda&vue=jour')[1], stock)
  assert.equal(
    returnRoute(new URLSearchParams({ rubrique: 'agenda', invitation: id })).path,
    '/invitation/' + id,
  )
  assert.deepEqual(interrupted('/app'), ['/connexion', '/app'])
})
