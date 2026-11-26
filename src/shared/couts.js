// Tarifs relevés le 26 novembre 2026 : OpenAI gpt-transcribe et Anthropic claude-haiku-5-5. Les euros servent à l'affichage et au plafond.
export const PRIX_OPENAI_USD_MINUTE = 0.0045
const ANTHROPIC = { seuil: 100_000, court: { entree: 0.1, sortie: 0.5 }, long: { entree: 0.5, sortie: 2.5 } }
export const SORTIE_MAX_RESUME = 600
const JETONS_CONSIGNE = 200

export function coutTranscriptionUsd(secondes) {
  return (Math.max(0, Number(secondes) || 0) / 60) * PRIX_OPENAI_USD_MINUTE
}

export function jetonsEstimes(texte) {
  return Math.ceil(String(texte ?? '').length / 3.5)
}

export function coutResumeUsd({ entree, sortie }) {
  const prix = entree > ANTHROPIC.seuil ? ANTHROPIC.long : ANTHROPIC.court
  return (entree * prix.entree + sortie * prix.sortie) / 1_000_000
}

export function estimationResumeUsd(texte) {
  return coutResumeUsd({ entree: jetonsEstimes(texte) + JETONS_CONSIGNE, sortie: SORTIE_MAX_RESUME })
}

export function versEur(usd, taux) {
  return usd * taux
}

export function debutMois(ms) {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
}

export function etatPlafond({ depenseEur = 0, plafondEur = 0, estimeEur = 0 }) {
  const resteEur = Math.max(0, plafondEur - depenseEur)
  const ratio = plafondEur > 0 ? depenseEur / plafondEur : 1
  return { resteEur, ratio, alerte: ratio >= 0.8, atteint: ratio >= 1, refuse: estimeEur > resteEur || (estimeEur > 0 && ratio >= 1) }
}
