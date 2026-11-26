// Transcription d'un morceau de wav par OpenAI gpt-transcribe. La clé vient d'app.secrets et n'est jamais journalisée.
import { ErreurHttp, PAS_DE_CONNEXION, demander } from './http.js'

export const MODELE_OPENAI = 'gpt-transcribe'
const URL_TRANSCRIPTION = 'https://api.openai.com/v1/audio/transcriptions'

export async function transcrireMorceau({ fetch, cle, octets, nom, signal }) {
  const formulaire = new FormData()
  formulaire.append('model', MODELE_OPENAI)
  formulaire.append('response_format', 'json')
  formulaire.append('file', new Blob([octets], { type: 'audio/wav' }), nom)
  const r = await demander(fetch, URL_TRANSCRIPTION, { method: 'POST', headers: { Authorization: `Bearer ${cle}` }, body: formulaire, signal })
  return { texte: String(r?.text ?? '').trim(), langue: r?.languages?.[0]?.code ?? null }
}

export function messageOpenAI(erreur) {
  if (!(erreur instanceof ErreurHttp)) return String(erreur?.message ?? erreur)
  if (erreur.statut === 0) return PAS_DE_CONNEXION
  if (erreur.statut === 401) return 'Clé OpenAI refusée. Vérifiez-la dans Réglages.'
  if (erreur.statut === 429) return 'OpenAI limite les envois ou le crédit du compte est épuisé. Réessayez plus tard.'
  if (erreur.statut >= 500) return 'OpenAI est indisponible pour le moment. Réessayez plus tard.'
  return `OpenAI a refusé le morceau (HTTP ${erreur.statut}) : ${erreur.message}`
}
