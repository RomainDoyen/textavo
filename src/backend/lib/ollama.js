// Résumé local par Ollama. Une panne d'Ollama ne bascule jamais vers le cloud.
import { consigne } from '../../shared/resume.js'
import { ErreurHttp, demander } from './http.js'

export async function resumerOllama({ fetch, adresse, modele, texte, signal }) {
  const absent = `Ollama ne répond pas à ${adresse}. Lancez Ollama, puis réessayez.`
  const appeler = async (chemin, options) => {
    try {
      return await demander(fetch, `${adresse}${chemin}`, { ...options, signal })
    } catch (erreur) {
      if (!(erreur instanceof ErreurHttp)) throw erreur
      if (erreur.statut === 0) throw new Error(absent)
      if (erreur.statut === 404 && chemin === '/api/generate') throw new Error(`Le modèle ${modele} n'est pas installé dans Ollama.`)
      throw new Error(`Ollama a refusé la demande (HTTP ${erreur.statut}).`)
    }
  }
  if (!modele) {
    const { models = [] } = (await appeler('/api/tags', { method: 'GET' })) ?? {}
    modele = models[0]?.name
    if (!modele) throw new Error("Aucun modèle n'est installé dans Ollama. Installez-en un, par exemple avec « ollama pull mistral ».")
  }
  const r = await appeler('/api/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: modele, prompt: consigne(texte), stream: false }),
  })
  return { texte: String(r?.response ?? ''), modele }
}
