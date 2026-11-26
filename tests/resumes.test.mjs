import assert from 'node:assert/strict'
import test from 'node:test'
import { creerResumes } from '../src/backend/lib/resumes.js'
import { fauxIo } from './fakes.mjs'

const PHRASE = 'Bonjour, c’est Marie de l’atelier Lebon, on avait dit livraison le douze décembre pour le devis sur papier mat, rappelle-moi vite.'
const LONG = Array.from({ length: 8 }, (_, i) => ({ debut: i * 15, fin: (i + 1) * 15, texte: PHRASE }))

function anthropic(reponses) {
  const appels = []
  const fetch = async (url, options) => {
    appels.push({ url, corps: JSON.parse(options.body) })
    const r = reponses.length > 1 ? reponses.shift() : reponses[0]
    if (r === 'reseau') throw new TypeError('fetch failed')
    return { ok: r.statut >= 200 && r.statut < 300, status: r.statut, text: async () => JSON.stringify(r.corps ?? {}) }
  }
  return { fetch, appels }
}

const CLAUDE = { statut: 200, corps: { content: [{ type: 'text', text: '- Livraison le 12 décembre\n- Devis sur papier mat\n- Rappeler Marie' }], usage: { input_tokens: 1200, output_tokens: 80 } } }

function preparer({ segments = LONG, duree = 120, contact, reglages = { cloudActive: true }, cles = { anthropic: 'sk-ant-test' }, reponses = [CLAUDE] } = {}) {
  const { fetch, appels } = anthropic(reponses)
  const io = fauxIo({ reglages, cles, fetch })
  const contactId = contact ? io.repo.creerContact(contact) : null
  const vocalId = io.repo.enregistrerVocal({ empreinte: 'e', nom: 'Vocal_Marie.m4a', duree, langue: 'fr', contactId, moteur: 'local', modele: 'ggml-base.bin', coutEur: 0, segments, creeLe: 1 })
  return { io, appels, vocalId, resumes: creerResumes(io) }
}

test('un résumé Claude confirmé est enregistré avec son coût réel', async () => {
  const { io, appels, vocalId, resumes } = preparer()
  const r = await resumes.resumer({ vocalId, origine: 'cloud', confirme: true })
  assert.equal(r.ok, true)
  assert.equal(appels.length, 1)
  assert.equal(appels[0].corps.model, 'claude-haiku-5-5')
  const [resume] = io.repo.lireVocal(vocalId).resumes
  assert.equal(resume.origine, 'cloud')
  assert.equal(resume.texte, 'Livraison le 12 décembre\nDevis sur papier mat\nRappeler Marie')
  assert.equal(resume.modele, 'claude-haiku-5-5')
  const attenduEur = ((1200 * 0.1 + 80 * 0.5) / 1_000_000) * 0.92
  assert.ok(Math.abs(resume.coutEur - attenduEur) < 1e-12)
  const [appel] = io.repo.appelsDuVocal(vocalId)
  assert.deepEqual({ ...appel, coutEur: Math.round(appel.coutEur * 1e9) }, { fournisseur: 'anthropic', unite: 'jetons', quantite: 1280, coutEur: Math.round(attenduEur * 1e9), creeLe: appel.creeLe })
  assert.deepEqual(io.repo.chercherVocaux({ fts: '"rappeler"' }).map((v) => v.id), [vocalId])
})

test('le cloud refuse sans confirmation, sans clé, hors cloud ou pour un contact local', async () => {
  const sans = preparer()
  assert.deepEqual(await sans.resumes.resumer({ vocalId: sans.vocalId, origine: 'cloud' }), { ok: false, raison: "L'envoi au cloud doit être confirmé." })
  const cle = preparer({ cles: {} })
  assert.equal((await cle.resumes.resumer({ vocalId: cle.vocalId, origine: 'cloud', confirme: true })).raison, 'La clé Anthropic se règle dans Réglages.')
  const inactif = preparer({ reglages: {} })
  assert.equal((await inactif.resumes.resumer({ vocalId: inactif.vocalId, origine: 'cloud', confirme: true })).raison, "Le cloud s'active dans Réglages.")
  const local = preparer({ contact: { nom: 'Marie Lebon', cloudAutorise: false } })
  assert.equal((await local.resumes.resumer({ vocalId: local.vocalId, origine: 'cloud', confirme: true })).raison, 'Ce contact est en local obligatoire.')
  for (const cas of [sans, cle, inactif, local]) assert.equal(cas.appels.length, 0)
})

test('le plafond bloque un résumé trop cher sans rien envoyer', async () => {
  const { appels, vocalId, resumes } = preparer({ reglages: { cloudActive: true, plafondEur: 0 } })
  const estimation = await resumes.estimer({ vocalId })
  assert.equal(estimation.ok, true)
  assert.equal(estimation.refuse, true)
  const r = await resumes.resumer({ vocalId, origine: 'cloud', confirme: true })
  assert.equal(r.ok, false)
  assert.match(r.raison, /Ce résumé coûterait environ .* et il reste 0,00 € sur le plafond du mois\. Rien n'a été envoyé\./)
  assert.equal(appels.length, 0)
})

test('l’estimation suit le texte nettoyé et le taux des réglages', async () => {
  const { vocalId, resumes } = preparer({ reglages: { cloudActive: true, tauxUsdEur: 1 } })
  const e = await resumes.estimer({ vocalId })
  assert.equal(e.ok, true)
  assert.equal(e.refuse, false)
  assert.equal(e.resteEur, 10)
  assert.ok(e.coutEur > 0 && e.coutEur < 0.001)
})

test('un second résumé de la même origine est refusé', async () => {
  const { appels, vocalId, resumes } = preparer()
  await resumes.resumer({ vocalId, origine: 'cloud', confirme: true })
  assert.equal((await resumes.resumer({ vocalId, origine: 'cloud', confirme: true })).raison, 'Ce vocal a déjà un résumé par Claude.')
  assert.equal((await resumes.estimer({ vocalId })).raison, 'Ce vocal a déjà un résumé par Claude.')
  assert.equal(appels.length, 1)
})

test('un vocal trop court n’est pas résumé', async () => {
  const { appels, vocalId, resumes } = preparer({ segments: LONG.slice(0, 2), duree: 30 })
  assert.equal((await resumes.resumer({ vocalId, origine: 'local' })).raison, "Le résumé demande au moins 150 mots et une minute d'audio.")
  assert.equal((await resumes.estimer({ vocalId })).ok, false)
  assert.equal(appels.length, 0)
})

test('le résumé local passe par Ollama et ne coûte rien', async () => {
  const { io, appels, vocalId, resumes } = preparer({
    reglages: { ollamaAdresse: 'http://127.0.0.1:11434', ollamaModele: 'mistral' },
    cles: {},
    reponses: [{ statut: 200, corps: { response: '- Livraison le 12 décembre\n- Rappeler Marie' } }],
  })
  const r = await resumes.resumer({ vocalId, origine: 'local' })
  assert.equal(r.ok, true)
  assert.equal(appels[0].url, 'http://127.0.0.1:11434/api/generate')
  const [resume] = io.repo.lireVocal(vocalId).resumes
  assert.deepEqual({ origine: resume.origine, texte: resume.texte, modele: resume.modele, coutEur: resume.coutEur }, { origine: 'local', texte: 'Livraison le 12 décembre\nRappeler Marie', modele: 'mistral', coutEur: 0 })
  assert.deepEqual(io.repo.appelsDuVocal(vocalId), [])
})

test('Ollama absent laisse le vocal sans résumé ni appel au cloud', async () => {
  const { io, appels, vocalId, resumes } = preparer({ reglages: { cloudActive: true, ollamaModele: 'mistral' }, reponses: ['reseau'] })
  const r = await resumes.resumer({ vocalId, origine: 'local' })
  assert.deepEqual(r, { ok: false, raison: 'Ollama ne répond pas à http://127.0.0.1:11434. Lancez Ollama, puis réessayez.' })
  assert.ok(appels.every((a) => !a.url.includes('anthropic')))
  assert.deepEqual(io.repo.lireVocal(vocalId).resumes, [])
})

test('une erreur Claude est traduite et rien n’est inscrit', async () => {
  const { io, vocalId, resumes } = preparer({ reponses: [{ statut: 401, corps: { error: { message: 'invalid x-api-key' } } }] })
  const r = await resumes.resumer({ vocalId, origine: 'cloud', confirme: true })
  assert.deepEqual(r, { ok: false, raison: 'Clé Anthropic refusée. Vérifiez-la dans Réglages.' })
  assert.deepEqual(io.repo.appelsDuVocal(vocalId), [])
  assert.equal(io.repo.depensesDepuis(0), 0)
})

test('une origine inconnue ou un vocal absent sont refusés', async () => {
  const { vocalId, resumes } = preparer()
  assert.equal((await resumes.resumer({ vocalId, origine: 'gpt' })).ok, false)
  assert.equal((await resumes.resumer({ vocalId: 999, origine: 'local' })).raison, 'Vocal introuvable.')
})
