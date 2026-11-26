// Extrait les écrans de « Maquette Vocaux.html » en pages HTML autonomes, sans le runtime du bundler.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'

const root = new URL('../', import.meta.url)
const source = new URL('Maquette Vocaux.html', root)
const target = new URL('docs/maquette/', root)
const names = ['nouveau', 'en-cours', 'resultat']

function scriptBlock(html, type) {
  const open = html.indexOf(`<script type="${type}">`)
  if (open === -1) throw new Error(`bloc ${type} introuvable`)
  const start = html.indexOf('>', open) + 1
  return JSON.parse(html.slice(start, html.indexOf('</script>', start)).trim())
}

function decode(entry) {
  const raw = Buffer.from(entry.data, 'base64')
  return entry.compressed ? gunzipSync(raw) : raw
}

function standalone(template, fontId) {
  const helmet = template.match(/<helmet>([\s\S]*?)<\/helmet>/)[1]
  const styles = [...helmet.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1])
  const appCss = styles.filter((css) => !css.includes('@font-face')).join('\n').trim()
  const title = template.match(/<title>([^<]*)<\/title>/)[1]
  const body = template
    .slice(template.indexOf('</helmet>') + '</helmet>'.length, template.lastIndexOf('</x-dc>'))
    .replaceAll(' sc-camel-view-box=', ' viewBox=')
    .replace(/<sc-raw-select\b/g, '<select')
    .replace(/<\/sc-raw-select>/g, '</select>')
    .trim()
  const font = [400, 500, 600]
    .map((weight) => `@font-face{font-family:'Inter';font-style:normal;font-weight:${weight};font-display:swap;src:url(inter-latin.woff2) format('woff2')}`)
    .join('\n')
  if (!template.includes(fontId)) throw new Error('police latine absente du gabarit')
  return `<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n<style>\n${font}\n${appCss}\n</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`
}

const outer = await readFile(source, 'utf8')
const manifest = scriptBlock(outer, '__bundler/manifest')
const order = scriptBlock(outer, '__bundler/page_order')
await mkdir(target, { recursive: true })

for (const [index, id] of order.entries()) {
  const page = decode(manifest[id]).toString('utf8')
  const inner = scriptBlock(page, '__bundler/manifest')
  const template = scriptBlock(page, '__bundler/template')
  const [fontId, fontEntry] = Object.entries(inner).find(([, entry]) => entry.mime === 'font/woff2')
  if (index === 0) await writeFile(new URL('inter-latin.woff2', target), decode(fontEntry))
  await writeFile(new URL(`${names[index]}.html`, target), standalone(template, fontId))
}

console.log(`${order.length} écrans écrits dans docs/maquette/`)
