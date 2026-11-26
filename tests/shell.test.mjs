import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import test from 'node:test'

const racine = new URL('../', import.meta.url)
const lire = (chemin) => readFile(new URL(chemin, racine), 'utf8')

test('tinyjs.json décrit Textavo', async () => {
  const cfg = JSON.parse(await lire('tinyjs.json'))
  assert.equal(cfg.$schema, 'https://tinyjs.app/schema/tinyjs.schema.json')
  assert.equal(cfg.name, 'textavo')
  assert.equal(cfg.title, 'Textavo')
  assert.equal(cfg.id, 'app.vocaux.desk')
  assert.equal(cfg.size, '1280x820')
  assert.deepEqual(cfg.frontend, { dir: 'src/frontend' })
})

test('la page charge Inter et les styles de base de la maquette', async () => {
  const css = await lire('src/frontend/styles.css')
  assert.match(css, /font-family:'Inter'/)
  assert.match(css, /url\(fonts\/inter-latin\.woff2\)/)
  assert.match(css, /svg\.i\{fill:none;stroke:currentColor;stroke-width:1\.75/)
  assert.match(css, /mark\{background:#FEF0C7/)
  assert.ok((await stat(new URL('src/frontend/fonts/inter-latin.woff2', racine))).size > 40000)
  const page = await lire('src/frontend/index.html')
  assert.match(page, /<html lang="fr">/)
  assert.match(page, /<title>Textavo<\/title>/)
  assert.match(page, /href="styles\.css"/)
  assert.match(page, /<script type="module" src="app\.js"><\/script>/)
})

test('la maquette extraite est présente', async () => {
  for (const nom of ['nouveau', 'en-cours', 'resultat']) {
    assert.match(await lire(`docs/maquette/${nom}.html`), /<aside /)
  }
})
