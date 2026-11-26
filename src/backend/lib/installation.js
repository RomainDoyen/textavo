// Installe les outils et le modèle au premier lancement : téléchargement avec reprise, empreinte vérifiée, puis essai.
import { argsConversion } from './ffmpeg.js'
import { Annule, raisonEchecLocal } from './pipeline.js'
import { outilsManquants } from './tools.js'
import { argsWhisper } from './whisper.js'

export const PAS_DE_RESEAU = 'Pas de connexion à Internet. Vérifiez la connexion, puis réessayez.'
export const ESPACE_INSUFFISANT = (mo) => `Il faut ${mo} Mo libres sur le disque pour installer Textavo.`
export const FICHIER_ALTERE = (nom) => `Le fichier ${nom} reçu est altéré. Il a été supprimé : réessayez.`

const chemin = (io, f) => `${io.racine}/${f.dossier}/${f.nom}`

async function telecharger(f, io, signal, progression) {
  const part = `${chemin(io, f)}.part`
  let recus = (await io.taille(part)) ?? 0
  if (recus > f.taille) {
    await io.supprimer(part)
    recus = 0
  }
  progression(recus, true)
  if (recus === f.taille) return
  let reponse
  try {
    reponse = await io.fetch(f.url, { headers: recus ? { Range: `bytes=${recus}-` } : {}, signal })
  } catch {
    throw signal?.aborted ? new Annule() : new Error(PAS_DE_RESEAU)
  }
  if (reponse.status === 200 && recus) {
    await io.supprimer(part)
    recus = 0
  } else if (reponse.status !== 200 && reponse.status !== 206) {
    throw new Error(`Le téléchargement de ${f.nom} a échoué (HTTP ${reponse.status}).`)
  }
  const sortie = await io.ouvrirAjout(part)
  try {
    const lecteur = reponse.body.getReader()
    for (;;) {
      const { done, value } = await lecteur.read()
      if (done) break
      await sortie.write(value)
      recus += value.length
      progression(recus)
    }
  } catch {
    throw signal?.aborted ? new Annule() : new Error(PAS_DE_RESEAU)
  } finally {
    await sortie.close()
  }
  if (recus < f.taille) throw new Error(PAS_DE_RESEAU)
}

async function mettreEnPlace(f, io) {
  const part = `${chemin(io, f)}.part`
  if ((await io.taille(part)) !== f.taille || (await io.empreinte(part)) !== f.sha256) {
    await io.supprimer(part)
    throw new Error(FICHIER_ALTERE(f.nom))
  }
  if (f.executable) await io.rendreExecutable(part)
  await io.renommer(part, chemin(io, f))
}

export async function installer(fichiers, io, { signal, push = () => {} } = {}) {
  const restants = []
  for (const f of fichiers) if ((await io.taille(chemin(io, f))) !== f.taille) restants.push(f)
  const total = restants.reduce((somme, f) => somme + f.taille, 0)
  const requis = Math.ceil(total * 1.1)
  const libre = await io.espaceLibre()
  if (libre != null && libre < requis) return { ok: false, raison: ESPACE_INSUFFISANT(Math.max(1, Math.ceil(requis / 1e6))) }
  try {
    let faits = 0
    let dernier = 0
    for (const f of restants) {
      await io.creerDossier(`${io.racine}/${f.dossier}`)
      await telecharger(f, io, signal, (recus, force) => {
        if (!force && io.now() - dernier < 200) return
        dernier = io.now()
        push({ etape: 'telechargement', fichier: f.nom, recus, taille: f.taille, cumul: faits + recus, total, pourcent: ((faits + recus) / total) * 100 })
      })
      faits += f.taille
    }
    push({ etape: 'verification', pourcent: 100 })
    for (const f of restants) await mettreEnPlace(f, io)
    push({ etape: 'essai', pourcent: 100 })
    const essai = await io.essai({ signal })
    if (!essai.ok) return essai
    push({ etape: 'pret', pourcent: 100 })
    return { ok: true }
  } catch (erreur) {
    if (erreur instanceof Annule) return { ok: false, annule: true }
    return { ok: false, raison: erreur.message }
  }
}

export async function essaiLocal(io, { outils, extrait, signal }) {
  const manque = outilsManquants(outils)
  if (manque.length) return { ok: false, raison: `Il manque ${manque.join(', ')} après l'installation.` }
  const dossier = await io.tempDir()
  try {
    const wav = `${dossier}/essai.wav`
    const conversion = await io.run(argsConversion({ exe: outils.ffmpeg, entree: extrait, sortie: wav }), { signal })
    if (conversion.code !== 0) return { ok: false, raison: `ffmpeg ne fonctionne pas sur cet ordinateur (code ${conversion.code}).` }
    const whisper = await io.run(argsWhisper({ exe: outils.whisper, modele: outils.modele, wav, sortie: `${dossier}/essai`, threads: io.threads }), { signal })
    if (whisper.code !== 0) return { ok: false, raison: raisonEchecLocal(whisper.code, whisper.stderr) }
    return { ok: true }
  } finally {
    await io.removeDir(dossier).catch(() => {})
  }
}
