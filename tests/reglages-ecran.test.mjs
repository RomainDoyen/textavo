import assert from 'node:assert/strict'
import test from 'node:test'
import { REGLAGES_DEFAUT } from '../src/shared/reglages.js'
import { reglages } from '../src/frontend/screens/reglages.js'

const ETAT = {
  reglages: { ...REGLAGES_DEFAUT, cloudActive: true, plafondEur: 25 },
  cles: { openai: true, anthropic: false },
  modeles: ['ggml-base.bin', 'ggml-tiny.bin'],
  depenses: { depenseEur: 1.5, plafondEur: 25, cloudActive: true },
  erreurReglages: '',
}

test('l’écran Réglages montre le cloud et son avertissement', () => {
  const sortie = String(reglages(ETAT))
  assert.match(sortie, /<h1 style="[^"]*">Réglages<\/h1>/)
  assert.match(sortie, /id="reglage-cloud" type="checkbox" role="switch" data-change="regler" data-nom="cloudActive" checked>/)
  assert.match(sortie, /L'audio part chez OpenAI pour la transcription et le texte chez Anthropic pour les résumés\./)
  assert.doesNotMatch(String(reglages({ ...ETAT, reglages: REGLAGES_DEFAUT })), /data-nom="cloudActive" checked/)
})

test('les clés ne sont jamais renvoyées dans la page', () => {
  const sortie = String(reglages(ETAT))
  assert.match(sortie, /id="cle-openai" type="password" autocomplete="off" value=""/)
  assert.match(sortie, /id="cle-anthropic" type="password" autocomplete="off" value=""/)
  assert.match(sortie, /data-action="enregistrer-cle" data-nom="openai"/)
  assert.match(sortie, /data-action="effacer-cle" data-nom="openai"/)
  assert.match(sortie, /data-action="effacer-cle" data-nom="anthropic" disabled/)
  assert.match(sortie, /Clé enregistrée/)
  assert.match(sortie, /Aucune clé/)
  assert.doesNotMatch(sortie, /sk-[A-Za-z0-9]/)
})

test('plafond, taux, modèles et résumés sont réglables', () => {
  const sortie = String(reglages(ETAT))
  assert.match(sortie, /id="reglage-plafond" type="number" min="0" max="1000" step="1" value="25" data-change="regler" data-nom="plafondEur"/)
  assert.match(sortie, /id="reglage-taux" type="number" min="0.1" max="10" step="0.01" value="0.92" data-change="regler" data-nom="tauxUsdEur"/)
  assert.match(sortie, /1,50 € dépensés ce mois-ci sur 25 €/)
  assert.match(sortie, /Modèle de transcription<\/div>\n<div style="[^"]*">Équilibré · base<\/div>/)
  assert.match(sortie, /data-action="changer-modele"[^>]*>Changer<\/button>/)
  assert.match(sortie, /id="reglage-ollama-adresse" type="url" value="http:\/\/127.0.0.1:11434" data-change="regler" data-nom="ollamaAdresse"/)
  assert.match(sortie, /id="reglage-ollama-modele" type="text" value="" placeholder="Premier modèle installé" data-change="regler" data-nom="ollamaModele"/)
  assert.match(sortie, /id="reglage-anthropic-modele" type="text" value="claude-haiku-5-5" data-change="regler" data-nom="anthropicModele"/)
})

test('sans modèle installé, la page le dit', () => {
  assert.match(String(reglages({ ...ETAT, modeles: [] })), /Aucun modèle installé\./)
})
