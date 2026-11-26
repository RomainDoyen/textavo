import { page } from './layout.js'
import { contacts } from './screens/contacts.js'
import { enCours } from './screens/en-cours.js'
import { historique, lignesHistorique } from './screens/historique.js'
import { nouveau } from './screens/nouveau.js'
import { preparation } from './screens/preparation.js'
import { reglages } from './screens/reglages.js'
import { lignesSegments, resultat } from './screens/resultat.js'
import { questionSuppression } from '../shared/contacts.js'
import { FORMATS, accepte, nomFichier } from '../shared/fichiers.js'
import { nomExport, texteSeul } from '../shared/exports.js'
import { dureeLongue, euros } from '../shared/format.js'
import { REGLAGES_DEFAUT, cloudPermis } from '../shared/reglages.js'

export const etat = {
  route: 'nouveau',
  erreur: '',
  proposeCloud: false,
  manque: [],
  moteur: 'local',
  contactId: null,
  contacts: [],
  recents: [],
  cloud: { ok: false, raison: "Le cloud s'active dans Réglages." },
  reglages: { ...REGLAGES_DEFAUT },
  cles: { openai: false, anthropic: false },
  depenses: { depenseEur: 0, plafondEur: 10, cloudActive: false },
  travail: null,
  vocal: null,
  cache: false,
  recherche: '',
  historique: { recherche: '', contactId: null, vocaux: [] },
  modeles: [],
  preparation: null,
  replies: [],
  resume: { enCours: null, erreur: '' },
  erreurContact: '',
  erreurReglages: '',
}

const ecrans = { nouveau, 'en-cours': enCours, resultat, historique, contacts, reglages }
const NOMS_CLES = { openai: 'OpenAI', anthropic: 'Anthropic' }
const actifs = { resultat: 'historique', 'en-cours': 'nouveau' }
let racine = null

export async function appeler(nom, args) {
  if (typeof tiny === 'undefined') return { ok: false, raison: "L'application doit tourner dans TinyJS." }
  try {
    return await tiny.api.call(nom, args ?? {})
  } catch (message) {
    return { ok: false, raison: String(message) }
  }
}

export function rendre() {
  if (!racine) return
  if (etat.route === 'resultat' && !etat.vocal) etat.route = 'nouveau'
  if (etat.route === 'preparation' && !etat.preparation) etat.route = 'nouveau'
  const ecran = ecrans[etat.route] ?? ecrans.nouveau
  const focus = document.activeElement?.id
  racine.innerHTML = etat.route === 'preparation'
    ? String(preparation(etat))
    : String(page({ actif: actifs[etat.route] ?? etat.route, depenses: etat.depenses, main: ecran(etat) }))
  if (focus) document.getElementById(focus)?.focus()
}

async function chargerReglages() {
  const r = await appeler('reglages')
  if (r.ok === false) etat.erreurReglages = r.raison
  else Object.assign(etat, { reglages: r.reglages, cles: r.cles, modeles: r.modeles })
  majCloud()
  if (etat.route === 'reglages') rendre()
}

function majContacts(liste) {
  etat.contacts = liste
  const ids = new Set(liste.map((c) => c.id))
  if (!ids.has(etat.contactId)) etat.contactId = null
  if (!ids.has(etat.historique.contactId)) etat.historique.contactId = null
  majCloud()
  rendre()
}

async function modifierContact(el, champs) {
  const r = await appeler('modifierContact', { id: Number(el.dataset.id), champs })
  etat.erreurContact = r.ok ? '' : r.raison
  if (r.ok) return majContacts(r.contacts)
  rendre()
}

async function regler(nom, valeur) {
  const r = await appeler('regler', { nom, valeur })
  etat.erreurReglages = r.ok ? '' : r.raison
  if (r.ok) Object.assign(etat, { reglages: r.reglages, depenses: r.depenses })
  majCloud()
  rendre()
}

export async function chargerHistorique() {
  const { recherche, contactId } = etat.historique
  const r = await appeler('historique', { recherche, contactId })
  etat.historique.vocaux = r.ok === false ? [] : r.vocaux
  const zone = racine?.querySelector('[data-zone="historique"]')
  if (zone && etat.route === 'historique') zone.innerHTML = String(lignesHistorique(etat.historique))
}

const entrees = {
  historique: chargerHistorique,
  contacts: () => rafraichir(),
  reglages: chargerReglages,
}

async function majDepenses() {
  const d = await appeler('depenses')
  if (d.ok === false) return
  etat.depenses = { depenseEur: d.depenseEur, plafondEur: d.plafondEur, cloudActive: d.cloudActive }
  rendre()
}

export function majCloud() {
  const contact = etat.contacts.find((c) => c.id === etat.contactId) ?? null
  etat.cloud = cloudPermis({ reglages: etat.reglages, cles: etat.cles, contact })
  if (!etat.cloud.ok && etat.moteur === 'cloud') etat.moteur = 'local'
}

export async function rafraichir() {
  const r = await appeler('demarrage')
  if (r.ok === false) {
    etat.erreur = r.raison
    return rendre()
  }
  Object.assign(etat, { manque: r.manque, contacts: r.contacts, recents: r.recents, reglages: r.reglages, cles: r.cles, depenses: r.depenses })
  majCloud()
  if (r.manque.length && r.installation && etat.route !== 'preparation') {
    etat.preparation = { ...r.installation, phase: 'choix', progression: null, raison: '', note: '', retour: null }
    etat.route = 'preparation'
  }
  if (r.travail && !etat.travail) {
    etat.travail = r.travail
    etat.route = 'en-cours'
  }
  rendre()
}

export async function ouvrir(id, cache = false) {
  const vocal = await appeler('vocal', { id })
  if (!vocal || vocal.ok === false) {
    etat.erreur = vocal?.raison ?? 'Vocal introuvable.'
    etat.route = 'nouveau'
    return rendre()
  }
  Object.assign(etat, { vocal, cache, recherche: '', route: 'resultat', replies: [], resume: { enCours: null, erreur: '' } })
  rendre()
}

export async function lancer(chemin, options = {}) {
  if (etat.travail || etat.route === 'preparation') return
  if (!accepte(chemin)) {
    etat.erreur = `Format non pris en charge : ${nomFichier(chemin)}.`
    etat.route = 'nouveau'
    return rendre()
  }
  const moteur = options.moteur ?? etat.moteur
  if (moteur === 'cloud' && options.confirme !== true) return confirmerCloud(chemin)
  Object.assign(etat, { erreur: '', proposeCloud: false, dernierChemin: chemin, route: 'en-cours' })
  etat.travail = { nom: nomFichier(chemin), etape: 'empreinte', pourcent: 0, apercu: [], moteur, segmentsFaits: 0 }
  rendre()
  const r = await appeler('deposer', { chemin, contactId: etat.contactId, moteur, confirme: options.confirme === true })
  etat.travail = null
  if (r.ok) {
    await ouvrir(r.id, r.cache)
    return majDepenses()
  }
  Object.assign(etat, { route: 'nouveau', erreur: r.annule ? '' : r.raison, proposeCloud: r.proposeCloud === true })
  await rafraichir()
}

async function confirmerCloud(chemin) {
  Object.assign(etat, { erreur: '', proposeCloud: false, dernierChemin: chemin })
  const estimation = await appeler('estimer', { chemin, contactId: etat.contactId })
  if (!estimation.ok) {
    Object.assign(etat, { erreur: estimation.raison, route: 'nouveau' })
    return rendre()
  }
  if (estimation.cache) return ouvrir(estimation.id, true)
  if (estimation.refuse) return tiny.dialog.alert("Plafond du cloud atteint", { detail: estimation.raison })
  const ok = await tiny.dialog.confirm(`Envoyer « ${nomFichier(chemin)} » à OpenAI ?`, {
    detail: `Durée : ${dureeLongue(estimation.duree)}. Coût estimé : ${euros(estimation.coutEur)}. Reste sur le plafond du mois : ${euros(estimation.resteEur)}.`,
    ok: 'Envoyer',
    cancel: 'Annuler',
  })
  if (ok) await lancer(chemin, { moteur: 'cloud', confirme: true })
}

function signaler(el, texte) {
  const libelle = el.lastChild
  const avant = libelle.textContent
  libelle.textContent = texte
  setTimeout(() => {
    libelle.textContent = avant
  }, 1500)
}

async function exporter(el, format) {
  const chemin = await tiny.dialog.saveFile({ types: [format], name: nomExport(etat.vocal.nom, format) })
  if (!chemin) return
  const r = await appeler('exporter', { id: etat.vocal.id, format, chemin })
  if (r.ok) signaler(el, 'Exporté')
  else await tiny.dialog.alert("L'export a échoué.", { detail: r.raison })
}

export const actions = {
  aller(el) {
    etat.erreur = ''
    etat.route = ecrans[el.dataset.route] ? el.dataset.route : 'nouveau'
    rendre()
    entrees[etat.route]?.()
  },
  async choisir() {
    const chemin = await tiny.dialog.openFile({ types: FORMATS })
    if (chemin) await lancer(chemin)
  },
  moteur(el) {
    if (el.disabled) return
    etat.moteur = el.dataset.moteur
    rendre()
  },
  annuler() {
    return appeler('annuler')
  },
  'reessayer-cloud'() {
    if (etat.dernierChemin) return lancer(etat.dernierChemin, { moteur: 'cloud' })
  },
  ouvrir(el) {
    return ouvrir(Number(el.dataset.id))
  },
  copier(el) {
    tiny.clipboard.write({ text: texteSeul(etat.vocal.segments) })
    signaler(el, 'Copié')
  },
  'copier-segment'(el) {
    tiny.clipboard.write({ text: etat.vocal.segments[Number(el.dataset.index)].texte })
    signaler(el, 'Copié')
  },
  'exporter-txt'(el) {
    return exporter(el, 'txt')
  },
  'exporter-srt'(el) {
    return exporter(el, 'srt')
  },
  async 'supprimer-vocal'(el) {
    const vocal = etat.historique.vocaux.find((v) => v.id === Number(el.dataset.id))
    const ok = await tiny.dialog.confirm(`Supprimer « ${vocal?.nom ?? 'ce vocal'} » ?`, { detail: 'La transcription et les résumés seront effacés. Cette action est définitive.', ok: 'Supprimer', cancel: 'Annuler' })
    if (!ok) return
    await appeler('supprimerVocal', { id: Number(el.dataset.id) })
    await chargerHistorique()
    await rafraichir()
  },
  'choisir-modele'(el) {
    if (etat.preparation?.phase !== 'choix') return
    etat.preparation.modele = el.dataset.modele
    rendre()
  },
  async installer() {
    const p = etat.preparation
    if (!p || p.phase === 'installation' || !p.possible) return
    Object.assign(p, { phase: 'installation', progression: null, raison: '', note: '' })
    rendre()
    const r = await appeler('installer', { modele: p.modele })
    if (r.ok) p.phase = 'pret'
    else if (r.annule) Object.assign(p, { phase: 'choix', note: 'Installation interrompue. Ce qui a été reçu est gardé pour la prochaine fois.' })
    else Object.assign(p, { phase: 'erreur', raison: r.raison })
    rendre()
  },
  'annuler-installation'() {
    return appeler('annulerInstallation')
  },
  async commencer() {
    const retour = etat.preparation?.retour ?? 'nouveau'
    etat.preparation = null
    etat.route = retour
    await rafraichir()
    entrees[etat.route]?.()
  },
  'revenir-choix'() {
    if (etat.preparation?.phase !== 'erreur') return
    Object.assign(etat.preparation, { phase: 'choix', raison: '', progression: null })
    rendre()
  },
  'fermer-preparation'() {
    return actions.commencer()
  },
  async 'changer-modele'() {
    const r = await appeler('installation')
    if (r.ok === false) {
      etat.erreurReglages = r.raison
      return rendre()
    }
    etat.preparation = { ...r, phase: 'choix', progression: null, raison: '', note: '', retour: 'reglages' }
    etat.route = 'preparation'
    rendre()
  },
  'replier-resume'(el) {
    const origine = el.dataset.origine
    etat.replies = etat.replies.includes(origine) ? etat.replies.filter((o) => o !== origine) : [...etat.replies, origine]
    rendre()
  },
  async resumer(el) {
    if (el.disabled || etat.resume.enCours || !etat.vocal) return
    const origine = el.dataset.origine
    const vocalId = etat.vocal.id
    if (origine === 'cloud') {
      const e = await appeler('estimerResume', { vocalId })
      if (!e.ok) {
        etat.resume = { enCours: null, erreur: e.raison }
        return rendre()
      }
      if (e.refuse) return tiny.dialog.alert('Plafond du cloud atteint', { detail: e.raison })
      const ok = await tiny.dialog.confirm('Résumer ce vocal avec Claude ?', {
        detail: `Le texte de la transcription part chez Anthropic. Coût estimé : ${euros(e.coutEur)}. Reste sur le plafond du mois : ${euros(e.resteEur)}.`,
        ok: 'Résumer',
        cancel: 'Annuler',
      })
      if (!ok) return
    }
    etat.resume = { enCours: origine, erreur: '' }
    rendre()
    const r = await appeler('resumer', { vocalId, origine, confirme: origine === 'cloud' })
    etat.resume = { enCours: null, erreur: r.ok ? '' : r.raison }
    if (r.ok && etat.vocal?.id === vocalId) Object.assign(etat, { vocal: r.vocal, depenses: r.depenses })
    rendre()
  },
  async 'supprimer-contact'(el) {
    const contact = etat.contacts.find((c) => c.id === Number(el.dataset.id))
    if (!contact) return
    const detail = contact.nbVocaux ? 'Ses transcriptions et ses résumés seront effacés. Cette action est définitive.' : 'Cette action est définitive.'
    const ok = await tiny.dialog.confirm(questionSuppression(contact), { detail, ok: 'Supprimer', cancel: 'Annuler' })
    if (!ok) return
    const r = await appeler('supprimerContact', { id: contact.id })
    if (r.ok) majContacts(r.contacts)
  },
  async 'enregistrer-cle'(el) {
    const nom = el.dataset.nom
    const champ = racine.querySelector(`#cle-${nom}`)
    const valeur = champ?.value.trim() ?? ''
    if (!valeur) {
      etat.erreurReglages = `Collez la clé ${NOMS_CLES[nom]} avant de l'enregistrer.`
      return rendre()
    }
    champ.value = ''
    const r = await appeler('enregistrerCle', { nom, valeur })
    etat.erreurReglages = r.ok ? '' : r.raison
    if (r.ok) etat.cles = r.cles
    majCloud()
    rendre()
    if (r.ok) signaler(racine.querySelector(`[data-action="enregistrer-cle"][data-nom="${nom}"]`), 'Enregistrée')
  },
  async 'effacer-cle'(el) {
    if (el.disabled) return
    const nom = el.dataset.nom
    const ok = await tiny.dialog.confirm(`Effacer la clé ${NOMS_CLES[nom]} ?`, { detail: 'Le cloud ne pourra plus utiliser ce service tant qu’une autre clé n’est pas enregistrée.', ok: 'Effacer', cancel: 'Annuler' })
    if (!ok) return
    const r = await appeler('enregistrerCle', { nom, valeur: '' })
    etat.erreurReglages = r.ok ? '' : r.raison
    if (r.ok) etat.cles = r.cles
    majCloud()
    rendre()
  },
}

export const soumissions = {
  async 'ajouter-contact'(form) {
    const r = await appeler('creerContact', { nom: form.elements.nom.value, precision: form.elements.precision.value })
    etat.erreurContact = r.ok ? '' : r.raison
    if (r.ok) return majContacts(r.contacts)
    rendre()
  },
}

export const changements = {
  contact(el) {
    etat.contactId = el.value === '' ? null : Number(el.value)
    majCloud()
    rendre()
  },
  'filtre-contact'(el) {
    etat.historique.contactId = el.value === '' ? null : Number(el.value)
    return chargerHistorique()
  },
  'contact-nom'(el) {
    return modifierContact(el, { nom: el.value })
  },
  'contact-precision'(el) {
    return modifierContact(el, { precision: el.value })
  },
  'contact-cloud'(el) {
    return modifierContact(el, { cloudAutorise: el.checked })
  },
  'contact-conservation'(el) {
    return modifierContact(el, { conservationMois: Number(el.value) })
  },
  regler(el) {
    return regler(el.dataset.nom, el.type === 'checkbox' ? el.checked : el.value)
  },
}

let attenteHistorique = null

export const saisies = {
  recherche(el) {
    etat.recherche = el.value
    const zone = racine.querySelector('[data-zone="segments"]')
    if (zone && etat.vocal) zone.innerHTML = String(lignesSegments(etat.vocal.segments, etat.recherche))
  },
  'recherche-historique'(el) {
    etat.historique.recherche = el.value
    clearTimeout(attenteHistorique)
    attenteHistorique = setTimeout(chargerHistorique, 200)
  },
}

export function demarrer() {
  if (typeof document === 'undefined') return
  racine = document.querySelector('#app')
  racine.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action]')
    if (!el || !actions[el.dataset.action]) return
    event.preventDefault()
    actions[el.dataset.action](el)
  })
  racine.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return
    const el = event.target.closest('[role="link"][data-action]')
    if (!el || !actions[el.dataset.action]) return
    event.preventDefault()
    actions[el.dataset.action](el)
  })
  racine.addEventListener('change', (event) => {
    const el = event.target.closest('[data-change]')
    if (el) changements[el.dataset.change]?.(el)
  })
  racine.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-submit]')
    if (!form) return
    event.preventDefault()
    soumissions[form.dataset.submit]?.(form)
  })
  racine.addEventListener('input', (event) => {
    const el = event.target.closest('[data-input]')
    if (el) saisies[el.dataset.input]?.(el)
  })
  if (typeof tiny !== 'undefined') {
    tiny.win.onDrop((chemins) => {
      const chemin = chemins.find(accepte) ?? chemins[0]
      if (chemin) lancer(chemin)
    })
    tiny.api.on('installation', (progression) => {
      if (etat.preparation?.phase !== 'installation') return
      etat.preparation.progression = progression
      if (etat.route === 'preparation') rendre()
    })
    tiny.api.on('travail', (travail) => {
      if (!etat.travail) return
      etat.travail = travail
      if (etat.route === 'en-cours') rendre()
    })
  }
  rendre()
  rafraichir()
}

demarrer()
