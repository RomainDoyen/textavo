import { esc, html, raw } from './html.js'
import { icone } from './icons.js'
import { duree, euros, plafond, quand } from '../shared/format.js'

export const H1 = 'margin: 0; font-size: 28px; line-height: 1.2; font-weight: 600; letter-spacing: -0.02em'
export const SOUS_TITRE = 'margin: 6px 0 0; font-size: 15px; color: #475467'
export const CARTE = 'background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 20px; padding: 24px; display: flex; flex-direction: column; gap: 20px; box-shadow: 0 1px 2px rgba(16,24,40,0.04)'
export const BOUTON_PRIMAIRE = 'min-height: 44px; padding: 0 16px; border-radius: 10px; border: 0; background: #4F46E5; color: #FFFFFF; font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px'
export const BOUTON_SECONDAIRE = 'min-height: 44px; padding: 0 16px; border-radius: 10px; border: 1px solid #D0D5DD; background: #FFFFFF; color: #344054; font-size: 14px; font-weight: 600; display: flex; align-items: center; gap: 8px; cursor: pointer'
export const CHAMP = 'width: 100%; height: 44px; padding: 0 12px; border: 1px solid #D0D5DD; border-radius: 10px; background: #FFFFFF; font-size: 14px; color: #101828'
export const LIBELLE = 'display: block; font-size: 13px; font-weight: 600; margin-bottom: 8px'
export const BADGE_LOCAL = 'display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: #ECFDF3; border: 1px solid #ABEFC6; color: #067647; font-size: 12px; font-weight: 600'
export const BADGE_CLOUD = 'display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: #FFFAEB; border: 1px solid #FEDF89; color: #B54708; font-size: 12px; font-weight: 600'
export const ENCADRE_LOCAL = 'display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: #ECFDF3; border: 1px solid #ABEFC6; color: #067647; font-size: 13px; line-height: 1.45'
export const ENCADRE_CLOUD = 'display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: #FFFAEB; border: 1px solid #FEDF89; color: #B54708; font-size: 13px; line-height: 1.45'
export const ENCADRE_ERREUR = 'display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; background: #FEF3F2; border: 1px solid #FECDCA; color: #B42318; font-size: 14px; font-weight: 500'

const NAV = [
  ['nouveau', 'plus', 'Nouveau vocal'],
  ['historique', 'horloge', 'Historique'],
  ['contacts', 'contacts', 'Contacts'],
  ['reglages', 'reglages', 'Réglages'],
]
const NAV_ACTIF = 'display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; background: #EEF2FF; color: #3730A3; font-size: 14px; font-weight: 600'
const NAV_REPOS = 'display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; color: #344054; font-size: 14px; font-weight: 500'

export function badge(moteur, libelle = moteur === 'cloud' ? 'Cloud' : 'Local') {
  return moteur === 'cloud'
    ? html`<span style="${BADGE_CLOUD}">${icone('nuage', 13)}${libelle}</span>`
    : html`<span style="${BADGE_LOCAL}">${icone('bouclier', 13)}${libelle}</span>`
}

export function compteur({ depenseEur = 0, plafondEur = 10, cloudActive = false } = {}) {
  const ratio = plafondEur > 0 ? depenseEur / plafondEur : 1
  const largeur = Math.min(100, Math.round(ratio * 100))
  const couleur = ratio >= 1 ? '#D92D20' : ratio >= 0.8 ? '#DC6803' : '#4F46E5'
  const alerte = ratio >= 1 ? 'Plafond atteint : envois cloud bloqués.' : ratio >= 0.8 ? `${largeur} % du plafond atteint.` : ''
  return html`<div style="margin-top: auto; border: 1px solid #E4E7EC; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #F9FAFB">
<span style="align-self: flex-start; ${cloudActive ? BADGE_CLOUD : BADGE_LOCAL}">${icone(cloudActive ? 'nuage' : 'bouclier', 13)}${cloudActive ? 'Cloud activé' : 'Mode local'}</span>
<div style="font-size: 12px; color: #475467">Cloud ce mois-ci</div>
<div style="font-size: 15px; font-weight: 600">${euros(depenseEur)} <span style="font-weight: 400; color: #475467; font-size: 12px">sur ${plafond(plafondEur)}</span></div>
<div style="height: 6px; border-radius: 999px; background: #E4E7EC"><div style="width: ${largeur}%; height: 6px; border-radius: 999px; background: ${couleur}"></div></div>
${alerte ? html`<div style="font-size: 12px; font-weight: 500; color: ${ratio >= 1 ? '#B42318' : '#B54708'}">${alerte}</div>` : ''}
</div>`
}

function extraitHtml(extrait) {
  return raw(
    String(extrait)
      .split('\u0002')
      .map((morceau, i) => {
        if (i === 0) return esc(morceau)
        const [marque, reste = ''] = morceau.split('\u0003')
        return `<mark>${esc(marque)}</mark>${esc(reste)}`
      })
      .join(''),
  )
}

export function ligneVocal(vocal, { dernier = false, maintenant = Date.now(), extrait = null, supprimable = false } = {}) {
  const bordure = dernier ? '' : '; border-bottom: 1px solid #EAECF0'
  const sousTitre = [vocal.contactNom, quand(vocal.creeLe, maintenant)].filter(Boolean).join(' · ')
  return html`<div role="link" tabindex="0" data-action="ouvrir" data-id="${vocal.id}" style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px; padding: 16px 20px; color: inherit${bordure}">
<div style="width: 40px; height: 40px; border-radius: 12px; background: #F2F4F7; color: #475467; display: flex; align-items: center; justify-content: center">${icone('fichier', 20)}</div>
<div style="flex: 1 1 220px; min-width: 0"><div style="font-size: 14px; font-weight: 600">${vocal.nom}</div><div style="font-size: 13px; color: #475467; margin-top: 2px">${sousTitre}</div>${extrait ? html`<div style="font-size: 13px; color: #344054; margin-top: 6px; line-height: 1.5">${extraitHtml(extrait)}</div>` : ''}</div>
<div style="font-size: 13px; color: #475467">${duree(vocal.duree)}</div>
${badge(vocal.moteur)}
<span style="font-size: 13px; color: #475467; min-width: 64px; text-align: right">Transcrit</span>
${supprimable ? html`<button type="button" data-action="supprimer-vocal" data-id="${vocal.id}" aria-label="Supprimer ce vocal" style="width: 44px; height: 44px; border: 0; border-radius: 10px; background: transparent; color: #B42318; display: flex; align-items: center; justify-content: center; cursor: pointer">${icone('corbeille', 18)}</button>` : ''}
</div>`
}

export function page({ actif, depenses, main }) {
  return html`<div style="width: 100%; min-height: 820px; display: flex; flex-wrap: wrap; background: #F6F7F9; color: #101828; font-family: Inter, system-ui, sans-serif">
<aside style="flex: 0 0 248px; padding: 20px 16px; background: #FFFFFF; border-right: 1px solid #E4E7EC; display: flex; flex-direction: column; gap: 28px">
<div style="display: flex; align-items: center; gap: 10px; padding: 0 8px">
<div style="width: 34px; height: 34px; border-radius: 10px; background: #4F46E5; color: #FFFFFF; display: flex; align-items: center; justify-content: center">${icone('logo', 18)}</div>
<span style="font-size: 18px; font-weight: 600; letter-spacing: -0.01em">Textavo</span>
</div>
<nav aria-label="Navigation principale" style="display: flex; flex-direction: column; gap: 4px">
${NAV.map(([route, nom, libelle]) => html`<a href="#${route}" data-action="aller" data-route="${route}"${route === actif ? raw(' aria-current="page"') : ''} style="${route === actif ? NAV_ACTIF : NAV_REPOS}">${icone(nom, 18)}${libelle}</a>`)}
</nav>
${compteur(depenses)}
</aside>
${main}
</div>`
}
