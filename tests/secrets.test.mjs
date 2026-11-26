import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { ouvrirDepot } from '../src/backend/lib/db.js'
import { lireReglages, validerReglage } from '../src/shared/reglages.js'

const racine = new URL('../src/', import.meta.url)
const sources = (dossier) =>
  readdirSync(new URL(dossier, racine), { recursive: true })
    .filter((nom) => /\.(js|ts)$/.test(nom))
    .map((nom) => ({ nom: `${dossier}${nom}`, texte: readFileSync(new URL(`${dossier}${nom}`, racine), 'utf8') }))
const TOUT = [...sources('backend/'), ...sources('shared/'), ...sources('frontend/')]
const APPEL_SECRETS = /\bsecrets\.(get|set|delete)\s*\(/g

test('app.secrets est appelé seulement dans main.ts, avec openai et anthropic', () => {
  const appelants = TOUT.filter((f) => APPEL_SECRETS.test(f.texte) && (APPEL_SECRETS.lastIndex = 0, true)).map((f) => f.nom)
  assert.deepEqual(appelants, ['backend/main.ts'])
  const main = TOUT.find((f) => f.nom === 'backend/main.ts').texte
  assert.match(main, /const SECRETS = \['openai', 'anthropic'\]/)
  const litterales = [...main.matchAll(/lireSecret\(app, '([a-z]+)'\)/g)].map((m) => m[1])
  assert.deepEqual([...new Set(litterales)].sort(), ['anthropic', 'openai'])
  assert.match(main, /if \(!SECRETS\.includes\(nom\)\) return/)
})

test('les clés ne passent jamais par les réglages', () => {
  for (const nom of ['openai', 'anthropic', 'cle', 'apiKey']) assert.deepEqual(validerReglage(nom, 'sk-test'), { ok: false, raison: 'Réglage inconnu.' })
  const lus = lireReglages({ openai: 'sk-test', anthropic: 'sk-ant-test', cloudActive: true })
  assert.equal(JSON.stringify(lus).includes('sk-'), false)
  const main = TOUT.find((f) => f.nom === 'backend/main.ts').texte
  assert.match(main, /openai: Boolean\(await lireSecret\(app, 'openai'\)\), anthropic: Boolean\(await lireSecret\(app, 'anthropic'\)\)/)
})

test('aucune colonne de la base ne peut recevoir une clé', () => {
  const db = new DatabaseSync(':memory:')
  ouvrirDepot(db)
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'recherche_%' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name)
  assert.ok(tables.includes('reglages') && tables.includes('contacts'))
  for (const table of tables) {
    for (const { name } of db.prepare(`SELECT name FROM pragma_table_info(?)`).all(table)) {
      assert.doesNotMatch(name, /^cle$|key|secret|token/i, `${table}.${name}`)
    }
  }
})

test('la page ne garde rien en local et ne touche pas aux secrets', () => {
  for (const f of sources('frontend/')) {
    assert.doesNotMatch(f.texte, /localStorage|sessionStorage|indexedDB/, f.nom)
    assert.doesNotMatch(f.texte, /tiny\.store/, f.nom)
    assert.doesNotMatch(f.texte, /secrets/, f.nom)
  }
})

test('aucune clé ne s’écrit dans un journal', () => {
  for (const f of sources('backend/')) {
    assert.doesNotMatch(f.texte, /console\.(log|info|warn|error|debug)\([^)]*\bcle\b/, f.nom)
  }
})
