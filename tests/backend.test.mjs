import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = await readFile(new URL('../src/backend/main.ts', import.meta.url), 'utf8')

const FONCTIONS = ['demarrage', 'deposer', 'annuler', 'vocal', 'historique', 'supprimerVocal', 'exporter', 'estimer', 'reglages', 'regler', 'enregistrerCle', 'depenses', 'creerContact', 'modifierContact', 'supprimerContact', 'estimerResume', 'resumer', 'installation', 'installer', 'annulerInstallation']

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

test('l’installation télécharge vers le dossier de données et retient le modèle', () => {
  assert.match(source, /racine: chemins\.data/)
  assert.match(source, /rendreExecutable: \(chemin: string\) => tjs\.chmod\(chemin, 0o755\)/)
  assert.match(source, /ouvrirAjout: \(chemin: string\) => tjs\.open\(chemin, 'a'\)/)
  assert.match(source, /depot: tjs\.env\.TEXTAVO_OUTILS_URL \|\| DEPOT/)
  assert.match(source, /miroirModeles: tjs\.env\.TEXTAVO_MODELES_URL/)
  assert.match(source, /if \(r\.ok\) depot\.ecrireReglage\('modele', modele\)/)
  assert.match(source, /if \(installationEnCours\) return/)
  assert.match(source, /installation: manque\.length \? await infosInstallation\(etatApp\) : null/)
})

test('le backend purge au lancement puis toutes les 24 heures', () => {
  assert.match(source, /depot\.purger\(Date\.now\(\)\)/)
  assert.match(source, /\n  purger\(\)\n  setInterval\(purger, 24 \* 60 \* 60 \* 1000\)/)
})

test('les clés passent seulement par app.secrets, sous deux noms', () => {
  assert.match(source, /const SECRETS = \['openai', 'anthropic'\]/)
  assert.match(source, /app\.secrets\.set\(nom, valeur\)/)
  assert.match(source, /app\.secrets\.delete\(nom\)/)
  assert.doesNotMatch(source, /ecrireReglage\([^)]*valeur\.trim/)
  assert.match(source, /if \(!SECRETS\.includes\(nom\)\)/)
})

test('les programmes tournent hors du processus et s’arrêtent sur annulation', () => {
  assert.match(source, /tjs\.spawn\(argv, \{ stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' \}\)/)
  assert.match(source, /kill\('SIGTERM'\)/)
  assert.match(source, /split\(\/\\r\\n\|\\r\|\\n\/\)/)
})
