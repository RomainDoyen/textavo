// Arguments de whisper-cli et lecture de sa sortie : segments en direct sur stdout, progression sur stderr, JSON final.
const TEMPS = '(\\d+):(\\d\\d):(\\d\\d)\\.(\\d{3})'
const LIGNE = new RegExp(`^\\[${TEMPS} --> ${TEMPS}\\]\\s*(.*)$`)
const MARQUEUR = /^\[[A-Z_ ]+\]$/

const secondes = (h, m, s, ms) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000

export function argsWhisper({ exe, modele, wav, sortie, threads }) {
  return [exe, '-m', modele, '-f', wav, '-l', 'auto', '-t', String(threads), '-pp', '-oj', '-of', sortie]
}

export function lireLigneSegment(ligne) {
  const trouve = LIGNE.exec(String(ligne).trim())
  if (!trouve) return null
  const texte = trouve[9].trim()
  if (!texte || MARQUEUR.test(texte)) return null
  return { debut: secondes(trouve[1], trouve[2], trouve[3], trouve[4]), fin: secondes(trouve[5], trouve[6], trouve[7], trouve[8]), texte }
}

export function lireProgression(ligne) {
  const trouve = /progress\s*=\s*(\d+)%/.exec(String(ligne))
  return trouve ? Math.min(100, Number(trouve[1])) : null
}

export function lireResultat(json) {
  const donnees = JSON.parse(json)
  const segments = (donnees.transcription ?? [])
    .map((item) => ({ debut: Number(item.offsets?.from ?? 0) / 1000, fin: Number(item.offsets?.to ?? 0) / 1000, texte: String(item.text ?? '').trim() }))
    .filter((segment) => segment.texte !== '' && !MARQUEUR.test(segment.texte))
  const langue = typeof donnees.result?.language === 'string' && donnees.result.language !== '' ? donnees.result.language : null
  return { langue, segments }
}
