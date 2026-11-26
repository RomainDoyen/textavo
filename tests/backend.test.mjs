import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = await readFile(new URL('../src/backend/main.ts', import.meta.url), 'utf8')

const FONCTIONS = ['demarrage', 'deposer', 'annuler', 'vocal', 'historique', 'supprimerVocal', 'exporter']

test('le backend expose les fonctions attendues', () => {
  for (const nom of FONCTIONS) assert.match(source, new RegExp(`async ${nom}\\(`))
  assert.match(source, /export const api = \{/)
  assert.match(source, /export async function init\(/)
})

test('le backend trouve ses dossiers par app.paths et jamais par import.meta.url', () => {
  assert.doesNotMatch(source, /import\.meta\.url/)
  assert.match(source, /await app\.paths\(\)/)
  assert.match(source, /vocaux\.db/)
  assert.match(source, /from 'tjs:sqlite'/)
})

test('le backend reconnaît Windows pour trouver ses outils', () => {
  assert.match(source, /tjs\.env\.OS === 'Windows_NT'/)
  assert.match(source, /pathEnv: tjs\.env\.PATH \?\? tjs\.env\.Path/)
  assert.match(source, /windows: WINDOWS/)
})

test('les programmes tournent hors du processus et s’arrêtent sur annulation', () => {
  assert.match(source, /tjs\.spawn\(argv, \{ stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' \}\)/)
  assert.match(source, /kill\('SIGTERM'\)/)
  assert.match(source, /split\(\/\\r\\n\|\\r\|\\n\/\)/)
})
