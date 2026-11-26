// Traite un vocal : empreinte, conversion, transcription, enregistrement. Toute entrée-sortie passe par io.
import { accepte, nomFichier } from '../../shared/fichiers.js'
import { argsConversion, secondesWav } from './ffmpeg.js'
import { libelleModele, outilsManquants } from './tools.js'
import { argsWhisper, lireLigneSegment, lireProgression, lireResultat } from './whisper.js'

export const FORMAT_REFUSE = 'Format non pris en charge. Formats acceptés : mp3, m4a, ogg, opus, wav, mp4.'
export const FICHIER_ILLISIBLE = 'Le fichier audio est illisible.'
export const DEJA_EN_COURS = 'Une transcription est déjà en cours.'
export const AUCUNE_PAROLE = 'Aucune parole détectée dans ce fichier.'
const ANNULE = 'Transcription annulée.'

export class Annule extends Error {
  constructor() {
    super(ANNULE)
    this.name = 'Annule'
  }
}

export function pourcentGlobal(etape, avancement = 0) {
  const part = Math.min(100, Math.max(0, avancement)) / 100
  if (etape === 'empreinte') return 0
  if (etape === 'conversion') return 2 + 3 * part
  if (etape === 'transcription') return 5 + 90 * part
  return 95 + 5 * part
}

const derniereLigne = (texte) => String(texte).trim().split(/\r?\n/).pop() ?? ''

export function raisonEchecLocal(code, stderr) {
  if (code === 137 || /failed to allocate|out of memory|bad_alloc/i.test(stderr)) return 'Mémoire insuffisante pour le modèle choisi.'
  return `whisper-cli a échoué (code ${code}). ${derniereLigne(stderr)}`.trim()
}

export function creerPipeline(io) {
  let travail = null

  function publier(champs) {
    travail.etat = { ...travail.etat, ...champs }
    io.push('travail', travail.etat)
  }

  async function transcrireLocal({ outils, wav, dossier, signal }) {
    const sortie = `${dossier}/sortie`
    const debut = io.now()
    const apercu = []
    let avancement = 0
    const resultat = await io.run(argsWhisper({ exe: outils.whisper, modele: outils.modele, wav, sortie, threads: io.threads }), {
      signal,
      onStdoutLine(ligne) {
        const segment = lireLigneSegment(ligne)
        if (!segment) return
        apercu.push(segment)
        const total = avancement > 0 ? Math.max(apercu.length, Math.round(apercu.length / (avancement / 100))) : null
        publier({ apercu: apercu.slice(-3), segmentsFaits: apercu.length, segmentsTotal: total })
      },
      onStderrLine(ligne) {
        const progression = lireProgression(ligne)
        if (progression === null) return
        avancement = progression
        const ecoule = (io.now() - debut) / 1000
        const restantS = progression > 0 && progression < 100 ? (ecoule * (100 - progression)) / progression : null
        publier({ pourcent: pourcentGlobal('transcription', progression), restantS })
      },
    })
    if (signal.aborted) throw new Annule()
    if (resultat.code !== 0) throw new Error(raisonEchecLocal(resultat.code, resultat.stderr))
    const { langue, segments } = lireResultat(await io.readText(`${sortie}.json`))
    return { langue, segments, modele: libelleModele(outils.modeleNom), coutEur: 0 }
  }

  const moteurs = { local: transcrireLocal }

  async function deposer({ chemin, contactId = null, moteur = 'local' } = {}) {
    if (travail) return { ok: false, raison: DEJA_EN_COURS }
    if (!accepte(chemin)) return { ok: false, raison: FORMAT_REFUSE }
    if (!(moteur in moteurs)) return { ok: false, raison: 'Moteur de transcription inconnu.' }
    const controleur = new AbortController()
    const signal = controleur.signal
    travail = { controleur, etat: {} }
    let dossier = null
    try {
      const contact = contactId == null ? null : io.repo.lireContact(contactId)
      publier({
        nom: nomFichier(chemin), taille: await io.fileSize(chemin), duree: null, contactNom: contact?.nom ?? null, moteur, modele: null,
        etape: 'empreinte', pourcent: 0, restantS: null, apercu: [], segmentsFaits: 0, segmentsTotal: null,
      })
      const empreinte = await io.hashFile(chemin)
      const connu = io.repo.trouverParEmpreinte(empreinte)
      if (connu) return { ok: true, id: connu.id, cache: true }

      const outils = await io.tools()
      const manque = moteur === 'local' ? outilsManquants(outils) : outils.ffmpeg ? [] : ['ffmpeg']
      if (manque.length) return { ok: false, raison: `Il manque ${manque.join(', ')}. Lancez « npm run outils ».` }

      dossier = await io.tempDir()
      publier({ etape: 'conversion', pourcent: pourcentGlobal('conversion') })
      const wav = `${dossier}/audio.wav`
      const conversion = await io.run(argsConversion({ exe: outils.ffmpeg, entree: chemin, sortie: wav }), { signal })
      if (signal.aborted) throw new Annule()
      if (conversion.code !== 0) return { ok: false, raison: FICHIER_ILLISIBLE }
      const duree = secondesWav(await io.fileSize(wav))

      publier({ duree, modele: libelleModele(outils.modeleNom), etape: 'transcription', pourcent: pourcentGlobal('transcription') })
      const resultat = await moteurs[moteur]({ outils, wav, dossier, duree, contact, signal })
      if (resultat.segments.length === 0) return { ok: false, raison: AUCUNE_PAROLE }

      publier({ etape: 'enregistrement', pourcent: pourcentGlobal('enregistrement'), restantS: null })
      const id = io.repo.enregistrerVocal({
        empreinte, nom: nomFichier(chemin), duree, langue: resultat.langue, contactId: contact?.id ?? null,
        moteur, modele: resultat.modele, coutEur: resultat.coutEur, segments: resultat.segments, creeLe: io.now(),
      })
      publier({ pourcent: 100 })
      return { ok: true, id, cache: false }
    } catch (erreur) {
      if (erreur instanceof Annule || signal.aborted) return { ok: false, annule: true, raison: ANNULE }
      return { ok: false, raison: String(erreur?.message ?? erreur) }
    } finally {
      if (dossier) await io.removeDir(dossier).catch(() => {})
      travail = null
    }
  }

  function annuler() {
    if (!travail) return { ok: false, raison: 'Aucune transcription en cours.' }
    travail.controleur.abort()
    return { ok: true }
  }

  return { deposer, annuler, enCours: () => (travail ? travail.etat : null) }
}
