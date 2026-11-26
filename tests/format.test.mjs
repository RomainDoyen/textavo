import assert from 'node:assert/strict'
import test from 'node:test'
import { dateLongue, duree, dureeLongue, euros, horodatage, langue, plafond, pourcent, quand, restant, taille } from '../src/shared/format.js'

test('les durées suivent la maquette', () => {
  assert.equal(duree(872), '14:32')
  assert.equal(duree(545), '9:05')
  assert.equal(duree(3723), '1:02:03')
  assert.equal(horodatage(14.2), '00:14')
  assert.equal(horodatage(468), '07:48')
  assert.equal(horodatage(3723), '1:02:03')
  assert.equal(dureeLongue(872), '14 min 32 s')
  assert.equal(dureeLongue(45), '45 s')
  assert.equal(dureeLongue(3720), '1 h 02 min')
})

test('le temps restant est arrondi', () => {
  assert.equal(restant(83), 'Environ 1 min 20 s restantes')
  assert.equal(restant(38), 'Environ 40 s restantes')
  assert.equal(restant(null), 'Estimation du temps restant…')
})

test('les montants et tailles sont à la française', () => {
  assert.equal(euros(1.84), '1,84 €')
  assert.equal(euros(0), '0,00 €')
  assert.equal(euros(0.0041), '0,004 €')
  assert.equal(euros(0.0001), '< 0,001 €')
  assert.equal(plafond(10), '10 €')
  assert.equal(plafond(12.5), '12,50 €')
  assert.equal(taille(7130317), '6,8 Mo')
  assert.equal(taille(2048), '2 Ko')
  assert.equal(pourcent(61.6), '62 %')
})

test('les dates sont relatives à maintenant', () => {
  const maintenant = new Date(2026, 10, 25, 9, 0).getTime()
  assert.equal(quand(new Date(2026, 10, 25, 8, 5).getTime(), maintenant), "aujourd'hui, 08:05")
  assert.equal(quand(new Date(2026, 10, 24, 18, 42).getTime(), maintenant), 'hier, 18:42')
  assert.equal(quand(new Date(2026, 10, 22, 9, 15).getTime(), maintenant), 'dimanche, 09:15')
  assert.equal(quand(new Date(2026, 10, 12, 9, 15).getTime(), maintenant), '12 novembre, 09:15')
  assert.equal(dateLongue(new Date(2026, 10, 24, 18, 46).getTime(), maintenant), '24 novembre, 18:46')
  assert.equal(dateLongue(new Date(2025, 0, 3, 7, 5).getTime(), maintenant), '3 janvier 2025, 07:05')
})

test('les langues ont un nom français', () => {
  assert.equal(langue('fr'), 'Français')
  assert.equal(langue('EN'), 'Anglais')
  assert.equal(langue('ko'), 'KO')
  assert.equal(langue(null), 'Inconnue')
})
