// Découpe l'audio pour le cloud : gpt-transcribe ne renvoie pas d'horodatage, chaque morceau devient un segment.
export function lireSilences(stderr) {
  const milieux = []
  let debut = null
  for (const ligne of String(stderr).split(/\r?\n/)) {
    const ouverture = /silence_start:\s*(-?[\d.]+)/.exec(ligne)
    if (ouverture) debut = Math.max(0, Number(ouverture[1]))
    const fermeture = /silence_end:\s*([\d.]+)/.exec(ligne)
    if (fermeture && debut !== null) {
      milieux.push(Math.round(((debut + Number(fermeture[1])) / 2) * 1e6) / 1e6)
      debut = null
    }
  }
  return milieux
}

export function choisirCoupes(silences, duree, { cible = 30, min = 20, max = 40 } = {}) {
  const morceaux = []
  let debut = 0
  while (duree - debut > max) {
    const visee = debut + cible
    const candidats = silences.filter((s) => s >= debut + min && s <= debut + max)
    const coupe = candidats.length ? candidats.reduce((meilleur, s) => (Math.abs(s - visee) < Math.abs(meilleur - visee) ? s : meilleur)) : visee
    morceaux.push({ debut, fin: coupe })
    debut = coupe
  }
  morceaux.push({ debut, fin: duree })
  return morceaux
}
