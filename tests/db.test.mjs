import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { ouvrirDepot } from '../src/backend/lib/db.js'

const SEGMENTS = [
  { debut: 0, fin: 14.2, texte: 'Bonjour, c’est Marie de l’atelier Lebon.' },
  { debut: 14.2, fin: 31, texte: 'On avait dit livraison le douze décembre, avec un devis sur papier mat.' },
]

function vocal(champs = {}) {
  return { empreinte: 'abc', nom: 'Vocal_Marie.m4a', duree: 872, langue: 'fr', contactId: null, moteur: 'local', modele: 'base', coutEur: 0, segments: SEGMENTS, creeLe: 1000, ...champs }
}

test('un vocal enregistré se relit avec ses segments dans l’ordre', () => {
  const depot = ouvrirDepot(new DatabaseSync(':memory:'))
  const id = depot.enregistrerVocal(vocal())
  assert.deepEqual(depot.trouverParEmpreinte('abc'), { id })
  assert.equal(depot.trouverParEmpreinte('inconnue'), null)
  assert.deepEqual(depot.lireVocal(id), {
    id, empreinte: 'abc', nom: 'Vocal_Marie.m4a', duree: 872, langue: 'fr', contactId: null, contactNom: null,
    moteur: 'local', modele: 'base', coutEur: 0, creeLe: 1000, segments: SEGMENTS, resumes: [],
  })
  assert.equal(depot.lireVocal(999), null)
})

test('une même empreinte ne peut pas être enregistrée deux fois', () => {
  const depot = ouvrirDepot(new DatabaseSync(':memory:'))
  depot.enregistrerVocal(vocal())
  assert.throws(() => depot.enregistrerVocal(vocal()), /UNIQUE/)
  assert.equal(depot.derniersVocaux(10).length, 1)
})

test('les derniers vocaux arrivent du plus récent au plus ancien', () => {
  const db = new DatabaseSync(':memory:')
  const depot = ouvrirDepot(db)
  db.prepare("INSERT INTO contacts (nom, precision) VALUES ('Marie Lebon', 'Atelier Lebon')").run()
  depot.enregistrerVocal(vocal({ empreinte: 'a', creeLe: 1 }))
  depot.enregistrerVocal(vocal({ empreinte: 'b', creeLe: 3, contactId: 1, nom: 'Vocal_b.ogg', moteur: 'cloud' }))
  depot.enregistrerVocal(vocal({ empreinte: 'c', creeLe: 2 }))
  const recents = depot.derniersVocaux(2)
  assert.deepEqual(recents.map((v) => v.creeLe), [3, 2])
  assert.deepEqual(recents[0], { id: 2, nom: 'Vocal_b.ogg', duree: 872, moteur: 'cloud', creeLe: 3, contactNom: 'Marie Lebon' })
})

test('les réglages font l’aller-retour en JSON', () => {
  const depot = ouvrirDepot(new DatabaseSync(':memory:'))
  assert.deepEqual(depot.lireReglages(), {})
  depot.ecrireReglage('cloudActive', true)
  depot.ecrireReglage('plafondEur', 25)
  depot.ecrireReglage('plafondEur', 30)
  assert.deepEqual(depot.lireReglages(), { cloudActive: true, plafondEur: 30 })
})

test('les appels payants s’additionnent depuis le début du mois', () => {
  const depot = ouvrirDepot(new DatabaseSync(':memory:'))
  const appel = { fournisseur: 'openai', vocalId: null, unite: 'minutes', quantite: 0.5, coutUsd: 0.00225, coutEur: 0.00207, taux: 0.92 }
  const a = depot.enregistrerAppel({ ...appel, creeLe: 100 })
  const b = depot.enregistrerAppel({ ...appel, creeLe: 200 })
  depot.enregistrerAppel({ ...appel, creeLe: 50, coutEur: 5 })
  assert.ok(Math.abs(depot.depensesDepuis(100) - 0.00414) < 1e-12)
  assert.equal(depot.depensesDepuis(1000), 0)
  const id = depot.enregistrerVocal(vocal())
  depot.rattacherAppels([a, b], id)
  assert.deepEqual(depot.appelsDuVocal(id).map((ligne) => ligne.creeLe), [100, 200])
})

test('les contacts se lisent avec leurs réglages et leur nombre de vocaux', () => {
  const db = new DatabaseSync(':memory:')
  const depot = ouvrirDepot(db)
  db.prepare("INSERT INTO contacts (nom, precision, cloud_autorise, conservation_mois) VALUES ('Nadia Payet', '', 0, 12)").run()
  depot.enregistrerVocal(vocal({ contactId: 1 }))
  assert.deepEqual(depot.lireContact(1), { id: 1, nom: 'Nadia Payet', precision: '', cloudAutorise: false, conservationMois: 12 })
  assert.deepEqual(depot.listerContacts(), [{ id: 1, nom: 'Nadia Payet', precision: '', cloudAutorise: false, conservationMois: 12, nbVocaux: 1 }])
  assert.equal(depot.lireContact(5), null)
})
