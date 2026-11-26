import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = await readFile(new URL('../src/backend/main.ts', import.meta.url), 'utf8')

test('le backend expose les fonctions de la couche 1', () => {
  for (const nom of ['demarrage', 'deposer', 'annuler', 'vocal']) assert.match(source, new RegExp(`async ${nom}\\(`))
  assert.match(source, /export const api = \{/)
  assert.match(source, /export async function init\(/)
})

test('le backend trouve ses dossiers par app.paths et jamais par import.meta.url', () => {
  assert.doesNotMatch(source, /import\.meta\.url/)
  assert.match(source, /await app\.paths\(\)/)
  assert.match(source, /vocaux\.db/)
  assert.match(source, /from 'tjs:sqlite'/)
})

test('les programmes tournent hors du processus et s’arrêtent sur annulation', () => {
  assert.match(source, /tjs\.spawn\(argv, \{ stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' \}\)/)
  assert.match(source, /kill\('SIGTERM'\)/)
  assert.match(source, /split\(\/\\r\\n\|\\r\|\\n\/\)/)
})
