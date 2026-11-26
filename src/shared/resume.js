// Préparation du texte à résumer et lecture des puces renvoyées, communes à Ollama et à Claude.
const HESITATIONS = /(^|[\s(«"'’])(?:euh+|heu+|hum+|hm+)(?:\s*(?:,|…|\.\.\.))?(?=\s|[.!?;:]|$)/giu
const MARQUEUR = /^(?:[-*•–]|\d+[.)])\s+/
const MOTS_MIN = 150
const DUREE_MIN = 60
const PUCES_MAX = 5

export function nettoyerTexte(texte) {
  return String(texte ?? '')
    .replace(HESITATIONS, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function seuilResume({ texte, duree }) {
  const mots = String(texte ?? '').split(/\s+/).filter(Boolean).length
  if (mots < MOTS_MIN || !(duree >= DUREE_MIN)) return { ok: false, raison: "Le résumé demande au moins 150 mots et une minute d'audio." }
  return { ok: true, raison: '' }
}

export function consigne(texte) {
  return `Tu résumes le message vocal d'un client, laissé à un artisan ou à une petite entreprise.
Écris de 3 à 5 puces en français, une par ligne, chacune commençant par « - ».
Garde les demandes, les dates, les montants et ce qui est attendu de la personne qui écoute.
N'invente rien : une information absente du message n'apparaît pas dans le résumé.
Réponds seulement avec les puces.

Transcription :
"""
${texte}
"""`
}

export function lirePuces(reponse) {
  const lignes = String(reponse ?? '')
    .split(/\r?\n/)
    .map((ligne) => ligne.replace(/\*\*/g, '').trim())
    .filter(Boolean)
  const puces = lignes.filter((ligne) => MARQUEUR.test(ligne)).map((ligne) => ligne.replace(MARQUEUR, '').trim())
  const retenues = puces.length ? puces : lignes.filter((ligne) => !ligne.endsWith(':'))
  return retenues.filter(Boolean).slice(0, PUCES_MAX)
}
