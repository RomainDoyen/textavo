// Recherche sans accents ni casse, partagée par la page (surlignage) et le backend (requête FTS).
const plierCaractere = (c) => (c.length > 1 ? c : c.normalize('NFD').charAt(0).toLowerCase().charAt(0))

export function replier(texte) {
  return [...String(texte)].map(plierCaractere).join('')
}

export function marquer(texte, recherche) {
  const source = String(texte)
  const cible = replier(String(recherche ?? '').trim())
  if (!cible) return [{ texte: source, marque: false }]
  const plie = replier(source)
  const parties = []
  let depart = 0
  for (let trouve = plie.indexOf(cible); trouve !== -1; trouve = plie.indexOf(cible, trouve + cible.length)) {
    if (trouve > depart) parties.push({ texte: source.slice(depart, trouve), marque: false })
    parties.push({ texte: source.slice(trouve, trouve + cible.length), marque: true })
    depart = trouve + cible.length
  }
  if (depart < source.length) parties.push({ texte: source.slice(depart), marque: false })
  return parties
}

export function requeteFts(saisie) {
  const mots = String(saisie ?? '').match(/[\p{L}\p{N}]+/gu) ?? []
  return mots.length ? mots.map((mot) => `"${mot}"*`).join(' ') : null
}
