// Réglages de l'application et règles d'accès au cloud. Les clés d'API n'en font jamais partie : elles vivent dans app.secrets.
import { MODELE_DEFAUT, MODELE_PATTERN } from './fichiers.js'

export const MODELE_ANTHROPIC = 'claude-haiku-5-5'

export const REGLAGES_DEFAUT = {
  cloudActive: false,
  plafondEur: 10,
  tauxUsdEur: 0.92,
  modele: MODELE_DEFAUT,
  ollamaAdresse: 'http://127.0.0.1:11434',
  ollamaModele: '',
  anthropicModele: MODELE_ANTHROPIC,
}

const nombreEntre = (min, max, raison) => (valeur) => {
  const nombre = typeof valeur === 'string' ? (valeur.trim() === '' ? NaN : Number(valeur.replace(',', '.'))) : valeur
  return typeof nombre === 'number' && Number.isFinite(nombre) && nombre >= min && nombre <= max ? { ok: true, valeur: nombre } : { ok: false, raison }
}

const VALIDATEURS = {
  cloudActive: (valeur) => (typeof valeur === 'boolean' ? { ok: true, valeur } : { ok: false, raison: 'Le cloud est activé ou non.' }),
  plafondEur: nombreEntre(0, 1000, 'Le plafond doit être entre 0 et 1000 €.'),
  tauxUsdEur: nombreEntre(0.1, 10, 'Le taux doit être entre 0,1 et 10.'),
  modele: (valeur) => (typeof valeur === 'string' && MODELE_PATTERN.test(valeur) ? { ok: true, valeur } : { ok: false, raison: 'Modèle de transcription inconnu.' }),
  ollamaAdresse: (valeur) => {
    const adresse = String(valeur ?? '').trim().replace(/\/+$/, '')
    return /^https?:\/\/[^\s/]+$/.test(adresse) ? { ok: true, valeur: adresse } : { ok: false, raison: "L'adresse d'Ollama commence par http:// ou https://." }
  },
  ollamaModele: (valeur) => {
    const nom = String(valeur ?? '').trim()
    return /^[A-Za-z0-9._:/-]{0,80}$/.test(nom) ? { ok: true, valeur: nom } : { ok: false, raison: 'Nom de modèle Ollama invalide.' }
  },
  anthropicModele: (valeur) => {
    const nom = String(valeur ?? '').trim()
    return /^claude-[a-z0-9.-]+$/.test(nom) ? { ok: true, valeur: nom } : { ok: false, raison: 'Le modèle Anthropic commence par « claude- ».' }
  },
}

export function validerReglage(cle, valeur) {
  if (!Object.hasOwn(VALIDATEURS, cle)) return { ok: false, raison: 'Réglage inconnu.' }
  return VALIDATEURS[cle](valeur)
}

export function lireReglages(brut) {
  const reglages = { ...REGLAGES_DEFAUT }
  for (const [cle, valeur] of Object.entries(brut ?? {})) {
    const r = validerReglage(cle, valeur)
    if (r.ok) reglages[cle] = r.valeur
  }
  return reglages
}

export function cloudPermis({ reglages, cles = {}, contact = null, fournisseur = 'openai' }) {
  if (!reglages?.cloudActive) return { ok: false, raison: "Le cloud s'active dans Réglages." }
  if (contact && !contact.cloudAutorise) return { ok: false, raison: 'Ce contact est en local obligatoire.' }
  if (!cles[fournisseur]) return { ok: false, raison: `La clé ${fournisseur === 'anthropic' ? 'Anthropic' : 'OpenAI'} se règle dans Réglages.` }
  return { ok: true, raison: '' }
}
