import assert from 'node:assert/strict'
import test from 'node:test'
import { esc, html, raw } from '../src/frontend/html.js'
import { badge, compteur, ligneVocal, page } from '../src/frontend/layout.js'

test('le gabarit échappe les valeurs', () => {
  assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;')
  assert.equal(String(html`<p>${'<b>'}</p>`), '<p>&lt;b&gt;</p>')
  assert.equal(String(html`<p>${raw('<b>')}</p>`), '<p><b></p>')
  assert.equal(String(html`<p>${['a', html`<i>b</i>`]}${null}${false}${0}</p>`), '<p>a<i>b</i>0</p>')
})

test('la barre latérale reprend la maquette et marque la page active', () => {
  const sortie = String(page({ actif: 'historique', depenses: { depenseEur: 1.84, plafondEur: 10, cloudActive: false }, main: raw('<main></main>') }))
  assert.match(sortie, /flex: 0 0 248px; padding: 20px 16px; background: #FFFFFF/)
  assert.match(sortie, /letter-spacing: -0\.01em">Textavo<\/span>/)
  assert.match(sortie, /data-route="historique" aria-current="page" style="display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; background: #EEF2FF; color: #3730A3/)
  assert.match(sortie, /data-route="nouveau" style="display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; color: #344054/)
  for (const libelle of ['Nouveau vocal', 'Historique', 'Contacts', 'Réglages']) assert.match(sortie, new RegExp(libelle))
  assert.match(sortie, /1,84 € <span style="font-weight: 400; color: #475467; font-size: 12px">sur 10 €<\/span>/)
  assert.match(sortie, /width: 18%/)
  assert.match(sortie, /Mode local/)
})

test('le compteur signale 80 % puis le plafond atteint', () => {
  assert.doesNotMatch(String(compteur({ depenseEur: 7, plafondEur: 10, cloudActive: true })), /plafond atteint/i)
  assert.match(String(compteur({ depenseEur: 8.2, plafondEur: 10, cloudActive: true })), /82 % du plafond atteint\./)
  assert.match(String(compteur({ depenseEur: 10, plafondEur: 10, cloudActive: true })), /Plafond atteint : envois cloud bloqués\./)
  assert.match(String(compteur({ depenseEur: 0, plafondEur: 10, cloudActive: true })), /Cloud activé/)
})

test('les badges et les lignes de vocal suivent la maquette', () => {
  assert.match(String(badge('local')), /background: #ECFDF3; border: 1px solid #ABEFC6; color: #067647.*Local<\/span>/)
  assert.match(String(badge('cloud')), /background: #FFFAEB; border: 1px solid #FEDF89; color: #B54708.*Cloud<\/span>/)
  const maintenant = new Date(2026, 10, 25, 9, 0).getTime()
  const vocal = { id: 7, nom: 'Vocal_Marie.m4a', contactNom: 'Marie Lebon', duree: 872, moteur: 'local', creeLe: new Date(2026, 10, 24, 18, 42).getTime() }
  const ligne = String(ligneVocal(vocal, { dernier: false, maintenant }))
  assert.match(ligne, /data-action="ouvrir" data-id="7"/)
  assert.match(ligne, /Marie Lebon · hier, 18:42/)
  assert.match(ligne, />14:32</)
  assert.match(ligne, /border-bottom: 1px solid #EAECF0/)
  assert.doesNotMatch(String(ligneVocal(vocal, { dernier: true, maintenant })), /border-bottom/)
  assert.match(String(ligneVocal(vocal, { dernier: true, maintenant, supprimable: true })), /data-action="supprimer-vocal" data-id="7"/)
  assert.match(String(ligneVocal(vocal, { dernier: true, maintenant, extrait: 'le \u0002devis\u0003 du mat' })), /le <mark>devis<\/mark> du mat/)
})
