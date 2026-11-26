import { horodatage } from './format.js'

const pad = (n, l = 2) => String(n).padStart(l, '0')

function tempsSrt(secondes) {
  const ms = Math.max(0, Math.round(secondes * 1000))
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`
}

export const texteSeul = (segments) => segments.map((segment) => segment.texte).join('\n')

export const versTxt = (segments) => segments.map((segment) => `[${horodatage(segment.debut)}] ${segment.texte}\n`).join('')

export const versSrt = (segments) =>
  segments.map((segment, i) => `${i + 1}\n${tempsSrt(segment.debut)} --> ${tempsSrt(segment.fin)}\n${segment.texte}\n`).join('\n')

export const nomExport = (nom, format) => `${String(nom).replace(/\.[^./]+$/, '')}.${format}`
