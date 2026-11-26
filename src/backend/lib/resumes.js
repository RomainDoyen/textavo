// Résumés d'un vocal : en local par Ollama, ou par Claude sous les règles du cloud (confirmation, plafond, journal des appels).
import { coutResumeUsd, debutMois, estimationResumeUsd, etatPlafond, versEur } from '../../shared/couts.js'
import { euros } from '../../shared/format.js'
import { cloudPermis } from '../../shared/reglages.js'
import { lirePuces, nettoyerTexte, seuilResume } from '../../shared/resume.js'
import { messageAnthropic, resumerAnthropic } from './anthropic.js'
import { resumerOllama } from './ollama.js'
import { CONFIRMATION_REQUISE } from './pipeline.js'

const ORIGINES = ['local', 'cloud']
const DEJA_FAIT = { local: 'Ce vocal a déjà un résumé local.', cloud: 'Ce vocal a déjà un résumé par Claude.' }
const raisonPlafond = (coutEur, resteEur) => `Ce résumé coûterait environ ${euros(coutEur)} et il reste ${euros(resteEur)} sur le plafond du mois. Rien n'a été envoyé.`

export function creerResumes(io) {
  const enCours = new Set()

  function preparer(vocalId, origine) {
    const vocal = io.repo.lireVocal(vocalId)
    if (!vocal) return { ok: false, raison: 'Vocal introuvable.' }
    if (vocal.resumes.some((resume) => resume.origine === origine)) return { ok: false, raison: DEJA_FAIT[origine] }
    const texte = nettoyerTexte(vocal.segments.map((segment) => segment.texte).join(' '))
    const seuil = seuilResume({ texte, duree: vocal.duree })
    return seuil.ok ? { ok: true, vocal, texte } : seuil
  }

  async function permisCloud(vocal) {
    const reglages = io.reglages()
    const cle = await io.cle('anthropic')
    const contact = vocal.contactId == null ? null : io.repo.lireContact(vocal.contactId)
    return { reglages, cle, permis: cloudPermis({ reglages, cles: { anthropic: Boolean(cle) }, contact, fournisseur: 'anthropic' }) }
  }

  function chiffrer(texte, reglages) {
    const coutEur = versEur(estimationResumeUsd(texte), reglages.tauxUsdEur)
    const depenseEur = io.repo.depensesDepuis(debutMois(io.now()))
    const { resteEur, refuse } = etatPlafond({ depenseEur, plafondEur: reglages.plafondEur, estimeEur: coutEur })
    return { coutEur, resteEur, refuse, raison: refuse ? raisonPlafond(coutEur, resteEur) : '' }
  }

  async function estimer({ vocalId } = {}) {
    const prepa = preparer(vocalId, 'cloud')
    if (!prepa.ok) return prepa
    const { reglages, permis } = await permisCloud(prepa.vocal)
    if (!permis.ok) return permis
    return { ok: true, ...chiffrer(prepa.texte, reglages) }
  }

  async function resumerLocal({ vocal, texte }) {
    const { ollamaAdresse, ollamaModele } = io.reglages()
    const r = await resumerOllama({ fetch: io.fetch, adresse: ollamaAdresse, modele: ollamaModele, texte })
    return { brut: r.texte, modele: r.modele, coutEur: 0, vocal }
  }

  async function resumerCloud({ vocal, texte }, confirme) {
    const { reglages, cle, permis } = await permisCloud(vocal)
    if (!permis.ok) return permis
    if (confirme !== true) return { ok: false, raison: CONFIRMATION_REQUISE }
    const chiffre = chiffrer(texte, reglages)
    if (chiffre.refuse) return { ok: false, raison: chiffre.raison }
    let r
    try {
      r = await resumerAnthropic({ fetch: io.fetch, cle, modele: reglages.anthropicModele, texte })
    } catch (erreur) {
      return { ok: false, raison: messageAnthropic(erreur) }
    }
    const coutUsd = coutResumeUsd({ entree: r.entree, sortie: r.sortie })
    const coutEur = versEur(coutUsd, reglages.tauxUsdEur)
    io.repo.enregistrerAppel({ creeLe: io.now(), fournisseur: 'anthropic', vocalId: vocal.id, unite: 'jetons', quantite: r.entree + r.sortie, coutUsd, coutEur, taux: reglages.tauxUsdEur })
    return { brut: r.texte, modele: reglages.anthropicModele, coutEur, vocal }
  }

  async function resumer({ vocalId, origine, confirme } = {}) {
    if (!ORIGINES.includes(origine)) return { ok: false, raison: 'Origine de résumé inconnue.' }
    const verrou = `${vocalId}:${origine}`
    if (enCours.has(verrou)) return { ok: false, raison: 'Ce résumé est déjà en cours.' }
    const prepa = preparer(vocalId, origine)
    if (!prepa.ok) return prepa
    enCours.add(verrou)
    try {
      let r
      try {
        r = origine === 'cloud' ? await resumerCloud(prepa, confirme) : await resumerLocal(prepa)
      } catch (erreur) {
        return { ok: false, raison: String(erreur?.message ?? erreur) }
      }
      if (r.ok === false) return r
      const puces = lirePuces(r.brut)
      if (!puces.length) return { ok: false, raison: 'Le résumé reçu est vide. Réessayez.' }
      const resume = { vocalId, origine, texte: puces.join('\n'), modele: r.modele, coutEur: r.coutEur, creeLe: io.now() }
      io.repo.enregistrerResume(resume)
      return { ok: true, resume: { origine, texte: resume.texte, modele: resume.modele, coutEur: resume.coutEur, creeLe: resume.creeLe } }
    } finally {
      enCours.delete(verrou)
    }
  }

  return { estimer, resumer }
}
