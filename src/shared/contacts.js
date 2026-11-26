// Règles des contacts, partagées entre la page et le backend.
export const CONSERVATIONS = [1, 3, 6, 12, 24]

const NOM_MAX = 80
const PRECISION_MAX = 120

const VALIDATEURS = {
  nom(valeur) {
    const nom = typeof valeur === 'string' ? valeur.trim() : ''
    if (!nom) return { ok: false, raison: 'Le nom du contact est obligatoire.' }
    if (nom.length > NOM_MAX) return { ok: false, raison: `Le nom tient en ${NOM_MAX} caractères.` }
    return { ok: true, valeur: nom }
  },
  precision(valeur) {
    const precision = typeof valeur === 'string' ? valeur.trim() : ''
    if (precision.length > PRECISION_MAX) return { ok: false, raison: `La précision tient en ${PRECISION_MAX} caractères.` }
    return { ok: true, valeur: precision }
  },
  cloudAutorise(valeur) {
    return typeof valeur === 'boolean' ? { ok: true, valeur } : { ok: false, raison: 'Le choix du cloud doit être oui ou non.' }
  },
  conservationMois(valeur) {
    const mois = Number(valeur)
    return CONSERVATIONS.includes(mois) ? { ok: true, valeur: mois } : { ok: false, raison: 'La conservation se choisit parmi 1, 3, 6, 12 et 24 mois.' }
  },
}

export function validerContact(champs) {
  const entrees = Object.entries(champs ?? {})
  if (!entrees.length) return { ok: false, raison: 'Aucun champ à enregistrer.' }
  const valides = {}
  for (const [nom, valeur] of entrees) {
    if (!Object.hasOwn(VALIDATEURS, nom)) return { ok: false, raison: 'Champ inconnu.' }
    const r = VALIDATEURS[nom](valeur)
    if (!r.ok) return r
    valides[nom] = r.valeur
  }
  return { ok: true, champs: valides }
}

export function debutConservation(maintenantMs, mois) {
  const d = new Date(maintenantMs)
  const premier = new Date(d.getFullYear(), d.getMonth() - mois, 1)
  const dernierJour = new Date(premier.getFullYear(), premier.getMonth() + 1, 0).getDate()
  return new Date(premier.getFullYear(), premier.getMonth(), Math.min(d.getDate(), dernierJour)).getTime()
}

export function libelleConservation(mois) {
  if (mois === 12) return '1 an'
  return mois % 12 === 0 ? `${mois / 12} ans` : `${mois} mois`
}

export function questionSuppression({ nom, nbVocaux = 0 }) {
  if (nbVocaux === 0) return `Supprimer « ${nom} » ?`
  return nbVocaux === 1 ? `Supprimer « ${nom} » et son vocal ?` : `Supprimer « ${nom} » et ses ${nbVocaux} vocaux ?`
}
