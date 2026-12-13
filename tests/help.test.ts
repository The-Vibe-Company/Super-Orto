import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currentGuide, guidesFor, searchGuides, areas } from '../src/lib/guidebook.ts'
import { helpLink, helpQuery } from '../src/lib/helpRoute.ts'
import { topics } from '../shared/guide.ts'

const all = guidesFor('owner', false)
test('Les guides ont un identifiant unique, une rubrique et une destination interne', () => {
  const keys = new Set(all.map((g) => g.id))
  assert.equal(keys.size, all.length)
  assert.deepEqual(new Set(all.map((g) => g.area)), new Set(areas))
  for (const g of all) {
    assert.equal(helpLink(g.id), '/app/aide?sujet=' + g.id)
    assert.equal(currentGuide(all, '/app/aide', new URLSearchParams({ sujet: g.id })).id, g.id)
    assert.ok(g.steps.every((s) => s.length > 22))
    assert.ok(g.to === 'search' || g.to.startsWith('/app/'))
    if (g.story) assert.ok(topics.some((t) => t.slug === g.story))
  }
  assert.equal(helpQuery(new URLSearchParams('sujet=http%3A%2F%2Fexemple.fr')), '')
  assert.equal(helpQuery(new URLSearchParams('sujet=clavier&patient=alice')), '?sujet=clavier')
})
test('Les mots des guides sont recherchés localement, avec ou sans accents et dans le désordre', () => {
  for (const [text, guide] of [
    ['comment importer mes patients', 'reprise'],
    ['disponibilites', 'disponibilites'],
    ['temps praticien', 'passages'],
    ['disponibilités du mois', 'mois'],
    ['Sécurité sociale', 'accords'],
    ['OU est la secu', 'accords'],
    ['payer en famille', 'comptes'],
    ['3d', 'modele'],
    ['cabinet 3d', 'plan'],
    ['plan fauteuils', 'plan'],
    ['comparer stl', 'comparaison-stl'],
    ['placer aligneur', 'aligneur'],
    ['couleur élastiques', 'couleurs'],
    ['comment entrer un reglement', 'reglements'],
    ['afficher la salle d’attente', 'accueil'],
    ['Je veux présenter le suivi', 'presentation'],
    ['dictee', 'dictee'],
    ['courrier imprimer', 'impression'],
    ['aligneurs', 'parcours'],
    ['raccourcis clavier', 'clavier'],
    ['archive zip', 'export'],
  ])
    assert.equal(searchGuides(all, text)[0]?.id, guide, text)
  assert.equal(searchGuides(all, 'Béluga exemple inconnu').length, 0)
})
test('Les raccourcis d’aide suivent le rôle, la session et la rubrique en cours', () => {
  const assistant = guidesFor('assistant', false),
    pro = guidesFor('practitioner', false),
    trial = guidesFor('owner', true)
  assert.ok(assistant.every((g) => !g.access))
  assert.ok(pro.every((g) => g.access !== 'owner'))
  assert.ok(trial.every((g) => !g.account))
  for (const [url, key] of [
    ['agenda?date=2026-03-08&vue=mois', 'mois'],
    ['agenda?vue=jour&par=praticien', 'agenda'],
    ['disponibilites?date=2026-03-08', 'disponibilites'],
    ['passages?date=2027-01-11', 'passages'],
    ['horaires?vue=equipe', 'presences'],
    ['patients/123?onglet=documents', 'photos'],
    ['patients/123?onglet=documents&vue=3d', 'modele'],
    ['patients/123?onglet=finances', 'devis'],
    ['patients/123?onglet=schema', 'schema'],
    ['patients/123?onglet=historique', 'chronologie'],
    ['patients/123?onglet=schema&vue=3d', 'schema'],
    ['parametres?onglet=motifs', 'motifs'],
    ['taches?vue=recall', 'appels'],
    ['familles?vue=homes', 'foyers'],
    ['stock?vue=orders', 'achats'],
    ['parametres?onglet=cabinet', 'cabinet'],
    ['finances?vue=cash', 'caisse'],
    ['finances?vue=late', 'retards'],
  ]) {
    const [page, query] = url.split('?')
    assert.equal(currentGuide(all, '/app/' + page, new URLSearchParams(query)).id, key, url)
  }
  const ask = (path: string, q: string) =>
    currentGuide(assistant, '/app/' + path, new URLSearchParams(q))
  assert.equal(ask('patients/123', 'onglet=documents').id, 'documents')
  assert.equal(ask('patients/123', 'vue=presentation').id, 'dossier')
  assert.equal(ask('finances', '').id, 'reglements')
  for (const g of all) assert.ok(assistant.includes(ask('aide', 'sujet=' + g.id)))
})
