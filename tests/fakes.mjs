// Faux io pour le pipeline : fichiers en mémoire, vraie base node:sqlite, programmes simulés.
import { DatabaseSync } from 'node:sqlite'
import { ouvrirDepot } from '../src/backend/lib/db.js'
import { lireReglages } from '../src/shared/reglages.js'

export const SEGMENTS = [
  { debut: 0, fin: 14.2, texte: 'Bonjour, c’est Marie de l’atelier Lebon.' },
  { debut: 14.2, fin: 31, texte: 'On avait dit livraison le douze décembre.' },
  { debut: 31, fin: 48, texte: 'Est-ce que c’est faisable ?' },
  { debut: 48, fin: 66, texte: 'Dis-moi aussi combien ça change sur le devis.' },
]

const pad = (n, l = 2) => String(n).padStart(l, '0')
export function temps(s) {
  const ms = Math.round(s * 1000)
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`
}

export const depotMemoire = () => ouvrirDepot(new DatabaseSync(':memory:'))

export async function attendre(condition) {
  for (let i = 0; i < 200; i++) {
    if (condition()) return
    await new Promise((resolve) => setImmediate(resolve))
  }
  throw new Error('condition jamais remplie')
}

export function scenarioLocal({ segments = SEGMENTS, langue = 'fr', secondes = 90, echecWhisper = false, attendreAnnulation = false } = {}) {
  return async (argv, { signal, onStdoutLine, onStderrLine }, io) => {
    if (argv[0].endsWith('ffmpeg')) {
      io.files.set(argv[argv.length - 1], new Uint8Array(44 + secondes * 32000))
      return { code: 0, stderr: '' }
    }
    if (attendreAnnulation) {
      await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
      return { code: 143, stderr: '' }
    }
    if (echecWhisper) return { code: 1, stderr: 'whisper_model_load: failed to allocate memory\n' }
    segments.forEach((segment, i) => {
      onStderrLine?.(`whisper_print_progress_callback: progress = ${Math.round(((i + 1) / segments.length) * 100)}%`)
      onStdoutLine?.(`[${temps(segment.debut)} --> ${temps(segment.fin)}]  ${segment.texte}`)
    })
    const sortie = argv[argv.indexOf('-of') + 1]
    io.files.set(`${sortie}.json`, JSON.stringify({
      result: { language: langue },
      transcription: segments.map((segment) => ({ offsets: { from: segment.debut * 1000, to: segment.fin * 1000 }, text: ` ${segment.texte}` })),
    }))
    return { code: 0, stderr: '' }
  }
}

const hms = (s) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`

export function scenarioCloud({ secondes = 90, silences = [28.5, 61] } = {}) {
  return async (argv, _options, io) => {
    if (argv.includes('-af')) {
      return { code: 0, stderr: silences.map((s) => `[silencedetect @ 0x1] silence_start: ${s - 0.2}\n[silencedetect @ 0x1] silence_end: ${s + 0.2} | silence_duration: 0.4`).join('\n') }
    }
    if (argv.includes('-ss')) {
      const duree = Number(argv[argv.indexOf('-t') + 1])
      io.files.set(argv.at(-1), new Uint8Array(44 + Math.round(duree * 32000)))
      return { code: 0, stderr: '' }
    }
    if (argv.includes('-y')) {
      io.files.set(argv.at(-1), new Uint8Array(44 + secondes * 32000))
      return { code: 0, stderr: '' }
    }
    return { code: 1, stderr: `Input #0, mp3\n  Duration: ${hms(secondes)}, start: 0.000000, bitrate: 64 kb/s\nAt least one output file must be specified\n` }
  }
}

export function reponsesOpenAI(file) {
  const restantes = [...file]
  const appels = []
  const fetch = async (url, options) => {
    appels.push({ url, fichier: options.body.get('file')?.name })
    const r = restantes.length > 1 ? restantes.shift() : restantes[0]
    if (typeof r === 'function') return r()
    if (r === 'reseau') throw new TypeError('fetch failed')
    return { ok: r.statut >= 200 && r.statut < 300, status: r.statut, text: async () => JSON.stringify(r.corps ?? {}) }
  }
  return { fetch, appels }
}

export const texte = (text, code = null) => ({ statut: 200, corps: { text, languages: code ? [{ code }] : [] } })

export function fauxIo({ fichiers = { '/in/Vocal_Marie.m4a': new Uint8Array(1000) }, outils, scenario = scenarioLocal(), reglages = {}, cles = {}, fetch } = {}) {
  const files = new Map(Object.entries(fichiers))
  let horloge = 1_700_000_000_000
  let dossiers = 0
  const lire = (chemin) => {
    if (!files.has(chemin)) throw new Error(`absent : ${chemin}`)
    return files.get(chemin)
  }
  const io = {
    repo: depotMemoire(),
    threads: 4,
    reglages: () => lireReglages(reglages),
    cle: async (nom) => cles[nom] ?? null,
    fetch: fetch ?? (async () => {
      throw new Error('fetch non prévu dans ce test')
    }),
    files,
    lances: [],
    pousses: [],
    supprimes: [],
    now: () => (horloge += 1000),
    push: (nom, donnees) => io.pousses.push({ nom, donnees: structuredClone(donnees) }),
    async fileSize(chemin) {
      const contenu = lire(chemin)
      return typeof contenu === 'string' ? contenu.length : contenu.byteLength
    },
    async hashFile(chemin) {
      return `empreinte:${chemin}:${await io.fileSize(chemin)}`
    },
    async readText(chemin) {
      const contenu = lire(chemin)
      return typeof contenu === 'string' ? contenu : new TextDecoder().decode(contenu)
    },
    async readBytes(chemin) {
      const contenu = lire(chemin)
      return typeof contenu === 'string' ? new TextEncoder().encode(contenu) : contenu
    },
    async tempDir() {
      return `/tmp/vocaux-${++dossiers}`
    },
    async removeDir(chemin) {
      io.supprimes.push(chemin)
      for (const cle of [...files.keys()]) if (cle.startsWith(`${chemin}/`)) files.delete(cle)
    },
    async removeFile(chemin) {
      files.delete(chemin)
    },
    async tools() {
      return outils ?? { ffmpeg: '/exe/ffmpeg', whisper: '/exe/whisper-cli', modeles: ['ggml-base.bin'], modeleNom: 'ggml-base.bin', modele: '/res/models/ggml-base.bin' }
    },
    async run(argv, options = {}) {
      io.lances.push(argv)
      return scenario(argv, options, io)
    },
  }
  return io
}
