import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { accepte, extension, nomFichier } from '../src/shared/fichiers.js'
import { libelleModele, outilsManquants, resoudreOutils, trouverProgramme } from '../src/backend/lib/tools.js'

const present = (chemins) => async (chemin) => chemins.includes(chemin)

test('les formats acceptés suivent le cahier des charges', () => {
  assert.equal(extension('/a/Vocal.M4A'), 'm4a')
  assert.ok(accepte('/a/b.opus'))
  assert.ok(accepte('/a/b.mp4'))
  assert.ok(!accepte('/a/b.flac'))
  assert.ok(!accepte('/a/sans-extension'))
  assert.equal(nomFichier('/home/r/Vocal_Thierry.ogg'), 'Vocal_Thierry.ogg')
})

test('un programme embarqué passe avant le PATH', async () => {
  const existe = present(['/app/exe/ffmpeg', '/usr/bin/ffmpeg', '/usr/bin/whisper-cli'])
  assert.equal(await trouverProgramme('ffmpeg', { executables: '/app/exe', pathEnv: '/usr/bin', existe }), '/app/exe/ffmpeg')
  assert.equal(await trouverProgramme('whisper-cli', { executables: '/app/exe', pathEnv: '/usr/local/bin:/usr/bin', existe }), '/usr/bin/whisper-cli')
  assert.equal(await trouverProgramme('absent', { executables: null, pathEnv: '/usr/bin', existe }), null)
})

test('sous Windows, le PATH se coupe sur ; et les programmes finissent par .exe', async () => {
  const existe = present(['C:\\Outils\\ffmpeg\\bin/ffmpeg.exe', 'C:\\App\\executables/whisper-cli.exe'])
  const windows = true
  assert.equal(await trouverProgramme('ffmpeg', { executables: 'C:\\App\\executables\\', pathEnv: 'C:\\Windows;"C:\\Outils\\ffmpeg\\bin"', existe, windows }), 'C:\\Outils\\ffmpeg\\bin/ffmpeg.exe')
  assert.equal(await trouverProgramme('whisper-cli', { executables: 'C:\\App\\executables\\', pathEnv: 'C:\\Windows', existe, windows }), 'C:\\App\\executables/whisper-cli.exe')
  assert.equal(await trouverProgramme('ffmpeg', { executables: null, pathEnv: 'C:\\Outils\\ffmpeg\\bin', existe }), null)
  const outils = await resoudreOutils({ executables: 'C:\\App\\executables', resources: null, pathEnv: 'C:\\Outils\\ffmpeg\\bin', existe, lister: async () => [], windows })
  assert.equal(outils.ffmpeg, 'C:\\Outils\\ffmpeg\\bin/ffmpeg.exe')
  assert.equal(outils.whisper, 'C:\\App\\executables/whisper-cli.exe')
})

test('le modèle demandé est choisi, sinon base, sinon le premier', async () => {
  const commun = { executables: '/exe', resources: '/res', pathEnv: '', existe: present(['/exe/ffmpeg', '/exe/whisper-cli']) }
  const lister = async () => ['ggml-tiny.bin', 'ggml-base.bin', 'notes.txt']
  const choisi = await resoudreOutils({ ...commun, lister }, 'ggml-tiny.bin')
  assert.deepEqual(choisi, { ffmpeg: '/exe/ffmpeg', whisper: '/exe/whisper-cli', modeles: ['ggml-base.bin', 'ggml-tiny.bin'], modeleNom: 'ggml-tiny.bin', modele: '/res/models/ggml-tiny.bin' })
  assert.equal((await resoudreOutils({ ...commun, lister }, 'ggml-large.bin')).modeleNom, 'ggml-base.bin')
  assert.equal((await resoudreOutils({ ...commun, lister: async () => ['ggml-small.bin'] })).modeleNom, 'ggml-small.bin')
  assert.equal((await resoudreOutils({ ...commun, resources: null, lister })).modele, null)
  assert.equal(libelleModele('ggml-base.bin'), 'base')
})

test('les outils manquants sont nommés', () => {
  assert.deepEqual(outilsManquants({ ffmpeg: null, whisper: '/w', modele: null }), ['ffmpeg', 'un modèle de transcription'])
  assert.deepEqual(outilsManquants({ ffmpeg: '/f', whisper: '/w', modele: '/m' }), [])
})

test('les outils et modèles installés dans le dossier de données sont trouvés', async () => {
  const existe = present(['/data/outils/ffmpeg', '/data/outils/whisper-cli'])
  const lister = async (dossier) => (dossier === '/data/models' ? ['ggml-base.bin', 'ggml-small.bin.part'] : [])
  const outils = await resoudreOutils({ executables: null, resources: '/res', donnees: '/data', pathEnv: '', existe, lister })
  assert.deepEqual(outils, { ffmpeg: '/data/outils/ffmpeg', whisper: '/data/outils/whisper-cli', modeles: ['ggml-base.bin'], modeleNom: 'ggml-base.bin', modele: '/data/models/ggml-base.bin' })
})

test('ce que le développement embarque passe avant le dossier de données', async () => {
  const existe = present(['/exe/ffmpeg', '/data/outils/ffmpeg', '/data/outils/whisper-cli', '/usr/bin/whisper-cli'])
  const lister = async (dossier) => (dossier === '/res/models' ? ['ggml-base.bin'] : ['ggml-base.bin', 'ggml-tiny.bin'])
  const outils = await resoudreOutils({ executables: '/exe', resources: '/res', donnees: '/data', pathEnv: '/usr/bin', existe, lister })
  assert.equal(outils.ffmpeg, '/exe/ffmpeg')
  assert.equal(outils.whisper, '/data/outils/whisper-cli')
  assert.deepEqual(outils.modeles, ['ggml-base.bin', 'ggml-tiny.bin'])
  assert.equal(outils.modele, '/res/models/ggml-base.bin')
  assert.equal((await resoudreOutils({ executables: '/exe', resources: '/res', donnees: '/data', pathEnv: '', existe, lister }, 'ggml-tiny.bin')).modele, '/data/models/ggml-tiny.bin')
})

test('le script d’outils épingle whisper.cpp et télécharge ce qu’il faut', async () => {
  const script = await readFile(new URL('../scripts/fetch-tools.sh', import.meta.url), 'utf8')
  assert.match(script, /WHISPER_TAG=v1\.9\.6/)
  assert.match(script, /github\.com\/ggml-org\/whisper\.cpp/)
  assert.match(script, /huggingface\.co\/ggerganov\/whisper\.cpp\/resolve\/main/)
  assert.match(script, /ffmpeg-release-amd64-static\.tar\.xz/)
  assert.match(script, /les_anciens_canadiens_2203_librivox/)
  assert.match(script, /-t 900/)
})
