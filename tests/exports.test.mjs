import assert from 'node:assert/strict'
import test from 'node:test'
import { nomExport, texteSeul, versSrt, versTxt } from '../src/shared/exports.js'

const SEGMENTS = [
  { debut: 0, fin: 14.2, texte: 'Bonjour, c’est Marie.' },
  { debut: 66, fin: 81.5, texte: 'Combien sur le devis ?' },
]

test('copier donne le texte seul', () => {
  assert.equal(texteSeul(SEGMENTS), 'Bonjour, c’est Marie.\nCombien sur le devis ?')
})

test('le .txt précède chaque segment de son temps de début', () => {
  assert.equal(versTxt(SEGMENTS), '[00:00] Bonjour, c’est Marie.\n[01:06] Combien sur le devis ?\n')
})

test('le .srt est un sous-titre standard', () => {
  assert.equal(versSrt(SEGMENTS), '1\n00:00:00,000 --> 00:00:14,200\nBonjour, c’est Marie.\n\n2\n00:01:06,000 --> 00:01:21,500\nCombien sur le devis ?\n')
  assert.equal(versSrt([{ debut: 3723.25, fin: 3725, texte: 'x' }]).split('\n')[1], '01:02:03,250 --> 01:02:05,000')
})

test('le nom proposé remplace l’extension', () => {
  assert.equal(nomExport('Vocal_Marie_Lebon_24-11.m4a', 'srt'), 'Vocal_Marie_Lebon_24-11.srt')
  assert.equal(nomExport('sans-extension', 'txt'), 'sans-extension.txt')
})
