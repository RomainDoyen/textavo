import assert from 'node:assert/strict'
import test from 'node:test'
import { choisirCoupes, lireSilences } from '../src/backend/lib/coupes.js'

const SORTIE = `Input #0, mp3, from 'chapitre.mp3':
[silencedetect @ 0x7df520002880] silence_start: 0
[silencedetect @ 0x7df520002880] silence_end: 0.870068 | silence_duration: 0.870068
[silencedetect @ 0x7df520002880] silence_start: 12.46576
[silencedetect @ 0x7df520002880] silence_end: 13.075556 | silence_duration: 0.609796
size=N/A time=00:00:40.00 bitrate=N/A speed= 210x
[silencedetect @ 0x7df520002880] silence_start: 38.5
`

test('les silences se lisent au milieu de chaque pause terminée', () => {
  assert.deepEqual(lireSilences(SORTIE), [0.435034, 12.770658])
  assert.deepEqual(lireSilences(''), [])
})

test('un vocal court part en un seul morceau', () => {
  assert.deepEqual(choisirCoupes([12], 25), [{ debut: 0, fin: 25 }])
  assert.deepEqual(choisirCoupes([], 40), [{ debut: 0, fin: 40 }])
})

test('la coupe tombe sur le silence le plus proche de 30 s, entre 20 et 40 s', () => {
  assert.deepEqual(choisirCoupes([27], 50), [{ debut: 0, fin: 27 }, { debut: 27, fin: 50 }])
  assert.deepEqual(choisirCoupes([22, 33], 60)[0], { debut: 0, fin: 33 })
  assert.deepEqual(choisirCoupes([18, 45], 60)[0], { debut: 0, fin: 30 })
  assert.deepEqual(choisirCoupes([], 70), [{ debut: 0, fin: 30 }, { debut: 30, fin: 70 }])
})

test('quinze minutes se coupent en morceaux de 20 à 40 s, sans trou', () => {
  const silences = Array.from({ length: 200 }, (_, i) => i * 4.3 + 1.7)
  const morceaux = choisirCoupes(silences, 900)
  assert.equal(morceaux[0].debut, 0)
  assert.equal(morceaux.at(-1).fin, 900)
  for (let i = 1; i < morceaux.length; i++) assert.equal(morceaux[i].debut, morceaux[i - 1].fin)
  for (const m of morceaux.slice(0, -1)) assert.ok(m.fin - m.debut >= 20 && m.fin - m.debut <= 40, `${m.debut} → ${m.fin}`)
  assert.ok(morceaux.at(-1).fin - morceaux.at(-1).debut <= 40)
})
