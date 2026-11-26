// Trouve ffmpeg, whisper-cli et les modèles GGML : d'abord ce que le développement embarque, puis ce que l'installation a téléchargé, enfin le PATH.
import { MODELE_DEFAUT, MODELE_PATTERN } from '../../shared/fichiers.js'

export async function trouverProgramme(nom, { executables, installes, pathEnv, existe, windows = false }) {
  const fichier = windows ? `${nom}.exe` : nom
  const dossiers = [executables, installes, ...String(pathEnv ?? '').split(windows ? ';' : ':')]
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

export async function resoudreOutils({ executables, resources, donnees, pathEnv, existe, lister, windows }, modele = MODELE_DEFAUT) {
  const installes = donnees ? `${donnees}/outils` : null
  const ffmpeg = await trouverProgramme('ffmpeg', { executables, installes, pathEnv, existe, windows })
  const whisper = await trouverProgramme('whisper-cli', { executables, installes, pathEnv, existe, windows })
  const trouves = []
  for (const dossier of [resources && `${resources}/models`, donnees && `${donnees}/models`].filter(Boolean)) {
    for (const nom of await lister(dossier)) {
      if (MODELE_PATTERN.test(nom) && !trouves.some((t) => t.nom === nom)) trouves.push({ nom, dossier })
    }
  }
  const modeles = trouves.map((t) => t.nom).sort()
  const choisi = modeles.includes(modele) ? modele : modeles.includes(MODELE_DEFAUT) ? MODELE_DEFAUT : (modeles[0] ?? null)
  const ou = trouves.find((t) => t.nom === choisi)
  return { ffmpeg, whisper, modeles, modeleNom: choisi, modele: ou ? `${ou.dossier}/${ou.nom}` : null }
}

export function outilsManquants(outils) {
  const manque = []
  if (!outils.ffmpeg) manque.push('ffmpeg')
  if (!outils.whisper) manque.push('whisper-cli')
  if (!outils.modele) manque.push('un modèle de transcription')
  return manque
}
