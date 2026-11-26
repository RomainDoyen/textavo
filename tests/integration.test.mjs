import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createInterface } from 'node:readline'
import test from 'node:test'
import { sha256Hex } from '../src/backend/lib/hash.js'
import { creerPipeline } from '../src/backend/lib/pipeline.js'
import { depotMemoire } from './fakes.mjs'

const racine = new URL('../', import.meta.url).pathname
const outils = {
  ffmpeg: `${racine}executables/ffmpeg`,
  whisper: `${racine}executables/whisper-cli`,
  modeles: ['ggml-base.bin'],
  modeleNom: 'ggml-base.bin',
  modele: `${racine}resources/models/ggml-base.bin`,
}
const echantillon = `${racine}samples/anciens-canadiens-15min.mp3`
const present = [outils.ffmpeg, outils.whisper, outils.modele, echantillon].every((chemin) => existsSync(chemin))

function lancer(argv, { signal, onStdoutLine, onStderrLine } = {}) {
  return new Promise((resolve) => {
    const enfant = spawn(argv[0], argv.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], signal })
    let stderr = ''
    enfant.stderr.on('data', (octets) => {
      stderr += octets
    })
    createInterface({ input: enfant.stdout }).on('line', (ligne) => onStdoutLine?.(ligne))
    createInterface({ input: enfant.stderr }).on('line', (ligne) => onStderrLine?.(ligne))
    enfant.on('error', () => {})
    enfant.on('close', (code, signal) => resolve({ code: signal ? 143 : code, stderr }))
  })
}

test('whisper-cli transcrit 30 s d’audio réel en français', { skip: !present && 'outils absents : lancer npm run outils' }, async () => {
  const dossier = await mkdtemp(`${tmpdir()}/vocaux-test-`)
  try {
    const extrait = `${dossier}/extrait.mp3`
    const coupe = await lancer([outils.ffmpeg, '-nostdin', '-loglevel', 'error', '-y', '-i', echantillon, '-t', '30', '-c', 'copy', extrait])
    assert.equal(coupe.code, 0)
    let n = 0
    const io = {
      repo: depotMemoire(),
      threads: 4,
      now: () => Date.now(),
      push() {},
      fileSize: async (chemin) => (await stat(chemin)).size,
      hashFile: async (chemin) => sha256Hex(await readFile(chemin)),
      readText: (chemin) => readFile(chemin, 'utf8'),
      readBytes: (chemin) => readFile(chemin),
      tempDir: () => mkdtemp(`${dossier}/travail-${++n}-`),
      removeDir: (chemin) => rm(chemin, { recursive: true, force: true }),
      removeFile: (chemin) => rm(chemin, { force: true }),
      tools: async () => outils,
      settings: async () => ({ cloudActive: false, plafondEur: 10, tauxUsdEur: 0.92 }),
      secret: async () => null,
      run: lancer,
    }
    const r = await creerPipeline(io).deposer({ chemin: extrait })
    assert.equal(r.ok, true, r.raison)
    const vocal = io.repo.lireVocal(r.id)
    assert.equal(vocal.langue, 'fr')
    assert.ok(vocal.segments.length > 0)
    assert.ok(Math.abs(vocal.duree - 30) < 1)
  } finally {
    await rm(dossier, { recursive: true, force: true })
  }
})
