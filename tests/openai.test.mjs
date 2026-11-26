import assert from 'node:assert/strict'
import test from 'node:test'
import { ErreurHttp, demander } from '../src/backend/lib/http.js'
import { messageOpenAI, transcrireMorceau } from '../src/backend/lib/openai.js'

function fauxFetch(statut, corps) {
  const appels = []
  const fetch = async (url, options) => {
    appels.push({ url, options })
    return { ok: statut >= 200 && statut < 300, status: statut, text: async () => (typeof corps === 'string' ? corps : JSON.stringify(corps)) }
  }
  return { fetch, appels }
}

test('un morceau part en multipart vers gpt-transcribe', async () => {
  const { fetch, appels } = fauxFetch(200, { text: ' Bonjour Marie. ', languages: [{ code: 'fr' }], usage: { type: 'duration', seconds: 30 } })
  const r = await transcrireMorceau({ fetch, cle: 'sk-test', octets: new Uint8Array([1, 2, 3]), nom: 'morceau-1.wav' })
  assert.deepEqual(r, { texte: 'Bonjour Marie.', langue: 'fr' })
  const [{ url, options }] = appels
  assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions')
  assert.equal(options.method, 'POST')
  assert.equal(options.headers.Authorization, 'Bearer sk-test')
  assert.equal(options.body.get('model'), 'gpt-transcribe')
  assert.equal(options.body.get('response_format'), 'json')
  const fichier = options.body.get('file')
  assert.equal(fichier.name, 'morceau-1.wav')
  assert.equal(fichier.type, 'audio/wav')
  assert.equal(fichier.size, 3)
})

test('sans langue détectée, la langue reste inconnue', async () => {
  const { fetch } = fauxFetch(200, { text: 'Oui.', languages: [] })
  assert.deepEqual(await transcrireMorceau({ fetch, cle: 'k', octets: new Uint8Array(), nom: 'm.wav' }), { texte: 'Oui.', langue: null })
})

test('les erreurs HTTP gardent le statut et le message du fournisseur', async () => {
  await assert.rejects(demander(fauxFetch(401, { error: { message: 'Incorrect API key provided' } }).fetch, 'https://x'), (e) => e instanceof ErreurHttp && e.statut === 401 && e.message === 'Incorrect API key provided')
  await assert.rejects(demander(fauxFetch(502, '<html>Bad gateway</html>').fetch, 'https://x'), (e) => e.statut === 502)
  await assert.rejects(demander(async () => { throw new TypeError('fetch failed') }, 'https://x'), (e) => e.statut === 0)
  const controleur = new AbortController()
  controleur.abort()
  await assert.rejects(demander(async () => { throw new DOMException('aborted', 'AbortError') }, 'https://x', { signal: controleur.signal }), (e) => !(e instanceof ErreurHttp))
})

test('les erreurs OpenAI sont dites en français', () => {
  assert.equal(messageOpenAI(new ErreurHttp(401, 'x')), 'Clé OpenAI refusée. Vérifiez-la dans Réglages.')
  assert.match(messageOpenAI(new ErreurHttp(429, 'x')), /limite les envois/)
  assert.match(messageOpenAI(new ErreurHttp(503, 'x')), /indisponible/)
  assert.equal(messageOpenAI(new ErreurHttp(0, 'x')), 'Pas de connexion à Internet.')
  assert.match(messageOpenAI(new ErreurHttp(400, 'Audio file is too short')), /HTTP 400.*Audio file is too short/)
})
