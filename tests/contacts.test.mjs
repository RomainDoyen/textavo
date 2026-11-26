import assert from 'node:assert/strict'
import test from 'node:test'
import { CONSERVATIONS, libelleConservation, questionSuppression, validerContact } from '../src/shared/contacts.js'
import { contacts } from '../src/frontend/screens/contacts.js'

const CONTACTS = [
  { id: 1, nom: 'Marie Lebon', precision: 'Atelier Lebon', cloudAutorise: false, conservationMois: 12, nbVocaux: 3 },
  { id: 2, nom: 'Thierry <b>Hoarau</b>', precision: '', cloudAutorise: true, conservationMois: 6, nbVocaux: 1 },
]

test('les champs d’un contact sont validés avant d’être écrits', () => {
  assert.deepEqual(CONSERVATIONS, [1, 3, 6, 12, 24])
  assert.deepEqual(validerContact({ nom: '  Marie Lebon ', precision: ' Atelier ' }), { ok: true, champs: { nom: 'Marie Lebon', precision: 'Atelier' } })
  assert.deepEqual(validerContact({ cloudAutorise: false, conservationMois: '12' }), { ok: true, champs: { cloudAutorise: false, conservationMois: 12 } })
  assert.equal(validerContact({ nom: '   ' }).raison, 'Le nom du contact est obligatoire.')
  assert.equal(validerContact({ nom: 'x'.repeat(81) }).ok, false)
  assert.equal(validerContact({ precision: 'x'.repeat(121) }).ok, false)
  assert.equal(validerContact({ cloudAutorise: 'oui' }).ok, false)
  assert.match(validerContact({ conservationMois: 7 }).raison, /1, 3, 6, 12 et 24 mois/)
  assert.equal(validerContact({ id: 3 }).raison, 'Champ inconnu.')
  assert.equal(validerContact({}).ok, false)
  assert.equal(validerContact(null).ok, false)
})

test('les durées et la question de suppression se lisent en français', () => {
  assert.deepEqual(CONSERVATIONS.map(libelleConservation), ['1 mois', '3 mois', '6 mois', '1 an', '2 ans'])
  assert.equal(questionSuppression({ nom: 'Marie Lebon', nbVocaux: 3 }), 'Supprimer « Marie Lebon » et ses 3 vocaux ?')
  assert.equal(questionSuppression({ nom: 'Marie Lebon', nbVocaux: 1 }), 'Supprimer « Marie Lebon » et son vocal ?')
  assert.equal(questionSuppression({ nom: 'Marie Lebon', nbVocaux: 0 }), 'Supprimer « Marie Lebon » ?')
})

test('l’écran Contacts propose l’ajout et une ligne par contact', () => {
  const sortie = String(contacts({ contacts: CONTACTS, erreurContact: '' }))
  assert.match(sortie, /<h1 style="[^"]*">Contacts<\/h1>/)
  assert.match(sortie, /<form data-submit="ajouter-contact"/)
  assert.match(sortie, /id="contact-nom" name="nom"[^>]*required/)
  assert.match(sortie, /id="contact-precision" name="precision"/)
  assert.match(sortie, /<button type="submit"[^>]*>.*Ajouter<\/button>/)
  assert.match(sortie, /aria-label="Nom" value="Marie Lebon" data-change="contact-nom" data-id="1"/)
  assert.match(sortie, /aria-label="Précision" value="Atelier Lebon" data-change="contact-precision" data-id="1"/)
  assert.match(sortie, /type="checkbox" data-change="contact-cloud" data-id="1">/)
  assert.match(sortie, /type="checkbox" data-change="contact-cloud" data-id="2" checked>/)
  assert.match(sortie, /Cloud autorisé/)
  assert.match(sortie, /data-change="contact-conservation" data-id="1"[^>]*>[\s\S]*?<option value="12" selected>1 an<\/option>/)
  assert.match(sortie, /3 vocaux/)
  assert.match(sortie, /1 vocal</)
  assert.equal(sortie.match(/data-action="supprimer-contact"/g).length, 2)
  assert.match(sortie, /Thierry &lt;b&gt;Hoarau&lt;\/b&gt;/)
  assert.doesNotMatch(sortie, /<b>Hoarau/)
})

test('l’écran Contacts explique la liste vide et affiche une erreur', () => {
  const sortie = String(contacts({ contacts: [], erreurContact: 'Le nom du contact est obligatoire.' }))
  assert.match(sortie, /Aucun contact pour l'instant/)
  assert.match(sortie, /role="alert"[^>]*>.*Le nom du contact est obligatoire\./)
})
