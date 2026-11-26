// Backend TinyJS de Textavo : branche le pipeline et la base sur le runtime txiki.js.
import { Database } from 'tjs:sqlite'
import { ouvrirDepot } from './lib/db.js'
import { sha256Hex } from './lib/hash.js'
import { creerPipeline } from './lib/pipeline.js'
import { outilsManquants, resoudreOutils } from './lib/tools.js'
import { requeteFts } from '../shared/search.js'
import { versSrt, versTxt } from '../shared/exports.js'

const tjs: any = (globalThis as any).tjs
const decoder = new TextDecoder()
const WINDOWS = tjs.env.OS === 'Windows_NT'

function codeSortie(statut: any): number {
  if (statut && typeof statut.term_signal === 'number' && statut.term_signal !== 0) return 128 + statut.term_signal
  if (statut && typeof statut.exit_status === 'number') return statut.exit_status
  return typeof statut === 'number' ? statut : 0
}

async function existe(chemin: string): Promise<boolean> {
  try {
    await tjs.stat(chemin)
    return true
  } catch {
    return false
  }
}

async function lister(dossier: string): Promise<string[]> {
  const noms: string[] = []
  try {
    for await (const entree of await tjs.readDir(dossier)) noms.push(entree.name)
  } catch {
    // Dossier absent : aucun modèle.
  }
  return noms
}

// whisper-cli et ffmpeg séparent aussi leurs lignes de progression par \r.
async function lignes(flux: any, surLigne?: (ligne: string) => void): Promise<string> {
  if (!flux) return ''
  let tout = ''
  let reste = ''
  const recevoir = (octets: Uint8Array) => {
    const texte = decoder.decode(octets, { stream: true })
    tout += texte
    reste += texte
    const morceaux = reste.split(/\r\n|\r|\n/)
    reste = morceaux.pop() ?? ''
    for (const ligne of morceaux) surLigne?.(ligne)
  }
  try {
    if (typeof flux.getReader === 'function') {
      const lecteur = flux.getReader()
      for (;;) {
        const { done, value } = await lecteur.read()
        if (done) break
        if (value) recevoir(value)
      }
    } else {
      const tampon = new Uint8Array(65536)
      for (;;) {
        const lus = await flux.read(tampon)
        if (!lus) break
        recevoir(tampon.slice(0, lus))
      }
    }
  } catch {
    // Flux fermé par l'arrêt du programme.
  }
  if (reste) surLigne?.(reste)
  return tout
}

async function lancer(argv: string[], options: any = {}) {
  const enfant = tjs.spawn(argv, { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })
  const arreter = () => {
    try {
      enfant.kill('SIGTERM')
    } catch {
      // Déjà terminé.
    }
  }
  options.signal?.addEventListener('abort', arreter, { once: true })
  try {
    const [, stderr, statut] = await Promise.all([lignes(enfant.stdout, options.onStdoutLine), lignes(enfant.stderr, options.onStderrLine), enfant.wait()])
    return { code: codeSortie(statut), stderr }
  } finally {
    options.signal?.removeEventListener('abort', arreter)
  }
}

async function creerEtat(app: any) {
  const chemins = await app.paths()
  await tjs.makeDir(chemins.data, { recursive: true })
  const depot = ouvrirDepot(new Database(`${chemins.data}/vocaux.db`))
  const io: any = {
    repo: depot,
    threads: Math.max(1, Math.min(8, (tjs.system?.cpus?.length ?? 4) - 1)),
    now: () => Date.now(),
    push: (nom: string, donnees: unknown) => app.push(nom, donnees),
    fileSize: async (chemin: string) => (await tjs.stat(chemin)).size,
    hashFile: async (chemin: string) => sha256Hex(await tjs.readFile(chemin)),
    readText: async (chemin: string) => decoder.decode(await tjs.readFile(chemin)),
    readBytes: (chemin: string) => tjs.readFile(chemin),
    tempDir: () => tjs.makeTempDir(`${tjs.tmpDir}/vocaux-XXXXXX`),
    removeDir: (chemin: string) => tjs.remove(chemin),
    run: lancer,
    tools: () => resoudreOutils({ executables: chemins.executables, resources: chemins.resources, pathEnv: tjs.env.PATH ?? tjs.env.Path, existe, lister, windows: WINDOWS }),
  }
  return { chemins, depot, io, pipeline: creerPipeline(io) }
}

let etat: Promise<any> | null = null
const pret = (app: any) => (etat ??= creerEtat(app))

export async function init(app: any) {
  await pret(app)
}

export const api = {
  async demarrage(_args: any, app: any) {
    const { io, depot, pipeline } = await pret(app)
    return { ok: true, manque: outilsManquants(await io.tools()), contacts: depot.listerContacts(), recents: depot.derniersVocaux(3), travail: pipeline.enCours() }
  },
  async deposer(args: any, app: any) {
    return (await pret(app)).pipeline.deposer(args ?? {})
  },
  async annuler(_args: any, app: any) {
    return (await pret(app)).pipeline.annuler()
  },
  async vocal(args: any, app: any) {
    return (await pret(app)).depot.lireVocal(Number(args?.id)) ?? { ok: false, raison: 'Vocal introuvable.' }
  },
  async historique(args: any, app: any) {
    const { depot } = await pret(app)
    const contactId = args?.contactId == null ? null : Number(args.contactId)
    return { ok: true, vocaux: depot.chercherVocaux({ fts: requeteFts(args?.recherche), contactId, limite: 200 }) }
  },
  async supprimerVocal(args: any, app: any) {
    ;(await pret(app)).depot.supprimerVocal(Number(args?.id))
    return { ok: true }
  },
  async exporter(args: any, app: any) {
    const vocal = (await pret(app)).depot.lireVocal(Number(args?.id))
    if (!vocal) return { ok: false, raison: 'Vocal introuvable.' }
    if (args?.format !== 'txt' && args?.format !== 'srt') return { ok: false, raison: "Format d'export inconnu." }
    if (typeof args?.chemin !== 'string' || !args.chemin.startsWith('/')) return { ok: false, raison: 'Chemin de destination invalide.' }
    await tjs.writeFile(args.chemin, args.format === 'srt' ? versSrt(vocal.segments) : versTxt(vocal.segments))
    return { ok: true }
  },
}
