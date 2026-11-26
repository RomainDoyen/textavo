import { html, raw } from '../html.js'
import { icone } from '../icons.js'
import { BOUTON_PRIMAIRE, BOUTON_SECONDAIRE, badge } from '../layout.js'
import { estimationResumeUsd, versEur } from '../../shared/couts.js'
import { dateLongue, duree, dureeLongue, euros, horodatage, langue } from '../../shared/format.js'
import { REGLAGES_DEFAUT, cloudPermis } from '../../shared/reglages.js'
import { nettoyerTexte, seuilResume } from '../../shared/resume.js'
import { marquer } from '../../shared/search.js'

const CARTE_DROITE = 'background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 20px; padding: 20px 24px; box-shadow: 0 1px 2px rgba(16,24,40,0.04)'
const BANDEAU_CACHE = 'display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; background: #ECFDF3; border: 1px solid #ABEFC6; color: #067647; font-size: 14px; font-weight: 500'

export const libelleMoteurDetail = (vocal) => (vocal.moteur === 'cloud' ? `OpenAI, ${vocal.modele}` : `whisper.cpp, ${vocal.modele}`)

export function lignesSegments(segments, recherche) {
  return html`${segments.map((segment, i) => {
    const parties = marquer(segment.texte, recherche)
    const bordure = i === segments.length - 1 ? '' : '; border-bottom: 1px solid #F2F4F7'
    const fond = parties.some((partie) => partie.marque) ? '; background: #FFFCF5' : ''
    return html`<div style="display: flex; gap: 16px; padding: 16px 24px${bordure}${fond}"><button type="button" data-action="copier-segment" data-index="${i}" title="Copier ce passage" style="flex: none; width: 52px; height: 28px; border: 0; border-radius: 8px; background: #EEF2FF; color: #4338CA; font-size: 13px; font-weight: 600; cursor: pointer">${horodatage(segment.debut)}</button><p style="margin: 0; font-size: 15px; line-height: 1.6">${parties.map((partie) => (partie.marque ? html`<mark>${partie.texte}</mark>` : partie.texte))}</p></div>`
  })}`
}

function meta(vocal) {
  const morceaux = [vocal.contactNom, duree(vocal.duree), langue(vocal.langue)].filter(Boolean)
  return morceaux.map((texte, i) => html`${i > 0 ? html`<span aria-hidden="true">·</span>` : ''}<span>${texte}</span>`)
}

function details(vocal) {
  const ligne = (terme, valeur) => html`<dt style="color: #475467">${terme}</dt><dd style="margin: 0; text-align: right; font-weight: 500">${valeur}</dd>`
  return html`<div style="${CARTE_DROITE}">
<h2 style="margin: 0 0 14px; font-size: 15px; font-weight: 600">Détails</h2>
<dl style="margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 10px 16px; font-size: 13px">
${ligne('Langue détectée', langue(vocal.langue))}
${ligne('Durée', dureeLongue(vocal.duree))}
${ligne('Moteur', libelleMoteurDetail(vocal))}
${ligne('Traité le', dateLongue(vocal.creeLe))}
${ligne('Coût', euros(vocal.coutEur))}
</dl>
</div>`
}

function carteResume(resume, replie) {
  const pied = resume.origine === 'cloud' ? `Généré par Claude · ${euros(resume.coutEur)}` : `Généré en local · ${euros(resume.coutEur)}`
  return html`<div style="${CARTE_DROITE}; display: flex; flex-direction: column; gap: 14px">
<div style="display: flex; align-items: center; justify-content: space-between">
<div style="display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 600">${icone('etincelle', 18, 'color: #4F46E5')}Résumé</div>
<button type="button" data-action="replier-resume" data-origine="${resume.origine}" aria-expanded="${replie ? 'false' : 'true'}" aria-label="${replie ? 'Déplier le résumé' : 'Replier le résumé'}" style="width: 44px; height: 44px; border: 0; border-radius: 10px; background: transparent; color: #475467; display: flex; align-items: center; justify-content: center; cursor: pointer">${icone(replie ? 'deplier' : 'replier', 18)}</button>
</div>
${replie ? '' : html`<ul style="margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 8px; font-size: 14px; line-height: 1.5; color: #344054">
${resume.texte.split('\n').filter(Boolean).map((puce) => html`<li>${puce}</li>\n`)}</ul>`}
<div style="font-size: 12px; color: #667085">${pied}</div>
</div>`
}

function boutonResume({ origine, libelle, style, refus, enCours }) {
  const bloque = Boolean(refus) || Boolean(enCours)
  const texte = enCours === origine ? 'Résumé en cours…' : libelle
  return html`<button type="button" data-action="resumer" data-origine="${origine}"${bloque ? raw(' disabled') : ''} style="${style}${bloque ? '; opacity: 0.5; cursor: not-allowed' : ''}">${icone('etincelle', 16)}${texte}</button>`
}

function autreResume(etat) {
  const vocal = etat.vocal
  const presentes = new Set(vocal.resumes.map((resume) => resume.origine))
  if (presentes.has('local') && presentes.has('cloud')) return ''
  const reglages = etat.reglages ?? REGLAGES_DEFAUT
  const { enCours = null, erreur = '' } = etat.resume ?? {}
  const texte = nettoyerTexte(vocal.segments.map((segment) => segment.texte).join(' '))
  const seuil = seuilResume({ texte, duree: vocal.duree })
  const contact = (etat.contacts ?? []).find((c) => c.id === vocal.contactId) ?? null
  const permis = cloudPermis({ reglages, cles: etat.cles ?? {}, contact, fournisseur: 'anthropic' })
  const refusCloud = seuil.ok ? (permis.ok ? '' : permis.raison) : seuil.raison
  const phrase = presentes.has('cloud')
    ? 'Le résumé se lance à la demande, pour ce vocal seulement. En local, il ne coûte rien.'
    : `Le résumé se lance à la demande, pour ce vocal seulement. Coût estimé : ${euros(versEur(estimationResumeUsd(texte), reglages.tauxUsdEur))} avec un modèle cloud.`
  const raison = seuil.ok ? (presentes.has('cloud') ? '' : refusCloud) : seuil.raison
  return html`<div style="${CARTE_DROITE}; display: flex; flex-direction: column; gap: 12px">
<div style="font-size: 15px; font-weight: 600">Besoin d'un autre résumé ?</div>
<p style="margin: 0; font-size: 13px; line-height: 1.5; color: #475467">${phrase}</p>
${presentes.has('cloud') ? '' : boutonResume({ origine: 'cloud', libelle: 'Résumer', style: BOUTON_PRIMAIRE, refus: refusCloud, enCours })}
${presentes.has('local') ? '' : boutonResume({ origine: 'local', libelle: 'Résumer en local', style: `${BOUTON_SECONDAIRE}; justify-content: center`, refus: seuil.ok ? '' : seuil.raison, enCours })}
${raison ? html`<p style="margin: 0; font-size: 13px; color: #475467">${raison}</p>` : ''}
${erreur ? html`<div role="alert" style="padding: 10px 12px; border-radius: 10px; background: #FEF3F2; border: 1px solid #FECDCA; color: #B42318; font-size: 13px; line-height: 1.45">${erreur}</div>` : ''}
</div>`
}

function bouton(action, nom, libelle) {
  return html`<button type="button" data-action="${action}" style="${BOUTON_SECONDAIRE}">${icone(nom, 16)}${libelle}</button>`
}

export function resultat(etat) {
  const vocal = etat.vocal
  return html`<main style="flex: 999 1 560px; min-width: 0; padding: 32px 48px 40px; display: flex; flex-direction: column; gap: 24px">
<a href="#historique" data-action="aller" data-route="historique" style="display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; font-size: 13px; font-weight: 500; color: #4338CA">${icone('retour', 16)}Historique</a>
${etat.cache ? html`<div style="${BANDEAU_CACHE}">${icone('eclair', 18)}Déjà traité, affichage immédiat. Aucun retraitement, aucun coût.</div>` : ''}
<header style="display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 20px">
<div style="flex: 1 1 360px; min-width: 0">
<h1 style="margin: 0; font-size: 26px; line-height: 1.25; font-weight: 600; letter-spacing: -0.02em">${vocal.nom}</h1>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 10px; font-size: 13px; color: #475467">
${meta(vocal)}
${badge(vocal.moteur)}
</div>
</div>
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px">
${bouton('copier', 'copier', 'Copier')}
${bouton('exporter-txt', 'telecharger', 'Exporter .txt')}
${bouton('exporter-srt', 'telecharger', 'Exporter .srt')}
</div>
</header>
<section style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<div style="flex: 3 1 440px; min-width: 0; background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 20px; box-shadow: 0 1px 2px rgba(16,24,40,0.04); overflow: hidden">
<div style="padding: 16px 20px; border-bottom: 1px solid #EAECF0; position: relative">
<label for="rech" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0)">Rechercher dans la transcription</label>
${icone('loupe', 18, 'position: absolute; left: 34px; top: 27px; color: #667085')}
<input id="rech" type="search" value="${etat.recherche}" data-input="recherche" style="width: 100%; height: 44px; padding: 0 14px 0 42px; border: 1px solid #D0D5DD; border-radius: 10px; font-size: 14px; color: #101828; background: #FFFFFF">
</div>
<div data-zone="segments" style="display: flex; flex-direction: column">
${lignesSegments(vocal.segments, etat.recherche)}
</div>
</div>
<div style="flex: 2 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 20px">
${(vocal.resumes ?? []).map((resume) => carteResume(resume, (etat.replies ?? []).includes(resume.origine)))}
${details(vocal)}
${autreResume(etat)}
</div>
</section>
</main>`
}
