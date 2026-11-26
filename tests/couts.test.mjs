import assert from 'node:assert/strict'
import test from 'node:test'
import { PRIX_OPENAI_USD_MINUTE, SORTIE_MAX_RESUME, coutResumeUsd, coutTranscriptionUsd, debutMois, estimationResumeUsd, etatPlafond, jetonsEstimes, versEur } from '../src/shared/couts.js'

const proche = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`)

test('la transcription OpenAI coûte 0,0045 $ la minute', () => {
  assert.equal(PRIX_OPENAI_USD_MINUTE, 0.0045)
  proche(coutTranscriptionUsd(900), 0.0675)
  proche(coutTranscriptionUsd(30), 0.00225)
  proche(versEur(0.0675, 0.92), 0.0621)
})

test('le résumé Claude suit les deux paliers de prix', () => {
  proche(coutResumeUsd({ entree: 10_000, sortie: 600 }), 0.001 + 0.0003)
  proche(coutResumeUsd({ entree: 150_000, sortie: 1000 }), 0.075 + 0.0025)
  assert.equal(jetonsEstimes('a'.repeat(35)), 10)
  assert.equal(jetonsEstimes('a'.repeat(36)), 11)
  assert.equal(SORTIE_MAX_RESUME, 600)
  assert.ok(estimationResumeUsd('mot '.repeat(2000)) > coutResumeUsd({ entree: jetonsEstimes('mot '.repeat(2000)), sortie: SORTIE_MAX_RESUME }))
})

test('le plafond alerte à 80 % et refuse ce qui dépasse le reste', () => {
  const sous = etatPlafond({ depenseEur: 7.9, plafondEur: 10 })
  proche(sous.resteEur, 2.1)
  proche(sous.ratio, 0.79)
  assert.deepEqual([sous.alerte, sous.atteint, sous.refuse], [false, false, false])
  assert.equal(etatPlafond({ depenseEur: 8, plafondEur: 10 }).alerte, true)
  assert.equal(etatPlafond({ depenseEur: 10, plafondEur: 10 }).atteint, true)
  assert.equal(etatPlafond({ depenseEur: 10, plafondEur: 10, estimeEur: 0.001 }).refuse, true)
  assert.equal(etatPlafond({ depenseEur: 9.5, plafondEur: 10, estimeEur: 0.6 }).refuse, true)
  assert.equal(etatPlafond({ depenseEur: 9.5, plafondEur: 10, estimeEur: 0.5 }).refuse, false)
  assert.equal(etatPlafond({ depenseEur: 0, plafondEur: 0, estimeEur: 0.01 }).refuse, true)
})

test('le mois commence le premier à minuit, heure locale', () => {
  const debut = new Date(debutMois(new Date(2026, 10, 26, 19, 45).getTime()))
  assert.deepEqual([debut.getFullYear(), debut.getMonth(), debut.getDate(), debut.getHours(), debut.getMinutes()], [2026, 10, 1, 0, 0])
})
