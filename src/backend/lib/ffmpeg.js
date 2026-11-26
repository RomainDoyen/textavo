// Arguments de ffmpeg et lecture de sa sortie d'erreur. Le wav produit a un en-tête de 44 octets.
const OCTETS_PAR_SECONDE = 32000

export function argsConversion({ exe, entree, sortie }) {
  return [exe, '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-i', entree, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-map_metadata', '-1', '-fflags', '+bitexact', sortie]
}

export function secondesWav(octets) {
  return Math.max(0, (Number(octets) - 44) / OCTETS_PAR_SECONDE)
}

export function argsSonde({ exe, entree }) {
  return [exe, '-hide_banner', '-nostdin', '-i', entree]
}

export function lireDuree(stderr) {
  const trouve = /Duration:\s*(\d+):(\d\d):(\d\d(?:\.\d+)?)/.exec(String(stderr))
  return trouve ? Number(trouve[1]) * 3600 + Number(trouve[2]) * 60 + Number(trouve[3]) : null
}

export function argsSilences({ exe, entree }) {
  return [exe, '-nostdin', '-hide_banner', '-i', entree, '-af', 'silencedetect=noise=-35dB:d=0.4', '-f', 'null', '-']
}

export function argsMorceau({ exe, entree, sortie, debut, duree }) {
  return [exe, '-nostdin', '-hide_banner', '-loglevel', 'error', '-y', '-ss', debut.toFixed(3), '-t', duree.toFixed(3), '-i', entree, '-c:a', 'pcm_s16le', sortie]
}
