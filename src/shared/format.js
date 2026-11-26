// Mise en forme française, partagée par la page et le backend. Sans Intl : txiki.js ne l'a pas en entier.
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const LANGUES = {
  fr: 'Français',
  en: 'Anglais',
  es: 'Espagnol',
  de: 'Allemand',
  it: 'Italien',
  pt: 'Portugais',
  nl: 'Néerlandais',
  ar: 'Arabe',
  zh: 'Chinois',
  ht: 'Créole haïtien',
}

const pad = (n) => String(n).padStart(2, '0')

function morceaux(secondes) {
  const total = Math.max(0, Math.floor(Number(secondes) || 0))
  return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 }
}

export function duree(secondes) {
  const { h, m, s } = morceaux(secondes)
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

export function horodatage(secondes) {
  const { h, m, s } = morceaux(secondes)
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}

export function dureeLongue(secondes) {
  const { h, m, s } = morceaux(secondes)
  if (h > 0) return `${h} h ${pad(m)} min`
  if (m > 0) return `${m} min ${s} s`
  return `${s} s`
}

export function restant(secondes) {
  if (!Number.isFinite(secondes) || secondes < 0) return 'Estimation du temps restant…'
  const arrondi = secondes >= 60 ? Math.round(secondes / 10) * 10 : Math.max(5, Math.round(secondes / 5) * 5)
  return `Environ ${dureeLongue(arrondi)} restantes`
}

export function euros(montant) {
  const valeur = Math.max(0, Number(montant) || 0)
  if (valeur > 0 && valeur < 0.0005) return '< 0,001 €'
  const decimales = valeur > 0 && valeur < 0.01 ? 3 : 2
  return `${valeur.toFixed(decimales).replace('.', ',')} €`
}

export function plafond(montant) {
  const valeur = Number(montant) || 0
  return Number.isInteger(valeur) ? `${valeur} €` : euros(valeur)
}

export function taille(octets) {
  const valeur = Math.max(0, Number(octets) || 0)
  if (valeur < 1024 * 1024) return `${Math.max(1, Math.round(valeur / 1024))} Ko`
  return `${(valeur / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`
}

export function pourcent(p) {
  return `${Math.round(Number(p) || 0)} %`
}

const heure = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const minuit = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

export function dateLongue(ms, maintenantMs = Date.now()) {
  const d = new Date(ms)
  const annee = d.getFullYear() === new Date(maintenantMs).getFullYear() ? '' : ` ${d.getFullYear()}`
  return `${d.getDate()} ${MOIS[d.getMonth()]}${annee}, ${heure(d)}`
}

export function quand(ms, maintenantMs = Date.now()) {
  const d = new Date(ms)
  const jours = Math.round((minuit(new Date(maintenantMs)) - minuit(d)) / 86400000)
  if (jours === 0) return `aujourd'hui, ${heure(d)}`
  if (jours === 1) return `hier, ${heure(d)}`
  if (jours > 1 && jours < 7) return `${JOURS[d.getDay()]}, ${heure(d)}`
  return dateLongue(ms, maintenantMs)
}

export function langue(code) {
  if (!code) return 'Inconnue'
  const cle = String(code).toLowerCase()
  return LANGUES[cle] ?? cle.toUpperCase()
}
