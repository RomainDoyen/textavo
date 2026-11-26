// Gabarits HTML : toute valeur est échappée, sauf ce qui est déjà marqué comme HTML.
const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export class Raw {
  constructor(valeur) {
    this.valeur = String(valeur)
  }

  toString() {
    return this.valeur
  }
}

export const raw = (valeur) => new Raw(valeur)

export function esc(valeur) {
  return String(valeur ?? '').replace(/[&<>"']/g, (c) => ENTITES[c])
}

function enHtml(valeur) {
  if (valeur instanceof Raw) return valeur.valeur
  if (Array.isArray(valeur)) return valeur.map(enHtml).join('')
  if (valeur === null || valeur === undefined || valeur === false) return ''
  return esc(valeur)
}

export function html(morceaux, ...valeurs) {
  let sortie = morceaux[0]
  for (let i = 0; i < valeurs.length; i++) sortie += enHtml(valeurs[i]) + morceaux[i + 1]
  return new Raw(sortie)
}
