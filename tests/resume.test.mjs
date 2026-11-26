import assert from 'node:assert/strict'
import test from 'node:test'
import { consigne, lirePuces, nettoyerTexte, seuilResume } from '../src/shared/resume.js'
import { ErreurHttp } from '../src/backend/lib/http.js'
import { messageAnthropic, resumerAnthropic } from '../src/backend/lib/anthropic.js'
import { resumerOllama } from '../src/backend/lib/ollama.js'

function fauxFetch(reponses) {
  const appels = []
  const fetch = async (url, options = {}) => {
    appels.push({ url, options, corps: options.body ? JSON.parse(options.body) : null })
    const r = reponses.length > 1 ? reponses.shift() : reponses[0]
    if (r === 'reseau') throw new TypeError('fetch failed')
    return { ok: r.statut >= 200 && r.statut < 300, status: r.statut, text: async () => JSON.stringify(r.corps ?? {}) }
  }
  return { fetch, appels }
}

const mots = (n) => Array.from({ length: n }, (_, i) => `mot${i}`).join(' ')

test('le texte perd ses hésitations isolées et ses blancs répétés', () => {
  assert.equal(nettoyerTexte('Euh bonjour,  euh, c’est Marie. Hum… le heu devis   euhh ?'), 'bonjour, c’est Marie. le devis ?')
  assert.equal(nettoyerTexte('Le Humour et la heuristique restent.'), 'Le Humour et la heuristique restent.')
  assert.equal(nettoyerTexte(''), '')
})

test('le résumé demande 150 mots et une minute d’audio', () => {
  const raison = 'Le résumé demande au moins 150 mots et une minute d\'audio.'
  assert.deepEqual(seuilResume({ texte: mots(150), duree: 60 }), { ok: true, raison: '' })
  assert.deepEqual(seuilResume({ texte: mots(149), duree: 600 }), { ok: false, raison })
  assert.deepEqual(seuilResume({ texte: mots(400), duree: 59 }), { ok: false, raison })
})

test('la consigne demande des puces en français sur l’essentiel', () => {
  const c = consigne('Livraison le douze décembre.')
  assert.match(c, /3 à 5 puces/)
  assert.match(c, /français/)
  assert.match(c, /demandes, les dates, les montants/)
  assert.match(c, /Livraison le douze décembre\./)
})

test('les puces se lisent quel que soit leur marqueur', () => {
  assert.deepEqual(lirePuces('Voici le résumé :\n- Livraison le **12 décembre**\n• Devis à refaire\n2. Rappeler Marie\n\n* Papier mat'), ['Livraison le 12 décembre', 'Devis à refaire', 'Rappeler Marie', 'Papier mat'])
  assert.deepEqual(lirePuces('Résumé :\nLivraison le 12.\nDevis à refaire.'), ['Livraison le 12.', 'Devis à refaire.'])
  assert.deepEqual(lirePuces('- a\n- b\n- c\n- d\n- e\n- f'), ['a', 'b', 'c', 'd', 'e'])
  assert.deepEqual(lirePuces(''), [])
})

test('Claude reçoit la consigne et renvoie le texte et les jetons', async () => {
  const { fetch, appels } = fauxFetch([{ statut: 200, corps: { content: [{ type: 'thinking', thinking: 'x' }, { type: 'text', text: '- Livraison le 12' }, { type: 'text', text: '\n- Devis' }], usage: { input_tokens: 812, output_tokens: 64 } } }])
  const r = await resumerAnthropic({ fetch, cle: 'sk-ant-test', modele: 'claude-haiku-5-5', texte: 'Bonjour.' })
  assert.deepEqual(r, { texte: '- Livraison le 12\n- Devis', entree: 812, sortie: 64 })
  const [{ url, options, corps }] = appels
  assert.equal(url, 'https://api.anthropic.com/v1/messages')
  assert.equal(options.method, 'POST')
  assert.equal(options.headers['x-api-key'], 'sk-ant-test')
  assert.equal(options.headers['anthropic-version'], '2023-06-01')
  assert.equal(options.headers['content-type'], 'application/json')
  assert.equal(corps.model, 'claude-haiku-5-5')
  assert.equal(corps.max_tokens, 600)
  assert.deepEqual(corps.messages, [{ role: 'user', content: consigne('Bonjour.') }])
})

test('les erreurs Anthropic sont dites en français', () => {
  assert.equal(messageAnthropic(new ErreurHttp(401, 'invalid x-api-key')), 'Clé Anthropic refusée. Vérifiez-la dans Réglages.')
  assert.match(messageAnthropic(new ErreurHttp(429, 'x')), /limite les envois/)
  assert.match(messageAnthropic(new ErreurHttp(529, 'Overloaded')), /indisponible/)
  assert.equal(messageAnthropic(new ErreurHttp(0, 'x')), 'Pas de connexion à Internet.')
  assert.match(messageAnthropic(new ErreurHttp(400, 'model: not found')), /HTTP 400.*model: not found/)
})

test('Ollama prend le premier modèle installé quand aucun n’est choisi', async () => {
  const { fetch, appels } = fauxFetch([{ statut: 200, corps: { models: [{ name: 'mistral:latest' }, { name: 'llama3' }] } }, { statut: 200, corps: { response: '- Livraison le 12' } }])
  const r = await resumerOllama({ fetch, adresse: 'http://127.0.0.1:11434', modele: '', texte: 'Bonjour.' })
  assert.deepEqual(r, { texte: '- Livraison le 12', modele: 'mistral:latest' })
  assert.equal(appels[0].url, 'http://127.0.0.1:11434/api/tags')
  assert.equal(appels[1].url, 'http://127.0.0.1:11434/api/generate')
  assert.deepEqual(appels[1].corps, { model: 'mistral:latest', prompt: consigne('Bonjour.'), stream: false })
})

test('Ollama absent ou vide renvoie une explication, sans repli sur le cloud', async () => {
  const absent = fauxFetch(['reseau'])
  await assert.rejects(resumerOllama({ fetch: absent.fetch, adresse: 'http://127.0.0.1:11434', modele: 'mistral', texte: 'x' }), { message: 'Ollama ne répond pas à http://127.0.0.1:11434. Lancez Ollama, puis réessayez.' })
  assert.ok(absent.appels.every((a) => a.url.startsWith('http://127.0.0.1:11434/')))
  await assert.rejects(resumerOllama({ fetch: fauxFetch([{ statut: 200, corps: { models: [] } }]).fetch, adresse: 'http://h:1', modele: '', texte: 'x' }), /Aucun modèle n'est installé dans Ollama/)
  await assert.rejects(resumerOllama({ fetch: fauxFetch([{ statut: 404, corps: { error: 'model "zz" not found' } }]).fetch, adresse: 'http://h:1', modele: 'zz', texte: 'x' }), /Le modèle zz n'est pas installé dans Ollama/)
})
