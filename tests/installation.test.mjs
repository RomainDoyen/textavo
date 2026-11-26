import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { ESPACE_INSUFFISANT, FICHIER_ALTERE, PAS_DE_RESEAU, essaiLocal, installer } from '../src/backend/lib/installation.js'

const sha = (octets) => createHash('sha256').update(octets).digest('hex')
const octets = (texte) => new TextEncoder().encode(texte)
const FFMPEG = octets('binaire-ffmpeg')
const MODELE = octets('poids-du-modele-base')
const SERVEUR = { 'https://x/ffmpeg': FFMPEG, 'https://x/base': MODELE }
const FICHIERS = [
  { nom: 'ffmpeg', dossier: 'outils', url: 'https://x/ffmpeg', taille: FFMPEG.length, sha256: sha(FFMPEG), executable: true },
  { nom: 'ggml-base.bin', dossier: 'models', url: 'https://x/base', taille: MODELE.length, sha256: sha(MODELE), executable: false },
]

function fauxDisque({ fichiers = {}, serveur = SERVEUR, libre = 1e12, ignoreRange = false, coupe = null, essai = { ok: true }, statut = null } = {}) {
  const disque = new Map(Object.entries(fichiers))
  const requetes = []
  const executables = []
  let horloge = 0
  return {
    racine: '/data', disque, requetes, executables,
    now: () => (horloge += 1000),
    taille: async (chemin) => (disque.has(chemin) ? disque.get(chemin).length : null),
    espaceLibre: async () => libre,
    creerDossier: async () => {},
    supprimer: async (chemin) => { disque.delete(chemin) },
    renommer: async (de, vers) => { disque.set(vers, disque.get(de)); disque.delete(de) },
    rendreExecutable: async (chemin) => { executables.push(chemin) },
    empreinte: async (chemin) => sha(disque.get(chemin)),
    ouvrirAjout: async (chemin) => ({
      write: async (morceau) => {
        const avant = disque.get(chemin) ?? new Uint8Array()
        const apres = new Uint8Array(avant.length + morceau.length)
        apres.set(avant)
        apres.set(morceau, avant.length)
        disque.set(chemin, apres)
      },
      close: async () => {},
    }),
    essai: async () => essai,
    fetch: async (url, { headers = {} } = {}) => {
      requetes.push({ url, range: headers.Range ?? null })
      if (!(url in serveur)) throw new TypeError('fetch failed')
      if (statut) return { status: statut, body: null }
      const debut = !ignoreRange && headers.Range ? Number(/bytes=(\d+)-/.exec(headers.Range)[1]) : 0
      const corps = serveur[url].slice(debut)
      const morceaux = [corps.slice(0, 4), corps.slice(4)]
      let i = 0
      return {
        status: debut ? 206 : 200,
        body: { getReader: () => ({ read: async () => {
          if (coupe && i === 1) { coupe(); throw new Error('aborted') }
          return i < morceaux.length ? { done: false, value: morceaux[i++] } : { done: true }
        } }) },
      }
    },
  }
}

test('installe, vérifie puis essaie les outils', async () => {
  const io = fauxDisque()
  const etapes = []
  assert.deepEqual(await installer(FICHIERS, io, { push: (etat) => etapes.push(etat.etape) }), { ok: true })
  assert.deepEqual(io.disque.get('/data/outils/ffmpeg'), FFMPEG)
  assert.deepEqual(io.disque.get('/data/models/ggml-base.bin'), MODELE)
  assert.deepEqual(io.executables, ['/data/outils/ffmpeg.part'])
  assert.deepEqual([...new Set(etapes)], ['telechargement', 'verification', 'essai', 'pret'])
  assert.ok(![...io.disque.keys()].some((chemin) => chemin.endsWith('.part')))
})

test('la progression nomme le fichier et compte sur le total', async () => {
  const io = fauxDisque()
  const etats = []
  await installer(FICHIERS, io, { push: (etat) => etats.push(etat) })
  const telechargements = etats.filter((e) => e.etape === 'telechargement')
  const total = FFMPEG.length + MODELE.length
  assert.deepEqual(telechargements[0], { etape: 'telechargement', fichier: 'ffmpeg', recus: 0, taille: FFMPEG.length, cumul: 0, total, pourcent: 0 })
  assert.ok(telechargements.some((e) => e.fichier === 'ggml-base.bin'))
  assert.ok(telechargements.every((e) => e.pourcent >= 0 && e.pourcent <= 100 && e.cumul <= total))
})

test('à la reprise, la progression part de ce qui est déjà reçu', async () => {
  const io = fauxDisque({ fichiers: { '/data/outils/ffmpeg.part': FFMPEG, '/data/models/ggml-base.bin.part': MODELE.slice(0, 6) } })
  const etats = []
  await installer(FICHIERS, io, { push: (etat) => etats.push(etat) })
  const telechargements = etats.filter((e) => e.etape === 'telechargement')
  assert.deepEqual(telechargements.find((e) => e.fichier === 'ffmpeg'), { etape: 'telechargement', fichier: 'ffmpeg', recus: FFMPEG.length, taille: FFMPEG.length, cumul: FFMPEG.length, total: FFMPEG.length + MODELE.length, pourcent: (FFMPEG.length / (FFMPEG.length + MODELE.length)) * 100 })
  assert.equal(telechargements.find((e) => e.fichier === 'ggml-base.bin').recus, 6)
  const pourcents = telechargements.map((e) => e.pourcent)
  assert.deepEqual(pourcents, [...pourcents].sort((a, b) => a - b))
})

test('un téléchargement interrompu reprend où il s’est arrêté', async () => {
  const io = fauxDisque({ fichiers: { '/data/models/ggml-base.bin.part': MODELE.slice(0, 6) } })
  assert.deepEqual(await installer(FICHIERS, io), { ok: true })
  assert.deepEqual(io.requetes.map((r) => r.range), [null, 'bytes=6-'])
  assert.deepEqual(io.disque.get('/data/models/ggml-base.bin'), MODELE)
})

test('un serveur qui ignore la reprise renvoie tout le fichier', async () => {
  const io = fauxDisque({ ignoreRange: true, fichiers: { '/data/models/ggml-base.bin.part': MODELE.slice(0, 6) } })
  assert.deepEqual(await installer(FICHIERS, io), { ok: true })
  assert.deepEqual(io.disque.get('/data/models/ggml-base.bin'), MODELE)
})

test('un fichier altéré est supprimé et refusé', async () => {
  const io = fauxDisque({ serveur: { ...SERVEUR, 'https://x/base': octets('poids-du-modele-FAUX') } })
  assert.deepEqual(await installer(FICHIERS, io), { ok: false, raison: FICHIER_ALTERE('ggml-base.bin') })
  assert.equal(io.disque.has('/data/models/ggml-base.bin.part'), false)
  assert.equal(io.disque.has('/data/models/ggml-base.bin'), false)
})

test('sans assez de place, rien n’est téléchargé', async () => {
  const io = fauxDisque({ libre: 10 })
  assert.deepEqual(await installer(FICHIERS, io), { ok: false, raison: ESPACE_INSUFFISANT(1) })
  assert.equal(io.requetes.length, 0)
})

test('des fichiers déjà en place ne sont pas retéléchargés', async () => {
  const io = fauxDisque({ fichiers: { '/data/outils/ffmpeg': FFMPEG, '/data/models/ggml-base.bin': MODELE } })
  assert.deepEqual(await installer(FICHIERS, io), { ok: true })
  assert.equal(io.requetes.length, 0)
})

test('sans réseau, la partie déjà reçue est gardée', async () => {
  const io = fauxDisque({ serveur: { 'https://x/ffmpeg': FFMPEG }, fichiers: { '/data/models/ggml-base.bin.part': MODELE.slice(0, 6) } })
  assert.deepEqual(await installer(FICHIERS, io), { ok: false, raison: PAS_DE_RESEAU })
  assert.equal(io.disque.get('/data/models/ggml-base.bin.part').length, 6)
})

test('une connexion fermée avant la fin garde la partie reçue', async () => {
  const io = fauxDisque({ serveur: { ...SERVEUR, 'https://x/base': MODELE.slice(0, 4) } })
  assert.deepEqual(await installer(FICHIERS, io), { ok: false, raison: PAS_DE_RESEAU })
  assert.deepEqual(io.disque.get('/data/models/ggml-base.bin.part'), MODELE.slice(0, 4))
  assert.equal(io.disque.has('/data/models/ggml-base.bin'), false)
})

test('une réponse HTTP inattendue est nommée', async () => {
  const io = fauxDisque({ statut: 404 })
  assert.deepEqual(await installer(FICHIERS, io), { ok: false, raison: 'Le téléchargement de ffmpeg a échoué (HTTP 404).' })
})

test('l’annulation garde la partie reçue pour la prochaine fois', async () => {
  const controleur = new AbortController()
  const io = fauxDisque({ coupe: () => controleur.abort() })
  assert.deepEqual(await installer(FICHIERS, io, { signal: controleur.signal }), { ok: false, annule: true })
  assert.equal(io.disque.get('/data/outils/ffmpeg.part').length, 4)
})

test('un essai raté est expliqué', async () => {
  const io = fauxDisque({ essai: { ok: false, raison: 'whisper-cli ne démarre pas.' } })
  assert.deepEqual(await installer(FICHIERS, io), { ok: false, raison: 'whisper-cli ne démarre pas.' })
})

test('l’essai convertit puis transcrit l’extrait et nettoie son dossier', async () => {
  const lances = []
  const supprimes = []
  const io = {
    threads: 2,
    tempDir: async () => '/tmp/vocaux-essai',
    removeDir: async (d) => { supprimes.push(d) },
    run: async (argv) => { lances.push(argv[0]); return { code: 0, stderr: '' } },
  }
  const outils = { ffmpeg: '/d/outils/ffmpeg', whisper: '/d/outils/whisper-cli', modele: '/d/models/ggml-tiny.bin' }
  assert.deepEqual(await essaiLocal(io, { outils, extrait: '/res/essai.ogg' }), { ok: true })
  assert.deepEqual(lances, ['/d/outils/ffmpeg', '/d/outils/whisper-cli'])
  assert.deepEqual(supprimes, ['/tmp/vocaux-essai'])
  const casse = { ...io, run: async (argv) => (argv[0].endsWith('ffmpeg') ? { code: 127, stderr: '' } : { code: 0, stderr: '' }) }
  assert.match((await essaiLocal(casse, { outils, extrait: '/res/essai.ogg' })).raison, /ffmpeg ne fonctionne pas sur cet ordinateur \(code 127\)/)
  assert.match((await essaiLocal(io, { outils: { ...outils, whisper: null }, extrait: 'x' })).raison, /Il manque whisper-cli après l'installation/)
})
