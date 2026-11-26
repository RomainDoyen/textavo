import { html } from '../html.js'
import { icone } from '../icons.js'
import { CARTE, H1, SOUS_TITRE, badge } from '../layout.js'
import { duree, horodatage, pourcent, restant, taille } from '../../shared/format.js'

const ORDRE = ['empreinte', 'conversion', 'transcription', 'enregistrement']
const LIGNE = 'display: flex; align-items: center; gap: 12px; font-size: 14px'

export function etapes(travail) {
  const index = ORDRE.indexOf(travail.etape)
  const segments = travail.segmentsFaits > 0 ? ` · segment ${travail.segmentsFaits}${travail.segmentsTotal ? ` sur ${travail.segmentsTotal}` : ''}` : ''
  const libelles = {
    empreinte: index > 0 ? 'Empreinte du fichier vérifiée : nouveau vocal' : "Vérification de l'empreinte du fichier",
    conversion: "Conversion de l'audio",
    transcription: `Transcription${index === 2 ? segments : ''}`,
    enregistrement: "Enregistrement dans l'historique",
  }
  return ORDRE.map((nom, i) => ({ nom, libelle: libelles[nom], etat: i < index ? 'fait' : i === index ? 'courant' : 'a-faire' }))
}

export function texteRestant(travail) {
  if (travail.etape === 'empreinte') return "Vérification de l'empreinte…"
  if (travail.etape === 'conversion') return "Conversion de l'audio…"
  if (travail.etape === 'enregistrement') return 'Enregistrement…'
  return restant(travail.restantS)
}

function etape({ libelle, etat }) {
  if (etat === 'fait') return html`<li style="${LIGNE}; color: #475467"><span style="width: 24px; height: 24px; border-radius: 999px; background: #ECFDF3; color: #067647; display: flex; align-items: center; justify-content: center">${icone('coche', 14)}</span>${libelle}</li>`
  if (etat === 'courant') return html`<li style="${LIGNE}; font-weight: 600; color: #101828"><span style="width: 24px; height: 24px; border-radius: 999px; background: #4F46E5; display: flex; align-items: center; justify-content: center"><span style="width: 8px; height: 8px; border-radius: 999px; background: #FFFFFF"></span></span>${libelle}</li>`
  return html`<li style="${LIGNE}; color: #667085"><span style="width: 24px; height: 24px; border-radius: 999px; border: 2px solid #D0D5DD"></span>${libelle}</li>`
}

function apercu(lignes) {
  if (!lignes.length) return html`<p style="margin: 0; color: #475467">Le texte apparaîtra ici au fil de la transcription.</p>`
  return lignes.map((segment, i) => {
    const derniere = i === lignes.length - 1
    const curseur = derniere ? html`<span style="display: inline-block; width: 2px; height: 16px; margin-left: 2px; background: #4F46E5; vertical-align: text-bottom"></span>` : ''
    return html`<p style="margin: 0; color: ${derniere ? '#101828' : '#475467'}"><span style="color: #4338CA; font-weight: 600; font-variant-numeric: tabular-nums">${horodatage(segment.debut)}</span>  ${segment.texte}${curseur}</p>`
  })
}

export function enCours(etat) {
  const travail = etat.travail ?? { nom: '', etape: 'empreinte', pourcent: 0, apercu: [], moteur: 'local' }
  const valeur = Math.round(travail.pourcent ?? 0)
  const fichier = [travail.duree != null ? duree(travail.duree) : null, travail.taille != null ? taille(travail.taille) : null, travail.contactNom].filter(Boolean).join(' · ')
  const moteur = `${travail.moteur === 'cloud' ? 'Cloud' : 'Local'}${travail.modele ? ` · ${travail.modele}` : ''}`
  return html`<main style="flex: 999 1 560px; min-width: 0; padding: 40px 48px; display: flex; flex-direction: column; gap: 28px">
<header>
<h1 style="${H1}">Transcription en cours</h1>
<p style="${SOUS_TITRE}">Vous pouvez laisser cette fenêtre ouverte et revenir plus tard : le travail continue en arrière-plan.</p>
</header>
<section style="display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start">
<div style="flex: 3 1 440px; min-width: 0; background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 20px; padding: 28px; display: flex; flex-direction: column; gap: 24px; box-shadow: 0 1px 2px rgba(16,24,40,0.04)">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px">
<div style="width: 48px; height: 48px; border-radius: 14px; background: #EEF2FF; color: #4F46E5; display: flex; align-items: center; justify-content: center">${icone('fichier', 22)}</div>
<div style="flex: 1 1 240px; min-width: 0">
<div style="font-size: 16px; font-weight: 600">${travail.nom}</div>
<div style="font-size: 13px; color: #475467; margin-top: 3px">${fichier}</div>
</div>
${badge(travail.moteur, moteur)}
</div>
<div>
<div style="display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 10px">
<div style="font-size: 36px; font-weight: 600; letter-spacing: -0.02em">${pourcent(valeur)}</div>
<div style="font-size: 14px; color: #475467">${texteRestant(travail)}</div>
</div>
<div role="progressbar" aria-label="Progression de la transcription" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${valeur}" style="height: 10px; border-radius: 999px; background: #EEF2FF"><div style="width: ${valeur}%; height: 10px; border-radius: 999px; background: #4F46E5"></div></div>
</div>
<ol style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 14px">
${etapes(travail).map(etape)}
</ol>
<div style="display: flex; justify-content: flex-end">
<button type="button" data-action="annuler" style="min-height: 44px; padding: 0 20px; border-radius: 10px; border: 1px solid #D0D5DD; background: #FFFFFF; color: #344054; font-size: 14px; font-weight: 600; cursor: pointer">Annuler</button>
</div>
</div>
<div style="flex: 2 1 320px; min-width: 0; ${CARTE.replace('gap: 20px', 'gap: 16px')}">
<div style="font-size: 14px; font-weight: 600">Aperçu en direct</div>
<div style="display: flex; flex-direction: column; gap: 14px; font-size: 14px; line-height: 1.55">
${apercu(travail.apercu ?? [])}
</div>
<p style="margin: 0; padding-top: 14px; border-top: 1px solid #EAECF0; font-size: 12px; line-height: 1.5; color: #667085">Seul le texte est conservé. Le fichier audio n'est jamais enregistré.</p>
</div>
</section>
</main>`
}
