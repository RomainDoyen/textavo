import assert from 'node:assert/strict'
import test from 'node:test'
import { etapesPreparation, preparation, totalATelecharger } from '../src/frontend/screens/preparation.js'

const MODELES = [
  { fichier: 'ggml-tiny.bin', libelle: 'Rapide', detail: 'tiny', taille: 77691713 },
  { fichier: 'ggml-base.bin', libelle: 'Équilibré', detail: 'base', taille: 147951465 },
  { fichier: 'ggml-small.bin', libelle: 'Précis', detail: 'small', taille: 487601967 },
]
const BASE = { phase: 'choix', modele: 'ggml-base.bin', modeles: MODELES, possible: true, installes: [], outilsPresents: false, tailleOutils: 10 * 1048576, progression: null, raison: '' }
const ecran = (p) => String(preparation({ preparation: { ...BASE, ...p } }))

test('le choix propose trois modèles, base cochée, et le total à télécharger', () => {
  const sortie = ecran({})
  assert.match(sortie, /<h1 style="[^"]*">Préparation de Textavo<\/h1>/)
  assert.match(sortie, /Textavo télécharge une seule fois ses outils de transcription\. Ensuite, tout fonctionne sans Internet et l'audio reste sur cet ordinateur\./)
  assert.match(sortie, /role="radiogroup"/)
  assert.equal(sortie.match(/role="radio"/g).length, 3)
  assert.match(sortie, /data-action="choisir-modele" data-modele="ggml-base.bin" aria-checked="true"/)
  assert.match(sortie, /data-modele="ggml-tiny.bin" aria-checked="false"/)
  assert.match(sortie, /Rapide · tiny · 74,1 Mo[\s\S]*le plus rapide, moins fidèle sur les noms propres/i)
  assert.match(sortie, /Équilibré · base · 141,1 Mo[\s\S]*Recommandé/)
  assert.match(sortie, /Précis · small · 465,0 Mo[\s\S]*plus lent, plus fidèle/i)
  assert.match(sortie, /Environ 151,1 Mo à télécharger, outils compris\./)
  assert.match(sortie, /data-action="installer"[^>]*>Installer<\/button>/)
  assert.doesNotMatch(sortie, /Navigation principale/)
})

test('le total ne compte que ce qui manque', () => {
  assert.equal(totalATelecharger({ ...BASE, outilsPresents: true, installes: ['ggml-base.bin'] }), 0)
  assert.equal(totalATelecharger({ ...BASE, outilsPresents: true, modele: 'ggml-tiny.bin' }), 77691713)
  assert.match(ecran({ outilsPresents: true, installes: ['ggml-base.bin'] }), /Rien à télécharger : ce modèle est déjà installé\./)
  assert.match(ecran({ outilsPresents: true, installes: ['ggml-base.bin'] }), /data-modele="ggml-base.bin"[\s\S]*?Installé/)
})

test('sans outils pour ce système, l’installation est impossible', () => {
  const sortie = ecran({ possible: false })
  assert.match(sortie, /Textavo ne propose pas encore ses outils pour ce système\./)
  assert.match(sortie, /data-action="installer" disabled/)
})

test('pendant l’installation, l’étape courante tourne et les précédentes sont cochées', () => {
  const progression = { etape: 'telechargement', fichier: 'ggml-base.bin', recus: 38 * 1048576, taille: 147951465, cumul: 65 * 1048576, total: 153 * 1048576, pourcent: 42.4 }
  const p = { ...BASE, phase: 'installation', progression }
  assert.deepEqual(etapesPreparation(p).map((e) => e.etat), ['fait', 'fait', 'fait', 'courant', 'a-faire', 'a-faire'])
  assert.equal(etapesPreparation(p)[3].libelle, 'Téléchargement du modèle « Équilibré »')
  const sortie = ecran(p)
  assert.match(sortie, /<span class="tourne"[^>]*><\/span>Téléchargement du modèle « Équilibré »/)
  assert.equal(sortie.match(/class="tourne"/g).length, 1)
  assert.match(sortie, /65,0 Mo sur 153,0 Mo/)
  assert.match(sortie, /role="progressbar"[^>]*aria-valuenow="42"/)
  assert.match(sortie, /data-action="annuler-installation"/)
  assert.deepEqual(etapesPreparation({ ...p, progression: null }).map((e) => e.etat), ['courant', 'a-faire', 'a-faire', 'a-faire', 'a-faire', 'a-faire'])
  assert.equal(etapesPreparation({ ...p, progression: { etape: 'telechargement', fichier: 'whisper.dll' } })[2].etat, 'courant')
  assert.equal(etapesPreparation({ ...p, progression: { etape: 'essai' } })[5].etat, 'courant')
})

test('une erreur s’affiche avec Réessayer, et la fin avec Commencer', () => {
  const erreur = ecran({ phase: 'erreur', raison: 'Pas de connexion à Internet. Vérifiez la connexion, puis réessayez.' })
  assert.match(erreur, /role="alert"[^>]*>.*Pas de connexion à Internet/)
  assert.match(erreur, /data-action="installer"[^>]*>Réessayer<\/button>/)
  assert.match(erreur, /data-action="revenir-choix"[^>]*>Changer de modèle<\/button>/)
  const pret = ecran({ phase: 'pret' })
  assert.match(pret, /Textavo est prêt/)
  assert.match(pret, /data-action="commencer"[^>]*>Commencer<\/button>/)
})

test('depuis Réglages, on peut revenir sans rien installer', () => {
  assert.match(ecran({ retour: 'reglages' }), /data-action="fermer-preparation"/)
  assert.doesNotMatch(ecran({}), /data-action="fermer-preparation"/)
})
