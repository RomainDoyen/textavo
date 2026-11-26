import { page } from './layout.js'
import { nouveau } from './screens/nouveau.js'

export const etat = {
  route: 'nouveau',
  erreur: '',
  depenses: { depenseEur: 0, plafondEur: 10, cloudActive: false },
}

const ecrans = { nouveau }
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
  const ecran = ecrans[etat.route] ?? ecrans.nouveau
  racine.innerHTML = String(page({ actif: actifs[etat.route] ?? etat.route, depenses: etat.depenses, main: ecran(etat) }))
}

export const actions = {
  aller(el) {
    etat.erreur = ''
    etat.route = ecrans[el.dataset.route] ? el.dataset.route : 'nouveau'
    rendre()
  },
}

export const changements = {}
export const saisies = {}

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
  racine.addEventListener('input', (event) => {
    const el = event.target.closest('[data-input]')
    if (el) saisies[el.dataset.input]?.(el)
  })
  rendre()
}

demarrer()
