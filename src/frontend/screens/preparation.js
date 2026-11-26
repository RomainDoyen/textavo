import { html, raw } from '../html.js'
import { icone } from '../icons.js'
import { BADGE_LOCAL, BOUTON_PRIMAIRE, BOUTON_SECONDAIRE, ENCADRE_ERREUR, ENCADRE_LOCAL, H1, SOUS_TITRE } from '../layout.js'
import { pourcent, taille } from '../../shared/format.js'

const ORDRE = ['espace', 'ffmpeg', 'whisper', 'modele', 'verification', 'essai']
const LIGNE = 'display: flex; align-items: center; gap: 12px; font-size: 14px'
const DETAILS = {
  'ggml-tiny.bin': 'le plus rapide, moins fidèle sur les noms propres',
  'ggml-base.bin': 'le bon compromis pour la plupart des vocaux',
  'ggml-small.bin': 'plus lent, plus fidèle',
}
const RADIO = 'display: flex; align-items: flex-start; gap: 14px; width: 100%; padding: 16px; border-radius: 14px; background: #FFFFFF; text-align: left; cursor: pointer; font: inherit; color: inherit'

const modeleChoisi = (p) => p.modeles.find((m) => m.fichier === p.modele) ?? p.modeles[0]

export function totalATelecharger(p) {
  const modele = modeleChoisi(p)
  const outils = p.outilsPresents ? 0 : p.tailleOutils ?? 0
  return outils + ((p.installes ?? []).includes(modele.fichier) ? 0 : modele.taille)
}

function indexCourant(progression) {
  if (!progression) return 0
  if (progression.etape === 'telechargement') {
    if (/^ffmpeg/.test(progression.fichier)) return 1
    if (/^whisper|\.dll$/i.test(progression.fichier)) return 2
    return 3
  }
  return { verification: 4, essai: 5, pret: ORDRE.length }[progression.etape] ?? 0
}

export function etapesPreparation(p) {
  const index = indexCourant(p.progression)
  const libelles = {
    espace: "Vérification de l'espace disque",
    ffmpeg: 'Téléchargement de ffmpeg',
    whisper: 'Téléchargement de whisper-cli',
    modele: `Téléchargement du modèle « ${modeleChoisi(p).libelle} »`,
    verification: 'Vérification des fichiers',
    essai: 'Essai de transcription',
  }
  return ORDRE.map((nom, i) => ({ nom, libelle: libelles[nom], etat: i < index ? 'fait' : i === index ? 'courant' : 'a-faire' }))
}

function etape({ libelle, etat }) {
  if (etat === 'fait') return html`<li style="${LIGNE}; color: #475467"><span style="width: 24px; height: 24px; border-radius: 999px; background: #ECFDF3; color: #067647; display: flex; align-items: center; justify-content: center">${icone('coche', 14)}</span>${libelle}</li>`
  if (etat === 'courant') return html`<li style="${LIGNE}; font-weight: 600; color: #101828"><span class="tourne" style="flex: none; width: 24px; height: 24px; border-radius: 999px; border: 2px solid #C7D2FE; border-top-color: #4F46E5"></span>${libelle}</li>`
  return html`<li style="${LIGNE}; color: #667085"><span style="flex: none; width: 24px; height: 24px; border-radius: 999px; border: 2px solid #D0D5DD"></span>${libelle}</li>`
}

function carteModele(m, p) {
  const coche = m.fichier === p.modele
  const bordure = coche ? 'border: 2px solid #4F46E5; padding: 15px; background: #F5F7FF' : 'border: 1px solid #E4E7EC'
  const installe = (p.installes ?? []).includes(m.fichier)
  return html`<button type="button" role="radio" data-action="choisir-modele" data-modele="${m.fichier}" aria-checked="${coche ? 'true' : 'false'}" style="${RADIO}; ${bordure}">
<span style="flex: none; margin-top: 2px; width: 20px; height: 20px; border-radius: 999px; border: 2px solid ${coche ? '#4F46E5' : '#D0D5DD'}; display: flex; align-items: center; justify-content: center">${coche ? html`<span style="width: 10px; height: 10px; border-radius: 999px; background: #4F46E5"></span>` : ''}</span>
<span style="flex: 1; min-width: 0">
<span style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 15px; font-weight: 600">${m.libelle} · ${m.detail} · ${taille(m.taille)}${m.fichier === 'ggml-base.bin' ? html`<span style="padding: 2px 8px; border-radius: 999px; background: #EEF2FF; color: #3730A3; font-size: 12px; font-weight: 600">Recommandé</span>` : ''}${installe ? html`<span style="${BADGE_LOCAL}">${icone('coche', 12)}Installé</span>` : ''}</span>
<span style="display: block; margin-top: 4px; font-size: 13px; color: #475467">${DETAILS[m.fichier] ?? ''}</span>
</span>
</button>`
}

function fermer(p) {
  return p.retour ? html`<button type="button" data-action="fermer-preparation" style="${BOUTON_SECONDAIRE}">Retour</button>` : ''
}

function choix(p) {
  const total = totalATelecharger(p)
  const resume = total ? `Environ ${taille(total)} à télécharger, outils compris.` : 'Rien à télécharger : ce modèle est déjà installé.'
  return html`<div role="radiogroup" aria-label="Modèle de transcription" style="display: flex; flex-direction: column; gap: 12px">
${p.modeles.map((m) => carteModele(m, p))}
</div>
${p.note ? html`<div role="status" style="${ENCADRE_LOCAL}">${p.note}</div>` : ''}
${p.possible ? '' : html`<div role="alert" style="${ENCADRE_ERREUR}">Textavo ne propose pas encore ses outils pour ce système.</div>`}
<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px">
<span style="font-size: 13px; color: #475467">${resume} Le modèle se change ensuite dans Réglages.</span>
<div style="display: flex; gap: 10px">${fermer(p)}<button type="button" data-action="installer"${p.possible ? '' : raw(' disabled')} style="${BOUTON_PRIMAIRE}">Installer</button></div>
</div>`
}

function installation(p) {
  const pr = p.progression
  const valeur = Math.round(pr?.pourcent ?? 0)
  const fichier = pr?.etape === 'telechargement' && pr.total ? `${taille(pr.cumul)} sur ${taille(pr.total)}` : pr?.etape === 'verification' ? 'Vérification des empreintes…' : pr?.etape === 'essai' ? 'Transcription de quelques secondes d’audio…' : 'Préparation…'
  return html`<ol style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 14px">
${etapesPreparation(p).map(etape)}
</ol>
<div>
<div style="display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 10px; font-size: 14px; color: #475467"><span>${fichier}</span><span style="font-weight: 600; color: #101828">${pourcent(valeur)}</span></div>
<div role="progressbar" aria-label="Progression de l'installation" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${valeur}" style="height: 10px; border-radius: 999px; background: #EEF2FF"><div style="width: ${valeur}%; height: 10px; border-radius: 999px; background: #4F46E5"></div></div>
</div>
<div style="display: flex; justify-content: flex-end">
<button type="button" data-action="annuler-installation" style="${BOUTON_SECONDAIRE}">Annuler</button>
</div>`
}

function erreur(p) {
  return html`<div role="alert" style="${ENCADRE_ERREUR}"><span>${p.raison}</span></div>
<p style="margin: 0; font-size: 13px; color: #475467">Ce qui a déjà été reçu est gardé : la reprise repart de là.</p>
<div style="display: flex; justify-content: flex-end; gap: 10px">${fermer(p)}<button type="button" data-action="revenir-choix" style="${BOUTON_SECONDAIRE}">Changer de modèle</button><button type="button" data-action="installer" style="${BOUTON_PRIMAIRE}">Réessayer</button></div>`
}

function pret() {
  return html`<div style="display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 12px 0; text-align: center">
<div style="width: 56px; height: 56px; border-radius: 999px; background: #ECFDF3; color: #067647; display: flex; align-items: center; justify-content: center">${icone('coche', 28)}</div>
<div style="font-size: 20px; font-weight: 600">Textavo est prêt</div>
<p style="margin: 0; font-size: 14px; color: #475467">Les outils sont installés et l'essai a réussi. Tout fonctionne maintenant sans Internet.</p>
</div>
<div style="display: flex; justify-content: center"><button type="button" data-action="commencer" style="${BOUTON_PRIMAIRE}; padding: 0 28px">Commencer</button></div>`
}

const PHASES = { choix, installation, erreur, pret }

export function preparation(etat) {
  const p = etat.preparation
  return html`<div style="width: 100%; min-height: 820px; display: flex; justify-content: center; align-items: flex-start; padding: 56px 24px; background: #F6F7F9; color: #101828; font-family: Inter, system-ui, sans-serif">
<main style="width: 100%; max-width: 640px; display: flex; flex-direction: column; gap: 24px">
<div style="display: flex; align-items: center; gap: 10px">
<div style="width: 34px; height: 34px; border-radius: 10px; background: #4F46E5; color: #FFFFFF; display: flex; align-items: center; justify-content: center">${icone('logo', 18)}</div>
<span style="font-size: 18px; font-weight: 600; letter-spacing: -0.01em">Textavo</span>
</div>
<header>
<h1 style="${H1}">Préparation de Textavo</h1>
<p style="${SOUS_TITRE}">Textavo télécharge une seule fois ses outils de transcription. Ensuite, tout fonctionne sans Internet et l'audio reste sur cet ordinateur.</p>
</header>
<section style="background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 20px; padding: 28px; display: flex; flex-direction: column; gap: 24px; box-shadow: 0 1px 2px rgba(16,24,40,0.04)">
${(PHASES[p.phase] ?? choix)(p)}
</section>
</main>
</div>`
}
