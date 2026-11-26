import assert from 'node:assert/strict'
import test from 'node:test'
import { argsConversion, argsMorceau, argsSilences, argsSonde, lireDuree, secondesWav } from '../src/backend/lib/ffmpeg.js'
import { sha256Hex } from '../src/backend/lib/hash.js'
import { argsWhisper, lireLigneSegment, lireProgression, lireResultat } from '../src/backend/lib/whisper.js'

test('ffmpeg convertit en wav mono 16 kHz à en-tête fixe', () => {
  assert.deepEqual(argsConversion({ exe: '/f', entree: '/in.m4a', sortie: '/t/audio.wav' }), [
    '/f', '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-i', '/in.m4a',
    '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-map_metadata', '-1', '-fflags', '+bitexact', '/t/audio.wav',
  ])
  assert.equal(secondesWav(44 + 32000 * 90), 90)
  assert.equal(secondesWav(10), 0)
})

test('ffmpeg donne la durée, les silences et les morceaux', () => {
  assert.deepEqual(argsSonde({ exe: '/f', entree: '/in.ogg' }), ['/f', '-hide_banner', '-nostdin', '-i', '/in.ogg'])
  assert.equal(lireDuree('  Duration: 00:14:32.50, start: 0.000000, bitrate: 64 kb/s'), 872.5)
  assert.equal(lireDuree('Invalid data found'), null)
  assert.deepEqual(argsSilences({ exe: '/f', entree: '/t/a.wav' }), ['/f', '-nostdin', '-hide_banner', '-i', '/t/a.wav', '-af', 'silencedetect=noise=-35dB:d=0.4', '-f', 'null', '-'])
  assert.deepEqual(argsMorceau({ exe: '/f', entree: '/t/a.wav', sortie: '/t/m-0.wav', debut: 0, duree: 28.25 }), [
    '/f', '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-ss', '0.000', '-t', '28.250', '-i', '/t/a.wav', '-c:a', 'pcm_s16le', '/t/m-0.wav',
  ])
})

test('whisper-cli produit du JSON, la progression et les segments en direct', () => {
  assert.deepEqual(argsWhisper({ exe: '/w', modele: '/m/ggml-base.bin', wav: '/t/a.wav', sortie: '/t/sortie', threads: 7 }), [
    '/w', '-m', '/m/ggml-base.bin', '-f', '/t/a.wav', '-l', 'auto', '-t', '7', '-pp', '-oj', '-of', '/t/sortie',
  ])
  assert.deepEqual(lireLigneSegment('[00:07:48.000 --> 00:08:06.500]   Pour le format, on garde le A2.'), { debut: 468, fin: 486.5, texte: 'Pour le format, on garde le A2.' })
  assert.equal(lireLigneSegment('[00:00:00.000 --> 00:00:02.000]   [BLANK_AUDIO]'), null)
  assert.equal(lireLigneSegment('whisper_init_from_file: loading model'), null)
  assert.equal(lireProgression('whisper_print_progress_callback: progress =  62%'), 62)
  assert.equal(lireProgression('main: processing'), null)
})

test('le JSON de whisper-cli devient le contrat de segments', () => {
  const json = JSON.stringify({
    result: { language: 'fr' },
    transcription: [
      { offsets: { from: 0, to: 14200 }, text: ' Bonjour, c’est Marie.' },
      { offsets: { from: 14200, to: 16000 }, text: ' [BLANK_AUDIO]' },
      { offsets: { from: 16000, to: 31000 }, text: '  ' },
      { offsets: { from: 31000, to: 48000 }, text: ' Est-ce faisable ?' },
    ],
  })
  assert.deepEqual(lireResultat(json), {
    langue: 'fr',
    segments: [
      { debut: 0, fin: 14.2, texte: 'Bonjour, c’est Marie.' },
      { debut: 31, fin: 48, texte: 'Est-ce faisable ?' },
    ],
  })
  assert.equal(lireResultat(JSON.stringify({ result: { language: '' }, transcription: [] })).langue, null)
})

test('l’empreinte est le SHA-256 hexadécimal', async () => {
  assert.equal(await sha256Hex(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
})
