import { html } from '../html.js'
import { H1, SOUS_TITRE } from '../layout.js'

export function nouveau() {
  return html`<main style="flex: 999 1 560px; min-width: 0; padding: 40px 48px; display: flex; flex-direction: column; gap: 32px">
<header><h1 style="${H1}">Nouveau vocal</h1><p style="${SOUS_TITRE}">Déposez un message vocal pour le transcrire en texte, sur cet ordinateur.</p></header>
</main>`
}
