import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { ouvrirDepot } from '../src/backend/lib/db.js'
import { requeteFts } from '../src/shared/search.js'

function remplir() {
  const db = new DatabaseSync(':memory:')
  const depot = ouvrirDepot(db)
  db.exec("INSERT INTO contacts (nom) VALUES ('Marie Lebon'), ('Thierry Hoarau')")
  const commun = { duree: 872, langue: 'fr', moteur: 'local', modele: 'base', coutEur: 0 }
  depot.enregistrerVocal({ ...commun, empreinte: 'a', nom: 'Vocal_Marie.m4a', contactId: 1, creeLe: 2, segments: [{ debut: 0, fin: 10, texte: 'Combien ça change sur le devis du papier mat ?' }] })
  depot.enregistrerVocal({ ...commun, empreinte: 'b', nom: 'Vocal_Thierry.ogg', contactId: 2, creeLe: 1, segments: [{ debut: 0, fin: 10, texte: 'Le dévis est validé, on lance la fabrication.' }] })
  return { db, depot }
}

const compter = (db, sql) => db.prepare(sql).all()[0].n

test('la saisie devient une requête FTS sûre', () => {
  assert.equal(requeteFts('devis mat'), '"devis"* "mat"*')
  assert.equal(requeteFts(`l'été "papier"`), '"l"* "été"* "papier"*')
  assert.equal(requeteFts('"; DROP TABLE vocaux; --'), '"DROP"* "TABLE"* "vocaux"*')
  assert.equal(requeteFts('  ?! '), null)
})

test('la recherche ignore accents et casse et marque le mot trouvé', () => {
  const { depot } = remplir()
  const trouves = depot.chercherVocaux({ fts: requeteFts('DÉVIS') })
  assert.deepEqual(trouves.map((v) => v.nom).sort(), ['Vocal_Marie.m4a', 'Vocal_Thierry.ogg'])
  const marie = trouves.find((v) => v.id === 1)
  assert.match(marie.extrait, /\u0002devis\u0003/)
  assert.equal(marie.contactNom, 'Marie Lebon')
})

test('le filtre par contact et la liste sans recherche', () => {
  const { depot } = remplir()
  assert.deepEqual(depot.chercherVocaux({ fts: requeteFts('devis'), contactId: 2 }).map((v) => v.id), [2])
  assert.deepEqual(depot.chercherVocaux({}).map((v) => v.id), [1, 2])
  assert.deepEqual(depot.chercherVocaux({ contactId: 1 }).map((v) => [v.id, v.extrait]), [[1, null]])
})

test('une saisie hostile ne casse rien', () => {
  const { depot } = remplir()
  assert.deepEqual(depot.chercherVocaux({ fts: requeteFts('"; DROP TABLE vocaux; --') }), [])
  assert.equal(depot.derniersVocaux(5).length, 2)
})

test('supprimer un vocal retire ses segments et son entrée de recherche', () => {
  const { db, depot } = remplir()
  depot.supprimerVocal(1)
  assert.equal(depot.lireVocal(1), null)
  assert.equal(compter(db, 'SELECT COUNT(*) AS n FROM segments WHERE vocal_id = 1'), 0)
  assert.equal(compter(db, 'SELECT COUNT(*) AS n FROM recherche WHERE vocal_id = 1'), 0)
  assert.deepEqual(depot.chercherVocaux({ fts: requeteFts('devis') }).map((v) => v.id), [2])
})
