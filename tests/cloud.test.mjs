import assert from 'node:assert/strict'
import test from 'node:test'
import { CONFIRMATION_REQUISE, creerPipeline } from '../src/backend/lib/pipeline.js'
import { coutTranscriptionUsd, versEur } from '../src/shared/couts.js'
import { attendre, fauxIo, reponsesOpenAI, scenarioCloud, scenarioLocal, texte } from './fakes.mjs'

const CHEMIN = '/in/Vocal_Marie.m4a'
const ACTIF = { cloudActive: true }
const CLES = { openai: 'sk-test' }
const TROIS = [texte('Bonjour, c’est Marie.'), texte('On avait dit le douze décembre.', 'fr'), texte('Rappelle-moi.', 'en')]

function ioCloud({ reponses = TROIS, reglages = ACTIF, cles = CLES, ...reste } = {}) {
  const reseau = reponsesOpenAI(reponses)
  const io = fauxIo({ scenario: scenarioCloud(), reglages, cles, fetch: reseau.fetch, ...reste })
  return { io, appels: reseau.appels }
}

const deposerCloud = (io, champs = {}) => creerPipeline(io).deposer({ chemin: CHEMIN, moteur: 'cloud', confirme: true, ...champs })

test('le cloud est refusé sans réglage, sans clé, sans confirmation ou pour un contact local', async () => {
  assert.deepEqual(await deposerCloud(ioCloud({ reglages: {} }).io), { ok: false, raison: "Le cloud s'active dans Réglages." })
  assert.deepEqual(await deposerCloud(ioCloud({ cles: {} }).io), { ok: false, raison: 'La clé OpenAI se règle dans Réglages.' })
  assert.deepEqual(await deposerCloud(ioCloud().io, { confirme: false }), { ok: false, raison: CONFIRMATION_REQUISE })
  const { io, appels } = ioCloud()
  const contactId = io.repo.creerContact({ nom: 'Nadia Payet', precision: '', cloudAutorise: false })
  assert.deepEqual(await deposerCloud(io, { contactId }), { ok: false, raison: 'Ce contact est en local obligatoire.' })
  assert.equal(appels.length, 0)
  assert.deepEqual(io.lances, [])
})

test('au-delà du plafond, rien ne part et rien ne reste', async () => {
  const { io, appels } = ioCloud({ reglages: { ...ACTIF, plafondEur: 0.001 } })
  const r = await deposerCloud(io)
  assert.equal(r.ok, false)
  assert.match(r.raison, /il reste 0,001 € sur le plafond du mois/)
  assert.equal(appels.length, 0)
  assert.deepEqual(io.supprimes, ['/tmp/vocaux-1'])
  assert.equal(io.repo.depensesDepuis(0), 0)
})

test('chaque morceau devient un segment aux temps du fichier d’origine', async () => {
  const { io, appels } = ioCloud()
  const r = await deposerCloud(io)
  assert.deepEqual(r, { ok: true, id: 1, cache: false })
  const vocal = io.repo.lireVocal(1)
  assert.deepEqual(vocal.segments, [
    { debut: 0, fin: 28.5, texte: 'Bonjour, c’est Marie.' },
    { debut: 28.5, fin: 61, texte: 'On avait dit le douze décembre.' },
    { debut: 61, fin: 90, texte: 'Rappelle-moi.' },
  ])
  assert.equal(vocal.langue, 'fr')
  assert.equal(vocal.moteur, 'cloud')
  assert.equal(vocal.modele, 'gpt-transcribe')
  assert.ok(Math.abs(vocal.coutEur - versEur(coutTranscriptionUsd(90), 0.92)) < 1e-12)
  assert.deepEqual(appels.map((a) => a.fichier), ['morceau-1.wav', 'morceau-2.wav', 'morceau-3.wav'])
  assert.equal(io.repo.appelsDuVocal(1).length, 3)
  assert.deepEqual([...io.files.keys()], [CHEMIN])
  assert.deepEqual(io.supprimes, ['/tmp/vocaux-1'])
  const dernier = io.pousses.filter((p) => p.nom === 'travail').at(-1).donnees
  assert.deepEqual([dernier.segmentsFaits, dernier.segmentsTotal, dernier.moteur], [3, 3, 'cloud'])
})

test('un morceau a droit à un second essai', async () => {
  const { io, appels } = ioCloud({ reponses: [{ statut: 500 }, ...TROIS] })
  assert.equal((await deposerCloud(io)).ok, true)
  assert.equal(appels.length, 4)
})

test('deux échecs arrêtent tout, mais les minutes envoyées restent comptées', async () => {
  const { io, appels } = ioCloud({ reponses: [TROIS[0], 'reseau', 'reseau'] })
  const r = await deposerCloud(io)
  assert.equal(r.ok, false)
  assert.match(r.raison, /Pas de connexion à Internet/)
  assert.equal(appels.length, 3)
  assert.equal(io.repo.derniersVocaux(5).length, 0)
  assert.ok(Math.abs(io.repo.depensesDepuis(0) - versEur(coutTranscriptionUsd(28.5), 0.92)) < 1e-12)
  assert.deepEqual([...io.files.keys()], [CHEMIN])
})

test('une clé refusée ne se réessaie pas', async () => {
  const { io, appels } = ioCloud({ reponses: [{ statut: 401, corps: { error: { message: 'Incorrect API key' } } }] })
  assert.deepEqual(await deposerCloud(io), { ok: false, raison: 'Clé OpenAI refusée. Vérifiez-la dans Réglages.' })
  assert.equal(appels.length, 1)
  assert.equal(io.repo.depensesDepuis(0), 0)
})

test('annuler entre deux morceaux n’envoie plus rien', async () => {
  let pipeline = null
  const { io, appels } = ioCloud({
    reponses: [async () => {
      pipeline.annuler()
      return { ok: true, status: 200, text: async () => JSON.stringify({ text: 'Bonjour.', languages: [] }) }
    }],
  })
  pipeline = creerPipeline(io)
  const r = await pipeline.deposer({ chemin: CHEMIN, moteur: 'cloud', confirme: true })
  assert.equal(r.annule, true)
  assert.equal(appels.length, 1)
  assert.equal(io.repo.derniersVocaux(5).length, 0)
  assert.deepEqual([...io.files.keys()], [CHEMIN])
})

test('un échec local propose le cloud seulement s’il est permis', async () => {
  const permis = fauxIo({ scenario: scenarioLocal({ echecWhisper: true }), reglages: ACTIF, cles: CLES })
  assert.equal((await creerPipeline(permis).deposer({ chemin: CHEMIN })).proposeCloud, true)
  const refuse = fauxIo({ scenario: scenarioLocal({ echecWhisper: true }) })
  assert.equal((await creerPipeline(refuse).deposer({ chemin: CHEMIN })).proposeCloud, undefined)
})

test('l’estimation donne la durée, le coût et le reste du plafond', async () => {
  const { io } = ioCloud()
  const pipeline = creerPipeline(io)
  const estimation = await pipeline.estimer({ chemin: CHEMIN })
  assert.equal(estimation.ok, true)
  assert.equal(estimation.duree, 90)
  assert.ok(Math.abs(estimation.coutEur - versEur(coutTranscriptionUsd(90), 0.92)) < 1e-12)
  assert.deepEqual([estimation.resteEur, estimation.refuse, estimation.cache], [10, false, false])
  await pipeline.deposer({ chemin: CHEMIN, moteur: 'cloud', confirme: true })
  assert.deepEqual(await pipeline.estimer({ chemin: CHEMIN }), { ok: true, cache: true, id: 1 })
  const serre = ioCloud({ reglages: { ...ACTIF, plafondEur: 0.001 } }).io
  const refus = await creerPipeline(serre).estimer({ chemin: CHEMIN })
  assert.equal(refus.refuse, true)
  assert.match(refus.raison, /plafond du mois/)
  assert.equal((await creerPipeline(ioCloud({ reglages: {} }).io).estimer({ chemin: CHEMIN })).raison, "Le cloud s'active dans Réglages.")
})

test('les étapes du cloud se suivent comme en local', async () => {
  const { io } = ioCloud()
  const enCours = deposerCloud(io)
  await attendre(() => io.pousses.some((p) => p.donnees.etape === 'transcription'))
  await enCours
  const etapes = [...new Set(io.pousses.filter((p) => p.nom === 'travail').map((p) => p.donnees.etape))]
  assert.deepEqual(etapes, ['empreinte', 'conversion', 'transcription', 'enregistrement'])
})
