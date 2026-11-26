// Trouve ffmpeg, whisper-cli et les modèles GGML : d'abord ce que l'application embarque, ensuite le PATH.
import { MODELE_DEFAUT, MODELE_PATTERN } from '../../shared/fichiers.js'

export async function trouverProgramme(nom, { executables, pathEnv, existe, windows = false }) {
  const fichier = windows ? `${nom}.exe` : nom
  const dossiers = [executables, ...String(pathEnv ?? '').split(windows ? ';' : ':')]
    .map((dossier) => dossier?.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean)
  for (const dossier of dossiers) {
    const candidat = `${dossier.replace(/[\\/]+$/, '')}/${fichier}`
    if (await existe(candidat)) return candidat
  }
  return null
}

export function libelleModele(fichier) {
  return fichier ? String(fichier).replace(/^ggml-/, '').replace(/\.bin$/, '') : ''
}

export async function resoudreOutils({ executables, resources, pathEnv, existe, lister, windows }, modele = MODELE_DEFAUT) {
  const ffmpeg = await trouverProgramme('ffmpeg', { executables, pathEnv, existe, windows })
  const whisper = await trouverProgramme('whisper-cli', { executables, pathEnv, existe, windows })
  const dossier = resources ? `${resources}/models` : null
  const modeles = dossier ? (await lister(dossier)).filter((nom) => MODELE_PATTERN.test(nom)).sort() : []
  const choisi = modeles.includes(modele) ? modele : modeles.includes(MODELE_DEFAUT) ? MODELE_DEFAUT : (modeles[0] ?? null)
  return { ffmpeg, whisper, modeles, modeleNom: choisi, modele: choisi ? `${dossier}/${choisi}` : null }
}

export function outilsManquants(outils) {
  const manque = []
  if (!outils.ffmpeg) manque.push('ffmpeg')
  if (!outils.whisper) manque.push('whisper-cli')
  if (!outils.modele) manque.push('un modèle GGML dans resources/models/')
  return manque
}
