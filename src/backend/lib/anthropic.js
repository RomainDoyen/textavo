// Résumé par Anthropic Claude. La clé vient d'app.secrets et n'est jamais journalisée.
import { SORTIE_MAX_RESUME } from '../../shared/couts.js'
import { consigne } from '../../shared/resume.js'
import { ErreurHttp, PAS_DE_CONNEXION, demander } from './http.js'

const URL_MESSAGES = 'https://api.anthropic.com/v1/messages'

export async function resumerAnthropic({ fetch, cle, modele, texte, signal }) {
  const r = await demander(fetch, URL_MESSAGES, {
    method: 'POST',
    headers: { 'x-api-key': cle, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: modele, max_tokens: SORTIE_MAX_RESUME, messages: [{ role: 'user', content: consigne(texte) }] }),
    signal,
  })
  const blocs = (r?.content ?? []).filter((bloc) => bloc.type === 'text')
  return { texte: blocs.map((bloc) => bloc.text).join(''), entree: r?.usage?.input_tokens ?? 0, sortie: r?.usage?.output_tokens ?? 0 }
}

export function messageAnthropic(erreur) {
  if (!(erreur instanceof ErreurHttp)) return String(erreur?.message ?? erreur)
  if (erreur.statut === 0) return PAS_DE_CONNEXION
  if (erreur.statut === 401) return 'Clé Anthropic refusée. Vérifiez-la dans Réglages.'
  if (erreur.statut === 429) return 'Anthropic limite les envois ou le crédit du compte est épuisé. Réessayez plus tard.'
  if (erreur.statut >= 500) return 'Anthropic est indisponible pour le moment. Réessayez plus tard.'
  return `Anthropic a refusé la demande (HTTP ${erreur.statut}) : ${erreur.message}`
}
