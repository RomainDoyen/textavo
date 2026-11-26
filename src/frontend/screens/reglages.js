import { html, raw } from '../html.js'
import { icone } from '../icons.js'
import { BOUTON_SECONDAIRE, BOUTON_PRIMAIRE, CARTE, CHAMP, ENCADRE_CLOUD, ENCADRE_ERREUR, H1, LIBELLE, SOUS_TITRE } from '../layout.js'
import { MODELES } from '../../shared/catalogue.js'
import { euros, plafond } from '../../shared/format.js'

function libelleModeleCatalogue(fichier) {
  const m = MODELES.find((modele) => modele.fichier === fichier)
  return m ? `${m.libelle} · ${m.detail}` : fichier
}

const TITRE = 'margin: 0; font-size: 16px; font-weight: 600'
const AIDE = 'margin: 6px 0 0; font-size: 13px; color: #475467'
const ETAT_CLE = 'display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 500'
const FOURNISSEURS = [
  ['openai', 'Clé OpenAI', 'Sert à la transcription cloud.'],
  ['anthropic', 'Clé Anthropic', 'Sert aux résumés avec Claude.'],
]

function cle([nom, libelle, aide], presente) {
  return html`<div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end">
<div style="flex: 1 1 280px">
<label for="cle-${nom}" style="${LIBELLE}">${libelle}</label>
<input id="cle-${nom}" type="password" autocomplete="off" value="" placeholder="${presente ? 'Remplacer la clé' : 'Coller la clé'}" style="${CHAMP}">
<div style="margin-top: 8px; display: flex; gap: 12px; flex-wrap: wrap; font-size: 13px; color: #475467">
${presente ? html`<span style="${ETAT_CLE}; color: #067647">${icone('coche', 14)}Clé enregistrée</span>` : html`<span style="${ETAT_CLE}; color: #475467">${icone('cadenas', 14)}Aucune clé</span>`}
<span>${aide}</span>
</div>
</div>
<div style="display: flex; gap: 8px; margin-bottom: 30px">
<button type="button" data-action="enregistrer-cle" data-nom="${nom}" style="${BOUTON_PRIMAIRE}">Enregistrer</button>
<button type="button" data-action="effacer-cle" data-nom="${nom}"${presente ? '' : raw(' disabled')} style="${BOUTON_SECONDAIRE}${presente ? '' : '; opacity: 0.5; cursor: not-allowed'}">Effacer</button>
</div>
</div>`
}

function carte(titre, aide, contenu) {
  return html`<section style="${CARTE}">
<div><h2 style="${TITRE}">${titre}</h2>${aide ? html`<p style="${AIDE}">${aide}</p>` : ''}</div>
${contenu}
</section>`
}

export function reglages(etat) {
  const r = etat.reglages
  const modeles = etat.modeles ?? []
  const { depenseEur = 0, plafondEur = r.plafondEur } = etat.depenses ?? {}
  return html`<main style="flex: 999 1 560px; min-width: 0; padding: 40px 48px; display: flex; flex-direction: column; gap: 24px">
<header>
<h1 style="${H1}">Réglages</h1>
<p style="${SOUS_TITRE}">Chaque changement est enregistré aussitôt. Les clés restent dans le trousseau du système.</p>
</header>
${etat.erreurReglages ? html`<div role="alert" style="${ENCADRE_ERREUR}">${etat.erreurReglages}</div>` : ''}
${carte('Cloud', r.cloudActive ? 'Activé : chaque envoi se confirme et reste sous le plafond du mois.' : 'Désactivé : Textavo ne contacte aucun service en ligne.', html`<label for="reglage-cloud" style="display: flex; align-items: center; gap: 12px; font-size: 14px; font-weight: 600; cursor: pointer">
<input style="width: 20px; height: 20px; accent-color: #4F46E5" id="reglage-cloud" type="checkbox" role="switch" data-change="regler" data-nom="cloudActive"${r.cloudActive ? raw(' checked') : ''}>Activer le cloud
</label>
<div style="${ENCADRE_CLOUD}">${icone('nuage', 18)}<span>L'audio part chez OpenAI pour la transcription et le texte chez Anthropic pour les résumés.</span></div>`)}
${carte('Clés d’API', 'La clé n’est jamais réaffichée : collez-en une nouvelle pour la remplacer.', html`${FOURNISSEURS.map((f) => cle(f, Boolean(etat.cles?.[f[0]])))}`)}
${carte('Dépenses', `${euros(depenseEur)} dépensés ce mois-ci sur ${plafond(plafondEur)}. Au-delà du plafond, plus rien ne part.`, html`<div style="display: flex; flex-wrap: wrap; gap: 16px">
<div style="flex: 1 1 200px">
<label for="reglage-plafond" style="${LIBELLE}">Plafond mensuel (€)</label>
<input id="reglage-plafond" type="number" min="0" max="1000" step="1" value="${r.plafondEur}" data-change="regler" data-nom="plafondEur" style="${CHAMP}">
</div>
<div style="flex: 1 1 200px">
<label for="reglage-taux" style="${LIBELLE}">Taux dollar vers euro</label>
<input id="reglage-taux" type="number" min="0.1" max="10" step="0.01" value="${r.tauxUsdEur}" data-change="regler" data-nom="tauxUsdEur" style="${CHAMP}">
</div>
</div>`)}
${carte('Transcription locale', 'Un modèle plus gros est plus précis, mais plus lent.', html`<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px">
<div><div style="font-size: 13px; font-weight: 600; color: #344054">Modèle de transcription</div>
${modeles.includes(r.modele)
    ? html`<div style="margin-top: 4px; font-size: 14px">${libelleModeleCatalogue(r.modele)}</div>`
    : html`<div style="margin-top: 4px; font-size: 14px; color: #B42318">Aucun modèle installé.</div>`}</div>
<button type="button" data-action="changer-modele" style="${BOUTON_SECONDAIRE}">Changer</button>
</div>`)}
${carte('Résumés', 'Ollama résume sur cet ordinateur. Claude résume dans le cloud.', html`<div style="display: flex; flex-wrap: wrap; gap: 16px">
<div style="flex: 1 1 240px">
<label for="reglage-ollama-adresse" style="${LIBELLE}">Adresse d’Ollama</label>
<input id="reglage-ollama-adresse" type="url" value="${r.ollamaAdresse}" data-change="regler" data-nom="ollamaAdresse" style="${CHAMP}">
</div>
<div style="flex: 1 1 200px">
<label for="reglage-ollama-modele" style="${LIBELLE}">Modèle Ollama</label>
<input id="reglage-ollama-modele" type="text" value="${r.ollamaModele}" placeholder="Premier modèle installé" data-change="regler" data-nom="ollamaModele" style="${CHAMP}">
</div>
<div style="flex: 1 1 200px">
<label for="reglage-anthropic-modele" style="${LIBELLE}">Modèle Anthropic</label>
<input id="reglage-anthropic-modele" type="text" value="${r.anthropicModele}" data-change="regler" data-nom="anthropicModele" style="${CHAMP}">
</div>
</div>`)}
</main>`
}
