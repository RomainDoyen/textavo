import { html, raw } from '../html.js'
import { icone } from '../icons.js'
import { BOUTON_PRIMAIRE, CHAMP, ENCADRE_ERREUR, H1, LIBELLE, SOUS_TITRE } from '../layout.js'
import { CONSERVATIONS, libelleConservation } from '../../shared/contacts.js'

const VIDE = 'padding: 16px 20px; font-size: 13px; color: #475467'
const PETIT = 'font-size: 12px; font-weight: 600; color: #475467; margin-bottom: 6px; display: block'

const nombreVocaux = (n) => (n === 1 ? '1 vocal' : `${n} vocaux`)

function ligneContact(contact, dernier) {
  const bordure = dernier ? '' : '; border-bottom: 1px solid #EAECF0'
  const id = contact.id
  return html`<div style="display: flex; flex-direction: column; gap: 12px; padding: 16px 20px${bordure}">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="width: 40px; height: 40px; border-radius: 12px; background: #F2F4F7; color: #475467; display: flex; align-items: center; justify-content: center">${icone('contacts', 20)}</div>
<input id="nom-${id}" type="text" maxlength="80" aria-label="Nom" value="${contact.nom}" data-change="contact-nom" data-id="${id}" style="${CHAMP}; flex: 2 1 200px; width: auto; min-width: 0; font-weight: 600">
<input id="precision-${id}" type="text" maxlength="120" aria-label="Précision" value="${contact.precision}" data-change="contact-precision" data-id="${id}" placeholder="Entreprise, rôle…" style="${CHAMP}; flex: 2 1 200px; width: auto; min-width: 0">
<button type="button" data-action="supprimer-contact" data-id="${id}" aria-label="Supprimer ${contact.nom}" style="width: 44px; height: 44px; border: 0; border-radius: 10px; background: transparent; color: #B42318; display: flex; align-items: center; justify-content: center; cursor: pointer">${icone('corbeille', 18)}</button>
</div>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 24px; padding-left: 56px">
<label for="conservation-${id}" style="${PETIT}; margin: 0; display: flex; align-items: center; gap: 10px">Conservation
<select id="conservation-${id}" data-change="contact-conservation" data-id="${id}" style="${CHAMP}; width: 140px; font-weight: 400">
${CONSERVATIONS.map((mois) => html`<option value="${mois}"${mois === contact.conservationMois ? raw(' selected') : ''}>${libelleConservation(mois)}</option>`)}
</select>
</label>
<label style="display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; color: #344054; cursor: pointer">
<input style="width: 18px; height: 18px; accent-color: #4F46E5" type="checkbox" data-change="contact-cloud" data-id="${id}"${contact.cloudAutorise ? raw(' checked') : ''}>Cloud autorisé
</label>
<span style="margin-left: auto; font-size: 13px; color: #475467">${nombreVocaux(contact.nbVocaux ?? 0)}</span>
</div>
</div>`
}

export function contacts(etat) {
  const liste = etat.contacts
  return html`<main style="flex: 999 1 560px; min-width: 0; padding: 40px 48px; display: flex; flex-direction: column; gap: 32px">
<header>
<h1 style="${H1}">Contacts</h1>
<p style="${SOUS_TITRE}">Chaque contact garde ses vocaux le temps choisi, puis Textavo les oublie. Un contact sans cloud reste toujours en local.</p>
</header>
<form data-submit="ajouter-contact" style="display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end">
<div style="flex: 2 1 240px">
<label for="contact-nom" style="${LIBELLE}">Nom</label>
<input id="contact-nom" name="nom" type="text" maxlength="80" required placeholder="Marie Lebon" style="${CHAMP}">
</div>
<div style="flex: 2 1 240px">
<label for="contact-precision" style="${LIBELLE}">Précision</label>
<input id="contact-precision" name="precision" type="text" maxlength="120" placeholder="Atelier Lebon" style="${CHAMP}">
</div>
<button type="submit" style="${BOUTON_PRIMAIRE}">${icone('plus', 18)}Ajouter</button>
</form>
${etat.erreurContact ? html`<div role="alert" style="${ENCADRE_ERREUR}">${etat.erreurContact}</div>` : ''}
<section aria-label="Contacts" style="background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 16px; overflow: hidden">
${liste.length ? liste.map((contact, i) => ligneContact(contact, i === liste.length - 1)) : html`<div style="${VIDE}">Aucun contact pour l'instant. Ajoutez-en un pour classer ses vocaux.</div>`}
</section>
</main>`
}
