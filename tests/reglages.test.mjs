import assert from 'node:assert/strict'
import test from 'node:test'
import { MODELE_ANTHROPIC, REGLAGES_DEFAUT, cloudPermis, lireReglages, validerReglage } from '../src/shared/reglages.js'

test('les réglages par défaut suivent la spec', () => {
  assert.equal(MODELE_ANTHROPIC, 'claude-haiku-5-5')
  assert.deepEqual(REGLAGES_DEFAUT, {
    cloudActive: false,
    plafondEur: 10,
    tauxUsdEur: 0.92,
    modele: 'ggml-base.bin',
    ollamaAdresse: 'http://127.0.0.1:11434',
    ollamaModele: '',
    anthropicModele: 'claude-haiku-5-5',
  })
})

test('chaque réglage est validé avant d’être gardé', () => {
  assert.deepEqual(validerReglage('cloudActive', true), { ok: true, valeur: true })
  assert.deepEqual(validerReglage('plafondEur', '25'), { ok: true, valeur: 25 })
  assert.deepEqual(validerReglage('tauxUsdEur', 0.95), { ok: true, valeur: 0.95 })
  assert.deepEqual(validerReglage('ollamaAdresse', ' http://192.168.1.20:11434/ '), { ok: true, valeur: 'http://192.168.1.20:11434' })
  assert.deepEqual(validerReglage('ollamaModele', ' mistral '), { ok: true, valeur: 'mistral' })
  assert.equal(validerReglage('inconnu', 1).ok, false)
  assert.equal(validerReglage('openai', 'sk-123').ok, false)
  assert.equal(validerReglage('cloudActive', 'oui').ok, false)
  assert.equal(validerReglage('plafondEur', -1).ok, false)
  assert.equal(validerReglage('plafondEur', 1001).ok, false)
  assert.equal(validerReglage('plafondEur', 'abc').ok, false)
  assert.equal(validerReglage('plafondEur', '  ').ok, false)
  assert.deepEqual(validerReglage('tauxUsdEur', '0,95'), { ok: true, valeur: 0.95 })
  assert.equal(validerReglage('tauxUsdEur', 0).ok, false)
  assert.equal(validerReglage('modele', '../../etc/passwd').ok, false)
  assert.equal(validerReglage('ollamaAdresse', 'file:///etc/passwd').ok, false)
  assert.equal(validerReglage('anthropicModele', 'gpt-4').ok, false)
  assert.match(validerReglage('plafondEur', 2000).raison, /entre 0 et 1000/)
})

test('les réglages lus gardent seulement les valeurs valides', () => {
  assert.deepEqual(lireReglages({ cloudActive: true, plafondEur: 'n’importe quoi', inconnu: 3, openai: 'sk-x' }), { ...REGLAGES_DEFAUT, cloudActive: true })
  assert.deepEqual(lireReglages(null), REGLAGES_DEFAUT)
})

test('le cloud se refuse dans l’ordre : réglage, contact, clé', () => {
  const actif = { ...REGLAGES_DEFAUT, cloudActive: true }
  const cles = { openai: true, anthropic: false }
  assert.deepEqual(cloudPermis({ reglages: REGLAGES_DEFAUT, cles, contact: null }), { ok: false, raison: "Le cloud s'active dans Réglages." })
  assert.deepEqual(cloudPermis({ reglages: actif, cles, contact: { cloudAutorise: false } }), { ok: false, raison: 'Ce contact est en local obligatoire.' })
  assert.deepEqual(cloudPermis({ reglages: actif, cles: { openai: false }, contact: null }), { ok: false, raison: 'La clé OpenAI se règle dans Réglages.' })
  assert.deepEqual(cloudPermis({ reglages: actif, cles, contact: { cloudAutorise: true } }), { ok: true, raison: '' })
  assert.deepEqual(cloudPermis({ reglages: actif, cles: { anthropic: false }, contact: null, fournisseur: 'anthropic' }), { ok: false, raison: 'La clé Anthropic se règle dans Réglages.' })
})
