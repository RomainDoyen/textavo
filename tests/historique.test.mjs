import assert from 'node:assert/strict'
import test from 'node:test'
import { historique, lignesHistorique } from '../src/frontend/screens/historique.js'

const VOCAUX = [
  { id: 1, nom: 'Vocal_Marie.m4a', duree: 872, moteur: 'local', creeLe: Date.now(), contactNom: 'Marie Lebon', extrait: 'sur le \u0002devis\u0003 du' },
  { id: 2, nom: 'Vocal_Thierry.ogg', duree: 545, moteur: 'cloud', creeLe: Date.now(), contactNom: null, extrait: null },
]

test('l’historique liste les vocaux avec extrait et suppression', () => {
  const sortie = String(historique({ contacts: [{ id: 1, nom: 'Marie Lebon', precision: '' }], historique: { recherche: 'devis', contactId: 1, vocaux: VOCAUX } }))
  assert.match(sortie, /<h1 style="[^"]*">Historique<\/h1>/)
  assert.match(sortie, /id="rech-historique" type="search" value="devis" data-input="recherche-historique"/)
  assert.match(sortie, /<option value="1" selected>Marie Lebon<\/option>/)
  assert.match(sortie, /data-zone="historique"/)
  assert.match(sortie, /sur le <mark>devis<\/mark> du/)
  assert.equal(sortie.match(/data-action="supprimer-vocal"/g).length, 2)
})

test('les états vides sont expliqués', () => {
  assert.match(String(lignesHistorique({ recherche: '', contactId: null, vocaux: [] })), /Aucun vocal pour l'instant/)
  assert.match(String(lignesHistorique({ recherche: 'zèbre', contactId: null, vocaux: [] })), /Aucun vocal ne correspond à « zèbre »/)
})
