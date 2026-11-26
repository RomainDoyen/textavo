import { html, raw } from '../html.js'
import { icone } from '../icons.js'
import { CHAMP, H1, LIBELLE, SOUS_TITRE, ligneVocal } from '../layout.js'
import { libelleContact } from './nouveau.js'

const VIDE = 'padding: 16px 20px; font-size: 13px; color: #475467'

export function lignesHistorique(h) {
  if (!h.vocaux.length) {
    const saisie = h.recherche.trim()
    return saisie ? html`<div style="${VIDE}">Aucun vocal ne correspond à « ${saisie} ».</div>` : html`<div style="${VIDE}">Aucun vocal pour l'instant.</div>`
  }
  const maintenant = Date.now()
  return html`${h.vocaux.map((vocal, i) => ligneVocal(vocal, { dernier: i === h.vocaux.length - 1, maintenant, extrait: vocal.extrait, supprimable: true }))}`
}

export function historique(etat) {
  const h = etat.historique
  return html`<main style="flex: 999 1 560px; min-width: 0; padding: 40px 48px; display: flex; flex-direction: column; gap: 32px">
<header>
<h1 style="${H1}">Historique</h1>
<p style="${SOUS_TITRE}">Tous les vocaux transcrits, du plus récent au plus ancien. Seul le texte est conservé.</p>
</header>
<section style="display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end">
<div style="flex: 2 1 360px; position: relative">
<label for="rech-historique" style="${LIBELLE}">Rechercher</label>
${icone('loupe', 18, 'position: absolute; left: 14px; top: 38px; color: #667085')}
<input id="rech-historique" type="search" value="${h.recherche}" data-input="recherche-historique" placeholder="Un mot d'une transcription ou d'un résumé" style="${CHAMP}; padding: 0 14px 0 42px">
</div>
<div style="flex: 1 1 240px">
<label for="filtre-contact" style="${LIBELLE}">Contact</label>
<select id="filtre-contact" data-change="filtre-contact" style="${CHAMP}">
<option value=""${h.contactId == null ? raw(' selected') : ''}>Tous les contacts</option>
${etat.contacts.map((contact) => html`<option value="${contact.id}"${contact.id === h.contactId ? raw(' selected') : ''}>${libelleContact(contact)}</option>`)}
</select>
</div>
</section>
<section aria-label="Vocaux" data-zone="historique" style="background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 16px; overflow: hidden">
${lignesHistorique(h)}
</section>
</main>`
}
