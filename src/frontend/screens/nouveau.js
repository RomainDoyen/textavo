import { esc, html, raw } from '../html.js'
import { icone } from '../icons.js'
import { CARTE, CHAMP, ENCADRE_CLOUD, ENCADRE_ERREUR, ENCADRE_LOCAL, H1, LIBELLE, SOUS_TITRE, ligneVocal } from '../layout.js'

const MOTEUR_ACTIF = 'flex: 1; min-height: 40px; border: 0; border-radius: 9px; background: #FFFFFF; box-shadow: 0 1px 2px rgba(16,24,40,0.12); font-size: 14px; font-weight: 600'
const MOTEUR_REPOS = 'flex: 1; min-height: 40px; border: 0; border-radius: 9px; background: transparent; font-size: 14px; font-weight: 500; color: #475467'
const MOTEUR_FIN = 'display: flex; align-items: center; justify-content: center; gap: 6px'

export const libelleContact = (contact) => (contact.precision ? `${contact.nom} · ${contact.precision}` : contact.nom)

function boutonMoteur(type, actif, permis, raison) {
  const couleur = type === 'cloud' ? '#B54708' : '#067647'
  const style = actif ? `${MOTEUR_ACTIF}; color: ${couleur}; ${MOTEUR_FIN}` : `${MOTEUR_REPOS}; ${MOTEUR_FIN}`
  const blocage = permis ? '' : raw(` disabled title="${esc(raison)}"`)
  return html`<button type="button" data-action="moteur" data-moteur="${type}" aria-pressed="${actif ? 'true' : 'false'}"${blocage} style="${style}">${icone(type === 'cloud' ? 'nuage' : 'bouclier', 15)}${type === 'cloud' ? 'Cloud' : 'Local'}</button>`
}

function alertes(etat) {
  const blocs = []
  if (etat.manque?.length) {
    blocs.push(html`<div role="status" style="${ENCADRE_CLOUD}">${icone('reglages', 16, 'margin-top: 2px')}<span>Il manque ${etat.manque.join(', ')}. Lancez « npm run outils » puis relancez l'application.</span></div>`)
  }
  if (etat.erreur) {
    const relance = etat.proposeCloud ? html`<button type="button" data-action="reessayer-cloud" style="margin-left: auto; min-height: 36px; padding: 0 14px; border-radius: 10px; border: 1px solid #FECDCA; background: #FFFFFF; color: #B42318; font-size: 13px; font-weight: 600; cursor: pointer">Réessayer en cloud</button>` : ''
    blocs.push(html`<div role="alert" style="${ENCADRE_ERREUR}"><span>${etat.erreur}</span>${relance}</div>`)
  }
  return blocs
}

function derniers(etat) {
  const maintenant = Date.now()
  const lignes = etat.recents.length
    ? etat.recents.map((vocal, i) => ligneVocal(vocal, { dernier: i === etat.recents.length - 1, maintenant }))
    : html`<div style="padding: 16px 20px; font-size: 13px; color: #475467">Aucun vocal pour l'instant. Le premier apparaîtra ici.</div>`
  return html`<section aria-labelledby="recent-title" style="display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; justify-content: space-between; align-items: baseline">
<h2 id="recent-title" style="margin: 0; font-size: 16px; font-weight: 600">Derniers vocaux</h2>
<a href="#historique" data-action="aller" data-route="historique" style="font-size: 13px; font-weight: 500; color: #4338CA">Voir tout l'historique</a>
</div>
<div style="background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 16px; overflow: hidden">
${lignes}
</div>
</section>`
}

export function nouveau(etat) {
  const cloud = etat.moteur === 'cloud'
  const promesse = cloud
    ? html`<div style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 500; color: #B54708">${icone('nuage', 16)}L'audio sera envoyé à OpenAI</div>`
    : html`<div style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 500; color: #067647">${icone('cadenas', 16)}L'audio ne quitte pas votre ordinateur</div>`
  const encadre = cloud
    ? html`<div style="${ENCADRE_CLOUD}">${icone('nuage', 16, 'margin-top: 2px')}<span>Mode cloud : l'audio est envoyé à OpenAI pour être transcrit. Le coût s'affiche avant chaque envoi.</span></div>`
    : html`<div style="${ENCADRE_LOCAL}">${icone('bouclier', 16, 'margin-top: 2px')}<span>Mode local : la transcription se fait sur cet ordinateur. Rien n'est envoyé à un tiers.</span></div>`
  return html`<main style="flex: 999 1 560px; min-width: 0; padding: 40px 48px; display: flex; flex-direction: column; gap: 32px">
<header style="display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px">
<div>
<h1 style="${H1}">Nouveau vocal</h1>
<p style="${SOUS_TITRE}">Déposez un message vocal pour le transcrire en texte, sur cet ordinateur.</p>
</div>
${promesse}
</header>
${alertes(etat)}
<section style="display: flex; flex-wrap: wrap; gap: 24px">
<div data-zone="depot" style="flex: 2 1 420px; min-height: 300px; border: 2px dashed #C7D2FE; background: #FFFFFF; border-radius: 20px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 32px; text-align: center">
<div style="width: 56px; height: 56px; border-radius: 16px; background: #EEF2FF; color: #4F46E5; display: flex; align-items: center; justify-content: center">${icone('envoi', 26)}</div>
<h2 style="margin: 0; font-size: 20px; font-weight: 600">Déposez un vocal ici</h2>
<p style="margin: 0; font-size: 14px; line-height: 1.5; color: #475467; max-width: 340px">Glissez le fichier reçu sur Messenger ou Discord, ou choisissez-le sur votre ordinateur.</p>
<button type="button" data-action="choisir" style="margin-top: 6px; min-height: 44px; padding: 0 22px; border-radius: 10px; border: 0; background: #4F46E5; color: #FFFFFF; font-size: 14px; font-weight: 600; cursor: pointer">Choisir un fichier</button>
<p style="margin: 0; font-size: 12px; color: #667085">mp3 · m4a · ogg · opus · wav</p>
</div>
<div style="flex: 1 1 300px; ${CARTE}">
<div>
<label for="contact" style="${LIBELLE}">Contact</label>
<select id="contact" data-change="contact" style="${CHAMP}">
<option value=""${etat.contactId == null ? raw(' selected') : ''}>Sans contact</option>
${etat.contacts.map((contact) => html`<option value="${contact.id}"${contact.id === etat.contactId ? raw(' selected') : ''}>${libelleContact(contact)}</option>`)}
</select>
</div>
<div>
<div id="moteur-label" style="font-size: 13px; font-weight: 600; margin-bottom: 8px">Moteur de transcription</div>
<div role="group" aria-labelledby="moteur-label" style="display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: #F2F4F7">
${boutonMoteur('local', !cloud, true, '')}
${boutonMoteur('cloud', cloud, etat.cloud.ok, etat.cloud.raison)}
</div>
</div>
${encadre}
</div>
</section>
${derniers(etat)}
</main>`
}
