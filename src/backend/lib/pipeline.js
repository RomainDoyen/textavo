// Traite un vocal : empreinte, conversion, transcription, enregistrement. Toute entrée-sortie passe par io.
import { coutTranscriptionUsd, debutMois, etatPlafond, versEur } from '../../shared/couts.js'
import { accepte, nomFichier } from '../../shared/fichiers.js'
import { euros } from '../../shared/format.js'
import { cloudPermis } from '../../shared/reglages.js'
import { choisirCoupes, lireSilences } from './coupes.js'
import { argsConversion, argsMorceau, argsSilences, argsSonde, lireDuree, secondesWav } from './ffmpeg.js'
import { ErreurHttp } from './http.js'
import { MODELE_OPENAI, messageOpenAI, transcrireMorceau } from './openai.js'
import { libelleModele, outilsManquants } from './tools.js'
import { argsWhisper, lireLigneSegment, lireProgression, lireResultat } from './whisper.js'

export const FORMAT_REFUSE = 'Format non pris en charge. Formats acceptés : mp3, m4a, ogg, opus, wav, mp4.'
export const FICHIER_ILLISIBLE = 'Le fichier audio est illisible.'
export const DEJA_EN_COURS = 'Une transcription est déjà en cours.'
export const AUCUNE_PAROLE = 'Aucune parole détectée dans ce fichier.'
export const CONFIRMATION_REQUISE = "L'envoi au cloud doit être confirmé."
const ANNULE = 'Transcription annulée.'

export const raisonPlafond = (coutEur, resteEur) => `Ce vocal coûterait environ ${euros(coutEur)} et il reste ${euros(resteEur)} sur le plafond du mois. Rien n'a été envoyé.`

const reessayable = (erreur) => !(erreur instanceof ErreurHttp) || erreur.statut === 0 || erreur.statut === 429 || erreur.statut >= 500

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

  async function permisCloud(contact) {
    return cloudPermis({ reglages: io.reglages(), cles: { openai: Boolean(await io.cle('openai')) }, contact })
  }

  function plafond(coutEur) {
    const { plafondEur } = io.reglages()
    return etatPlafond({ depenseEur: io.repo.depensesDepuis(debutMois(io.now())), plafondEur, estimeEur: coutEur })
  }

  async function envoyerMorceau(cle, octets, nom, signal) {
    for (let essai = 1; ; essai++) {
      try {
        return await transcrireMorceau({ fetch: io.fetch, cle, octets, nom, signal })
      } catch (erreur) {
        if (signal.aborted) throw new Annule()
        if (essai >= 2 || !reessayable(erreur)) throw new Error(messageOpenAI(erreur))
      }
    }
  }

  async function transcrireCloud({ outils, wav, dossier, duree, signal }) {
    const cle = await io.cle('openai')
    const taux = io.reglages().tauxUsdEur
    const sonde = await io.run(argsSilences({ exe: outils.ffmpeg, entree: wav }), { signal })
    if (signal.aborted) throw new Annule()
    const morceaux = choisirCoupes(lireSilences(sonde.stderr), duree)
    const debut = io.now()
    const segments = []
    const appels = []
    let langue = null
    let coutEur = 0
    publier({ segmentsTotal: morceaux.length })
    for (const [i, morceau] of morceaux.entries()) {
      const nom = `morceau-${i + 1}.wav`
      const fichier = `${dossier}/${nom}`
      const decoupe = await io.run(argsMorceau({ exe: outils.ffmpeg, entree: wav, sortie: fichier, debut: morceau.debut, duree: morceau.fin - morceau.debut }), { signal })
      if (signal.aborted) throw new Annule()
      if (decoupe.code !== 0) throw new Error(FICHIER_ILLISIBLE)
      let resultat
      try {
        resultat = await envoyerMorceau(cle, await io.readBytes(fichier), nom, signal)
      } finally {
        await io.removeFile(fichier).catch(() => {})
      }
      const secondes = morceau.fin - morceau.debut
      const usd = coutTranscriptionUsd(secondes)
      const eur = versEur(usd, taux)
      appels.push(io.repo.enregistrerAppel({ creeLe: io.now(), fournisseur: 'openai', unite: 'minutes', quantite: secondes / 60, coutUsd: usd, coutEur: eur, taux }))
      coutEur += eur
      langue ??= resultat.langue
      if (resultat.texte) segments.push({ debut: morceau.debut, fin: morceau.fin, texte: resultat.texte })
      const fait = ((i + 1) / morceaux.length) * 100
      const ecoule = (io.now() - debut) / 1000
      publier({ apercu: segments.slice(-3), segmentsFaits: i + 1, pourcent: pourcentGlobal('transcription', fait), restantS: fait < 100 ? (ecoule * (100 - fait)) / fait : null })
      if (signal.aborted) throw new Annule()
    }
    return { langue, segments, modele: MODELE_OPENAI, coutEur, appels }
  }

  const moteurs = { local: transcrireLocal, cloud: transcrireCloud }

  async function estimer({ chemin, contactId = null } = {}) {
    if (!accepte(chemin)) return { ok: false, raison: FORMAT_REFUSE }
    const connu = io.repo.trouverParEmpreinte(await io.hashFile(chemin))
    if (connu) return { ok: true, cache: true, id: connu.id }
    const permis = await permisCloud(contactId == null ? null : io.repo.lireContact(contactId))
    if (!permis.ok) return { ok: false, raison: permis.raison }
    const outils = await io.tools()
    if (!outils.ffmpeg) return { ok: false, raison: 'Il manque ffmpeg. Relancez Textavo pour réinstaller les outils.' }
    const duree = lireDuree((await io.run(argsSonde({ exe: outils.ffmpeg, entree: chemin }), {})).stderr)
    if (duree === null) return { ok: false, raison: FICHIER_ILLISIBLE }
    const coutEur = versEur(coutTranscriptionUsd(duree), io.reglages().tauxUsdEur)
    const etat = plafond(coutEur)
    return { ok: true, cache: false, duree, coutEur, resteEur: etat.resteEur, refuse: etat.refuse, raison: etat.refuse ? raisonPlafond(coutEur, etat.resteEur) : '' }
  }

  async function deposer({ chemin, contactId = null, moteur = 'local', confirme = false } = {}) {
    if (travail) return { ok: false, raison: DEJA_EN_COURS }
    if (!accepte(chemin)) return { ok: false, raison: FORMAT_REFUSE }
    if (!(moteur in moteurs)) return { ok: false, raison: 'Moteur de transcription inconnu.' }
    const controleur = new AbortController()
    const signal = controleur.signal
    travail = { controleur, etat: {} }
    let dossier = null
    let contact = null
    try {
      contact = contactId == null ? null : io.repo.lireContact(contactId)
      publier({
        nom: nomFichier(chemin), taille: await io.fileSize(chemin), duree: null, contactNom: contact?.nom ?? null, moteur, modele: null,
        etape: 'empreinte', pourcent: 0, restantS: null, apercu: [], segmentsFaits: 0, segmentsTotal: null,
      })
      const empreinte = await io.hashFile(chemin)
      const connu = io.repo.trouverParEmpreinte(empreinte)
      if (connu) return { ok: true, id: connu.id, cache: true }

      if (moteur === 'cloud') {
        const permis = await permisCloud(contact)
        if (!permis.ok) return { ok: false, raison: permis.raison }
        if (confirme !== true) return { ok: false, raison: CONFIRMATION_REQUISE }
      }

      const outils = await io.tools()
      const manque = moteur === 'local' ? outilsManquants(outils) : outils.ffmpeg ? [] : ['ffmpeg']
      if (manque.length) return { ok: false, raison: `Il manque ${manque.join(', ')}. Relancez Textavo pour réinstaller les outils.` }

      dossier = await io.tempDir()
      publier({ etape: 'conversion', pourcent: pourcentGlobal('conversion') })
      const wav = `${dossier}/audio.wav`
      const conversion = await io.run(argsConversion({ exe: outils.ffmpeg, entree: chemin, sortie: wav }), { signal })
      if (signal.aborted) throw new Annule()
      if (conversion.code !== 0) return { ok: false, raison: FICHIER_ILLISIBLE }
      const duree = secondesWav(await io.fileSize(wav))

      if (moteur === 'cloud') {
        const coutEur = versEur(coutTranscriptionUsd(duree), io.reglages().tauxUsdEur)
        const etat = plafond(coutEur)
        if (etat.refuse) return { ok: false, raison: raisonPlafond(coutEur, etat.resteEur) }
      }

      publier({ duree, modele: moteur === 'cloud' ? MODELE_OPENAI : libelleModele(outils.modeleNom), etape: 'transcription', pourcent: pourcentGlobal('transcription') })
      const resultat = await moteurs[moteur]({ outils, wav, dossier, duree, contact, signal })
      if (resultat.segments.length === 0) return { ok: false, raison: AUCUNE_PAROLE }

      publier({ etape: 'enregistrement', pourcent: pourcentGlobal('enregistrement'), restantS: null })
      const id = io.repo.enregistrerVocal({
        empreinte, nom: nomFichier(chemin), duree, langue: resultat.langue, contactId: contact?.id ?? null,
        moteur, modele: resultat.modele, coutEur: resultat.coutEur, segments: resultat.segments, creeLe: io.now(),
      })
      if (resultat.appels?.length) io.repo.rattacherAppels(resultat.appels, id)
      publier({ pourcent: 100 })
      return { ok: true, id, cache: false }
    } catch (erreur) {
      if (erreur instanceof Annule || signal.aborted) return { ok: false, annule: true, raison: ANNULE }
      const raison = String(erreur?.message ?? erreur)
      if (moteur === 'local' && (await permisCloud(contact)).ok) return { ok: false, raison, proposeCloud: true }
      return { ok: false, raison }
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

  return { deposer, estimer, annuler, enCours: () => (travail ? travail.etat : null) }
}
