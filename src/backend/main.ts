// Backend TinyJS de Textavo : branche le pipeline et la base sur le runtime txiki.js.
import { Database } from 'tjs:sqlite'
import { ouvrirDepot } from './lib/db.js'
import { sha256Hex } from './lib/hash.js'
import { essaiLocal, installer as installerFichiers } from './lib/installation.js'
import { creerPipeline } from './lib/pipeline.js'
import { creerResumes } from './lib/resumes.js'
import { outilsManquants, resoudreOutils } from './lib/tools.js'
import { DEPOT, MODELES, OUTILS, fichiersAInstaller, systeme } from '../shared/catalogue.js'
import { validerContact } from '../shared/contacts.js'
import { debutMois } from '../shared/couts.js'
import { requeteFts } from '../shared/search.js'
import { versSrt, versTxt } from '../shared/exports.js'
import { lireReglages, validerReglage } from '../shared/reglages.js'

const tjs: any = (globalThis as any).tjs
const decoder = new TextDecoder()
const WINDOWS = tjs.env.OS === 'Windows_NT'
const SECRETS = ['openai', 'anthropic']

async function lireSecret(app: any, nom: string): Promise<string | null> {
  try {
    return (await app.secrets.get(nom)) || null
  } catch {
    return null
  }
}

async function presenceCles(app: any) {
  return { openai: Boolean(await lireSecret(app, 'openai')), anthropic: Boolean(await lireSecret(app, 'anthropic')) }
}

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
  const purger = () => {
    try {
      depot.purger(Date.now())
    } catch (erreur) {
      console.error('Purge des vocaux impossible :', String((erreur as Error)?.message ?? erreur))
    }
  }
  purger()
  setInterval(purger, 24 * 60 * 60 * 1000)
  const reglages = () => lireReglages(depot.lireReglages())
  const io: any = {
    repo: depot,
    reglages,
    cle: (nom: string) => lireSecret(app, nom),
    fetch: (url: string, options: any) => fetch(url, options),
    threads: Math.max(1, Math.min(8, (tjs.system?.cpus?.length ?? 4) - 1)),
    now: () => Date.now(),
    push: (nom: string, donnees: unknown) => app.push(nom, donnees),
    fileSize: async (chemin: string) => (await tjs.stat(chemin)).size,
    hashFile: async (chemin: string) => sha256Hex(await tjs.readFile(chemin)),
    readText: async (chemin: string) => decoder.decode(await tjs.readFile(chemin)),
    readBytes: (chemin: string) => tjs.readFile(chemin),
    tempDir: () => tjs.makeTempDir(`${tjs.tmpDir}/vocaux-XXXXXX`),
    removeDir: (chemin: string) => tjs.remove(chemin),
    removeFile: (chemin: string) => tjs.remove(chemin),
    run: lancer,
    tools: (modele: string = reglages().modele) => resoudreOutils({ executables: chemins.executables, resources: chemins.resources, donnees: chemins.data, pathEnv: tjs.env.PATH ?? tjs.env.Path, existe, lister, windows: WINDOWS }, modele),
  }
  const depenses = () => {
    const { plafondEur, cloudActive } = reglages()
    return { depenseEur: depot.depensesDepuis(debutMois(Date.now())), plafondEur, cloudActive }
  }
  const ioInstallation = (modele: string) => ({
    racine: chemins.data,
    now: () => Date.now(),
    taille: async (chemin: string) => {
      try {
        return (await tjs.stat(chemin)).size
      } catch {
        return null
      }
    },
    espaceLibre: async () => {
      try {
        const fs = await tjs.statFs(chemins.data)
        return fs.bavail * fs.bsize
      } catch {
        return null
      }
    },
    creerDossier: (chemin: string) => tjs.makeDir(chemin, { recursive: true }),
    supprimer: (chemin: string) => tjs.remove(chemin).catch(() => {}),
    renommer: (de: string, vers: string) => tjs.rename(de, vers),
    rendreExecutable: (chemin: string) => tjs.chmod(chemin, 0o755),
    empreinte: async (chemin: string) => sha256Hex(await tjs.readFile(chemin)),
    ouvrirAjout: (chemin: string) => tjs.open(chemin, 'a'),
    fetch: (url: string, options: any) => fetch(url, options),
    essai: async ({ signal }: { signal?: AbortSignal }) => essaiLocal(io, { outils: await io.tools(modele), extrait: `${chemins.resources}/essai.ogg`, signal }),
  })
  return { chemins, depot, io, ioInstallation, reglages, depenses, pipeline: creerPipeline(io), resumes: creerResumes(io) }
}

const SYSTEME = systeme({ env: tjs.env, plateforme: (globalThis as any).navigator?.platform ?? '' })
let installationEnCours: AbortController | null = null

async function infosInstallation(etatApp: any) {
  const outils = await etatApp.io.tools()
  const proposes = (SYSTEME && OUTILS[SYSTEME as keyof typeof OUTILS]) || []
  return {
    systeme: SYSTEME,
    possible: proposes.length > 0,
    modeles: MODELES.map(({ fichier, libelle, detail, taille }) => ({ fichier, libelle, detail, taille })),
    modele: etatApp.reglages().modele,
    installes: outils.modeles,
    outilsPresents: Boolean(outils.ffmpeg && outils.whisper),
    tailleOutils: proposes.reduce((somme: number, o: any) => somme + o.taille, 0),
  }
}

let etat: Promise<any> | null = null
const pret = (app: any) => (etat ??= creerEtat(app))

export async function init(app: any) {
  await pret(app)
}

export const api = {
  async demarrage(_args: any, app: any) {
    const etatApp = await pret(app)
    const { io, depot, pipeline, reglages, depenses } = etatApp
    const manque = outilsManquants(await io.tools())
    return {
      ok: true, manque, contacts: depot.listerContacts(), recents: depot.derniersVocaux(3), travail: pipeline.enCours(),
      reglages: reglages(), cles: await presenceCles(app), depenses: depenses(),
      installation: manque.length ? await infosInstallation(etatApp) : null,
    }
  },
  async installation(_args: any, app: any) {
    return { ok: true, ...(await infosInstallation(await pret(app))) }
  },
  async installer(args: any, app: any) {
    const { depot, ioInstallation } = await pret(app)
    const modele = String(args?.modele ?? '')
    if (!MODELES.some((m) => m.fichier === modele)) return { ok: false, raison: 'Modèle de transcription inconnu.' }
    if (installationEnCours) return { ok: false, raison: 'Une installation est déjà en cours.' }
    const outils = (SYSTEME && OUTILS[SYSTEME as keyof typeof OUTILS]) || []
    const fichiers = fichiersAInstaller({ outils, modele, depot: tjs.env.TEXTAVO_OUTILS_URL || DEPOT, miroirModeles: tjs.env.TEXTAVO_MODELES_URL })
    if (!fichiers) return { ok: false, raison: 'Textavo ne propose pas encore ses outils pour ce système.' }
    const controleur = new AbortController()
    installationEnCours = controleur
    try {
      const r = await installerFichiers(fichiers, ioInstallation(modele), { signal: controleur.signal, push: (e: unknown) => app.push('installation', e) })
      if (r.ok) depot.ecrireReglage('modele', modele)
      return r
    } finally {
      installationEnCours = null
    }
  },
  async annulerInstallation() {
    installationEnCours?.abort()
    return { ok: true }
  },
  async estimer(args: any, app: any) {
    return (await pret(app)).pipeline.estimer(args ?? {})
  },
  async reglages(_args: any, app: any) {
    const { io, reglages } = await pret(app)
    return { ok: true, reglages: reglages(), cles: await presenceCles(app), modeles: (await io.tools()).modeles }
  },
  async regler(args: any, app: any) {
    const { depot, reglages, depenses } = await pret(app)
    const r = validerReglage(String(args?.nom ?? ''), args?.valeur)
    if (!r.ok) return r
    depot.ecrireReglage(args.nom, r.valeur)
    return { ok: true, reglages: reglages(), depenses: depenses() }
  },
  async enregistrerCle(args: any, app: any) {
    const nom = String(args?.nom ?? '')
    if (!SECRETS.includes(nom)) return { ok: false, raison: 'Clé inconnue.' }
    const valeur = typeof args?.valeur === 'string' ? args.valeur.trim() : ''
    try {
      if (valeur) await app.secrets.set(nom, valeur)
      else await app.secrets.delete(nom)
    } catch {
      return { ok: false, raison: "Le trousseau du système n'a pas pu enregistrer la clé." }
    }
    return { ok: true, cles: await presenceCles(app) }
  },
  async estimerResume(args: any, app: any) {
    return (await pret(app)).resumes.estimer({ vocalId: Number(args?.vocalId) })
  },
  async resumer(args: any, app: any) {
    const { depot, resumes, depenses } = await pret(app)
    const vocalId = Number(args?.vocalId)
    const r = await resumes.resumer({ vocalId, origine: args?.origine, confirme: args?.confirme === true })
    return r.ok ? { ...r, vocal: depot.lireVocal(vocalId), depenses: depenses() } : r
  },
  async creerContact(args: any, app: any) {
    const { depot } = await pret(app)
    const r = validerContact({ nom: args?.nom, precision: args?.precision ?? '' })
    if (!r.ok) return r
    const id = depot.creerContact(r.champs)
    return { ok: true, id, contacts: depot.listerContacts() }
  },
  async modifierContact(args: any, app: any) {
    const { depot } = await pret(app)
    const id = Number(args?.id)
    if (!depot.lireContact(id)) return { ok: false, raison: 'Contact introuvable.' }
    const r = validerContact(args?.champs)
    if (!r.ok) return r
    depot.modifierContact(id, r.champs)
    return { ok: true, contacts: depot.listerContacts() }
  },
  async supprimerContact(args: any, app: any) {
    const { depot } = await pret(app)
    depot.supprimerContact(Number(args?.id))
    return { ok: true, contacts: depot.listerContacts() }
  },
  async depenses(_args: any, app: any) {
    return { ok: true, ...(await pret(app)).depenses() }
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
