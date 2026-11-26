import assert from 'node:assert/strict'
import test from 'node:test'
import { AUCUNE_PAROLE, DEJA_EN_COURS, FORMAT_REFUSE, creerPipeline, pourcentGlobal } from '../src/backend/lib/pipeline.js'
import { SEGMENTS, attendre, fauxIo, scenarioLocal } from './fakes.mjs'

const CHEMIN = '/in/Vocal_Marie.m4a'
const lancesWhisper = (io) => io.lances.filter((argv) => argv[0].endsWith('whisper-cli'))

test('un vocal local est converti, transcrit et enregistré sans garder l’audio', async () => {
  const io = fauxIo()
  const r = await creerPipeline(io).deposer({ chemin: CHEMIN })
  assert.deepEqual(r, { ok: true, id: 1, cache: false })
  const vocal = io.repo.lireVocal(1)
  assert.equal(vocal.nom, 'Vocal_Marie.m4a')
  assert.equal(vocal.duree, 90)
  assert.equal(vocal.langue, 'fr')
  assert.equal(vocal.moteur, 'local')
  assert.equal(vocal.modele, 'base')
  assert.deepEqual(vocal.segments, SEGMENTS)
  assert.deepEqual(lancesWhisper(io)[0], ['/exe/whisper-cli', '-m', '/res/models/ggml-base.bin', '-f', '/tmp/vocaux-1/audio.wav', '-l', 'auto', '-t', '4', '-pp', '-oj', '-of', '/tmp/vocaux-1/sortie'])
  assert.deepEqual(io.supprimes, ['/tmp/vocaux-1'])
  assert.deepEqual([...io.files.keys()], [CHEMIN])
})

test('les instantanés suivent les étapes et l’aperçu garde trois lignes', async () => {
  const io = fauxIo()
  await creerPipeline(io).deposer({ chemin: CHEMIN })
  const instantanes = io.pousses.filter((p) => p.nom === 'travail').map((p) => p.donnees)
  assert.deepEqual([...new Set(instantanes.map((t) => t.etape))], ['empreinte', 'conversion', 'transcription', 'enregistrement'])
  assert.equal(instantanes[0].nom, 'Vocal_Marie.m4a')
  assert.equal(instantanes[0].taille, 1000)
  const dernier = instantanes.at(-1)
  assert.equal(dernier.pourcent, 100)
  assert.equal(dernier.modele, 'base')
  assert.equal(dernier.segmentsFaits, 4)
  assert.deepEqual(dernier.apercu.map((s) => s.debut), [14.2, 31, 48])
  assert.ok(instantanes.every((t) => t.apercu.length <= 3))
})

test('un fichier déjà traité revient du cache sans relancer whisper', async () => {
  const io = fauxIo()
  const pipeline = creerPipeline(io)
  await pipeline.deposer({ chemin: CHEMIN })
  assert.deepEqual(await pipeline.deposer({ chemin: CHEMIN }), { ok: true, id: 1, cache: true })
  assert.equal(lancesWhisper(io).length, 1)
})

test('les refus sont expliqués et rien n’est enregistré', async () => {
  assert.deepEqual(await creerPipeline(fauxIo()).deposer({ chemin: '/in/a.flac' }), { ok: false, raison: FORMAT_REFUSE })
  const sansWhisper = fauxIo({ outils: { ffmpeg: '/exe/ffmpeg', whisper: null, modeles: [], modeleNom: null, modele: null } })
  const r = await creerPipeline(sansWhisper).deposer({ chemin: CHEMIN })
  assert.equal(r.ok, false)
  assert.match(r.raison, /whisper-cli, un modèle de transcription/)
  assert.match(r.raison, /Relancez Textavo/)
  const vide = fauxIo({ scenario: scenarioLocal({ segments: [] }) })
  assert.deepEqual(await creerPipeline(vide).deposer({ chemin: CHEMIN }), { ok: false, raison: AUCUNE_PAROLE })
  assert.equal(vide.repo.derniersVocaux(5).length, 0)
  assert.deepEqual(vide.supprimes, ['/tmp/vocaux-1'])
})

test('un manque de mémoire est nommé', async () => {
  const io = fauxIo({ scenario: scenarioLocal({ echecWhisper: true }) })
  const r = await creerPipeline(io).deposer({ chemin: CHEMIN })
  assert.equal(r.raison, 'Mémoire insuffisante pour le modèle choisi.')
  assert.equal(io.repo.derniersVocaux(5).length, 0)
})

test('annuler arrête whisper, nettoie et libère la place', async () => {
  const io = fauxIo({ scenario: scenarioLocal({ attendreAnnulation: true }) })
  const pipeline = creerPipeline(io)
  const enCours = pipeline.deposer({ chemin: CHEMIN })
  await attendre(() => lancesWhisper(io).length === 1)
  assert.equal(pipeline.enCours().etape, 'transcription')
  assert.deepEqual(await pipeline.deposer({ chemin: CHEMIN }), { ok: false, raison: DEJA_EN_COURS })
  assert.deepEqual(pipeline.annuler(), { ok: true })
  assert.deepEqual(await enCours, { ok: false, annule: true, raison: 'Transcription annulée.' })
  assert.equal(pipeline.enCours(), null)
  assert.deepEqual(io.supprimes, ['/tmp/vocaux-1'])
  assert.equal(io.repo.derniersVocaux(5).length, 0)
})

test('le pourcentage global découpe les étapes', () => {
  assert.equal(pourcentGlobal('empreinte'), 0)
  assert.equal(pourcentGlobal('conversion'), 2)
  assert.equal(pourcentGlobal('transcription', 50), 50)
  assert.equal(pourcentGlobal('transcription', 100), 95)
  assert.equal(pourcentGlobal('enregistrement'), 95)
})
