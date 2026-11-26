// Appel HTTP qui renvoie du JSON. Une erreur garde le statut (0 sans réseau) et le message du fournisseur ; une annulation passe telle quelle.
export const PAS_DE_CONNEXION = 'Pas de connexion à Internet.'

export class ErreurHttp extends Error {
  constructor(statut, message) {
    super(message)
    this.name = 'ErreurHttp'
    this.statut = statut
  }
}

export async function demander(fetch, url, options = {}) {
  let reponse
  try {
    reponse = await fetch(url, options)
  } catch (erreur) {
    if (options.signal?.aborted) throw erreur
    throw new ErreurHttp(0, PAS_DE_CONNEXION)
  }
  const texte = await reponse.text()
  let corps = null
  try {
    corps = texte ? JSON.parse(texte) : null
  } catch {
    corps = null
  }
  if (!reponse.ok) throw new ErreurHttp(reponse.status, corps?.error?.message ?? `HTTP ${reponse.status}`)
  return corps
}
