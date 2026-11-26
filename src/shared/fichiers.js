export const FORMATS = ['mp3', 'm4a', 'ogg', 'opus', 'wav', 'mp4']
export const MODELE_DEFAUT = 'ggml-base.bin'
export const MODELE_PATTERN = /^ggml-[A-Za-z0-9._-]+\.bin$/

export function extension(chemin) {
  const trouve = /\.([^./]+)$/.exec(String(chemin))
  return trouve ? trouve[1].toLowerCase() : ''
}

export function accepte(chemin) {
  return FORMATS.includes(extension(chemin))
}

export function nomFichier(chemin) {
  return String(chemin).split('/').pop()
}
