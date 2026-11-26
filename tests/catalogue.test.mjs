import assert from 'node:assert/strict'
import test from 'node:test'
import { MODELES, fichiersAInstaller, systeme } from '../src/shared/catalogue.js'

test('les trois modèles sont épinglés par taille et empreinte', () => {
  assert.deepEqual(MODELES.map((m) => [m.libelle, m.detail, m.fichier]), [['Rapide', 'tiny', 'ggml-tiny.bin'], ['Équilibré', 'base', 'ggml-base.bin'], ['Précis', 'small', 'ggml-small.bin']])
  assert.deepEqual(MODELES.map((m) => m.taille), [77691713, 147951465, 487601967])
  for (const m of MODELES) {
    assert.match(m.sha256, /^[0-9a-f]{64}$/)
    assert.equal(m.url, `https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/${m.fichier}`)
  }
})

test('le système se déduit comme le fait TinyJS', () => {
  assert.equal(systeme({ env: {}, plateforme: 'Linux x86_64' }), 'linux-x86_64')
  assert.equal(systeme({ env: {}, plateforme: 'Linux aarch64' }), 'linux-arm64')
  assert.equal(systeme({ env: {}, plateforme: 'Darwin arm64' }), 'macos-arm64')
  assert.equal(systeme({ env: {}, plateforme: 'Darwin x86_64' }), 'macos-x86_64')
  assert.equal(systeme({ env: { OS: 'Windows_NT' }, plateforme: 'Win32' }), 'windows-x86_64')
  assert.equal(systeme({ env: {}, plateforme: 'FreeBSD amd64' }), null)
})

test('les fichiers à installer sont les outils du système puis le modèle choisi', () => {
  const outils = [{ nom: 'ffmpeg.exe', asset: 'windows-x86_64-ffmpeg.exe', taille: 9, sha256: 'a'.repeat(64) }, { nom: 'whisper.dll', asset: 'windows-x86_64-whisper.dll', taille: 5, sha256: 'b'.repeat(64) }]
  const fichiers = fichiersAInstaller({ outils, modele: 'ggml-tiny.bin' })
  assert.deepEqual(fichiers.map((f) => [f.nom, f.dossier, f.executable]), [['ffmpeg.exe', 'outils', true], ['whisper.dll', 'outils', false], ['ggml-tiny.bin', 'models', false]])
  assert.equal(fichiers[0].url, 'https://github.com/RomainDoyen/textavo/releases/download/outils-1/windows-x86_64-ffmpeg.exe')
  assert.equal(fichiersAInstaller({ outils: [], modele: 'ggml-tiny.bin' }), null)
  assert.equal(fichiersAInstaller({ outils, modele: 'ggml-large.bin' }), null)
})

test('en développement, les outils peuvent venir d’un serveur local', () => {
  const outils = [{ nom: 'ffmpeg', asset: 'linux-x86_64-ffmpeg', taille: 9, sha256: 'a'.repeat(64) }]
  const fichiers = fichiersAInstaller({ outils, modele: 'ggml-tiny.bin', depot: 'http://127.0.0.1:8766/' })
  assert.equal(fichiers[0].url, 'http://127.0.0.1:8766/linux-x86_64-ffmpeg')
  assert.equal(fichiers[1].url, MODELES[0].url)
})

test('en développement, les modèles peuvent aussi venir d’un serveur local', () => {
  const outils = [{ nom: 'ffmpeg', asset: 'linux-x86_64-ffmpeg', taille: 9, sha256: 'a'.repeat(64) }]
  const fichiers = fichiersAInstaller({ outils, modele: 'ggml-tiny.bin', miroirModeles: 'http://127.0.0.1:8766/' })
  assert.equal(fichiers[1].url, 'http://127.0.0.1:8766/ggml-tiny.bin')
  assert.equal(fichiers[1].sha256, MODELES[0].sha256)
})
