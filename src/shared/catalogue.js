// Outils et modèles téléchargés au premier lancement. La taille et l'empreinte épinglées refusent tout fichier modifié.
export const OUTILS_VERSION = 'outils-1'
export const DEPOT = `https://github.com/RomainDoyen/textavo/releases/download/${OUTILS_VERSION}`
const HUGGING_FACE = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1'

export const MODELES = [
  { fichier: 'ggml-tiny.bin', libelle: 'Rapide', detail: 'tiny', taille: 77691713, sha256: 'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21' },
  { fichier: 'ggml-base.bin', libelle: 'Équilibré', detail: 'base', taille: 147951465, sha256: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe' },
  { fichier: 'ggml-small.bin', libelle: 'Précis', detail: 'small', taille: 487601967, sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b' },
].map((modele) => ({ ...modele, url: `${HUGGING_FACE}/${modele.fichier}` }))

export const OUTILS = {
  'linux-x86_64': [
    { nom: 'ffmpeg', asset: 'linux-x86_64-ffmpeg', taille: 3305384, sha256: '445b4672d3ad1965645872d72dd9e2fbc05d9ad5a0b3396000f9e006599b6e6f' },
    { nom: 'whisper-cli', asset: 'linux-x86_64-whisper-cli', taille: 4192480, sha256: 'f6ef4baa09a40461e4481b911d6ff6b84d11c6b37502d7c749fcf4b15e8f0e35' },
  ],
}

export function systeme({ env = {}, plateforme = '' } = {}) {
  if (env.OS === 'Windows_NT') return 'windows-x86_64'
  const os = /linux/i.test(plateforme) ? 'linux' : /darwin|mac/i.test(plateforme) ? 'macos' : null
  const arch = /aarch64|arm64/i.test(plateforme) ? 'arm64' : /x86_64|amd64/i.test(plateforme) ? 'x86_64' : null
  return os && arch ? `${os}-${arch}` : null
}

export function fichiersAInstaller({ outils, modele, depot = DEPOT, miroirModeles = '' }) {
  const choisi = MODELES.find((m) => m.fichier === modele)
  if (!outils?.length || !choisi) return null
  const base = String(depot).replace(/\/+$/, '')
  const urlModele = miroirModeles ? `${String(miroirModeles).replace(/\/+$/, '')}/${choisi.fichier}` : choisi.url
  return [
    ...outils.map((o) => ({ nom: o.nom, dossier: 'outils', url: `${base}/${o.asset}`, taille: o.taille, sha256: o.sha256, executable: !/\.dll$/i.test(o.nom) })),
    { nom: choisi.fichier, dossier: 'models', url: urlModele, taille: choisi.taille, sha256: choisi.sha256, executable: false },
  ]
}
