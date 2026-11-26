import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { ouvrirDepot } from '../src/backend/lib/db.js'
import { debutConservation } from '../src/shared/contacts.js'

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

test('un résumé enregistré se relit et se retrouve par la recherche', () => {
  const db = new DatabaseSync(':memory:')
  const depot = ouvrirDepot(db)
  const id = depot.enregistrerVocal(vocal())
  depot.enregistrerResume({ vocalId: id, origine: 'local', texte: 'Rappeler Marie avant vendredi', modele: 'mistral', coutEur: 0, creeLe: 2000 })
  assert.deepEqual(depot.lireVocal(id).resumes, [{ origine: 'local', texte: 'Rappeler Marie avant vendredi', modele: 'mistral', coutEur: 0, creeLe: 2000 }])
  assert.deepEqual(depot.chercherVocaux({ fts: '"vendredi"' }).map((v) => v.id), [id])
  assert.throws(() => depot.enregistrerResume({ vocalId: id, origine: 'local', texte: 'x', modele: 'm', coutEur: 0, creeLe: 3 }), /UNIQUE/)
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM recherche WHERE source = 'resume'").get().n, 1)
  depot.supprimerVocal(id)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM recherche').get().n, 0)
})

const jour = (a, m, j, h = 12) => new Date(a, m - 1, j, h).getTime()

test('la purge suit la conservation au calendrier, 6 mois sans contact', () => {
  const db = new DatabaseSync(':memory:')
  const depot = ouvrirDepot(db)
  const vieux = depot.enregistrerVocal(vocal({ empreinte: 'a', creeLe: jour(2026, 5, 26, 14) }))
  const garde = depot.enregistrerVocal(vocal({ empreinte: 'b', creeLe: jour(2026, 5, 27, 9) }))
  depot.enregistrerResume({ vocalId: vieux, origine: 'local', texte: 'Rappeler Marie', modele: 'm', coutEur: 0, creeLe: jour(2026, 5, 26, 15) })
  assert.equal(depot.purger(jour(2026, 11, 26, 23)), 0)
  assert.equal(depot.purger(jour(2026, 11, 27, 0)), 1)
  assert.equal(depot.lireVocal(vieux), null)
  assert.notEqual(depot.lireVocal(garde), null)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM recherche WHERE vocal_id = ?').get(vieux).n, 0)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM segments WHERE vocal_id = ?').get(vieux).n, 0)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM resumes').get().n, 0)
})

test('chaque contact garde ses vocaux le temps choisi', () => {
  const depot = ouvrirDepot(new DatabaseSync(':memory:'))
  const court = depot.creerContact({ nom: 'Nadia', conservationMois: 1 })
  const long = depot.creerContact({ nom: 'Thierry', conservationMois: 24 })
  const a = depot.enregistrerVocal(vocal({ empreinte: 'a', contactId: court, creeLe: jour(2026, 10, 26) }))
  const b = depot.enregistrerVocal(vocal({ empreinte: 'b', contactId: court, creeLe: jour(2026, 10, 27) }))
  const c = depot.enregistrerVocal(vocal({ empreinte: 'c', contactId: long, creeLe: jour(2025, 5, 26) }))
  assert.equal(depot.purger(jour(2026, 11, 27)), 1)
  assert.deepEqual(depot.derniersVocaux(10).map((v) => v.id).sort(), [b, c].sort())
  assert.equal(depot.lireVocal(a), null)
  assert.equal(depot.purger(jour(2026, 11, 27)), 0)
})

test('la date limite tient compte des fins de mois', () => {
  assert.equal(debutConservation(jour(2026, 8, 31, 10), 6), new Date(2026, 1, 28).getTime())
  assert.equal(debutConservation(jour(2026, 11, 27, 10), 6), new Date(2026, 4, 27).getTime())
  assert.equal(debutConservation(jour(2026, 1, 15, 10), 12), new Date(2025, 0, 15).getTime())
})

test('un contact se crée et se modifie champ par champ', () => {
  const depot = ouvrirDepot(new DatabaseSync(':memory:'))
  const id = depot.creerContact({ nom: 'Marie Lebon', precision: 'Atelier Lebon' })
  assert.deepEqual(depot.lireContact(id), { id, nom: 'Marie Lebon', precision: 'Atelier Lebon', cloudAutorise: true, conservationMois: 6 })
  depot.modifierContact(id, { cloudAutorise: false, conservationMois: 12 })
  depot.modifierContact(id, { nom: 'Marie Lebon-Hoarau', precision: '' })
  assert.deepEqual(depot.lireContact(id), { id, nom: 'Marie Lebon-Hoarau', precision: '', cloudAutorise: false, conservationMois: 12 })
  assert.throws(() => depot.modifierContact(id, { 'nom = 1; --': 'x' }), /Champ inconnu/)
})

test('supprimer un contact emporte ses vocaux et leurs lignes de recherche', () => {
  const db = new DatabaseSync(':memory:')
  const depot = ouvrirDepot(db)
  const marie = depot.creerContact({ nom: 'Marie Lebon' })
  const thierry = depot.creerContact({ nom: 'Thierry Hoarau' })
  depot.enregistrerVocal(vocal({ empreinte: 'a', contactId: marie }))
  depot.enregistrerVocal(vocal({ empreinte: 'b', contactId: marie }))
  const garde = depot.enregistrerVocal(vocal({ empreinte: 'c', contactId: thierry }))
  depot.supprimerContact(marie)
  assert.equal(depot.lireContact(marie), null)
  assert.deepEqual(depot.derniersVocaux(10).map((v) => v.id), [garde])
  assert.deepEqual(db.prepare('SELECT DISTINCT vocal_id FROM recherche').all().map((l) => Number(l.vocal_id)), [garde])
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM segments WHERE vocal_id <> ?').get(garde).n, 0)
  assert.deepEqual(depot.chercherVocaux({ fts: '"devis"' }).map((v) => v.id), [garde])
})
