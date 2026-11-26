import assert from 'node:assert/strict'
import test from 'node:test'
import { marquer, replier } from '../src/shared/search.js'
import { enCours, etapes, texteRestant } from '../src/frontend/screens/en-cours.js'
import { nouveau } from '../src/frontend/screens/nouveau.js'
import { libelleMoteurDetail, lignesSegments, resultat } from '../src/frontend/screens/resultat.js'

const ETAT = {
  route: 'nouveau', erreur: '', manque: [], moteur: 'local', contactId: 1,
  contacts: [{ id: 1, nom: 'Marie Lebon', precision: 'Atelier Lebon' }, { id: 2, nom: 'Thierry Hoarau', precision: '' }],
  recents: [], cloud: { ok: true, raison: '' }, travail: null, vocal: null, cache: false, recherche: '',
}

test('la recherche surligne sans tenir compte des accents ni de la casse', () => {
  assert.equal(replier('Été À'), 'ete a')
  assert.deepEqual(marquer('Le Devis et le dévis', 'devis'), [
    { texte: 'Le ', marque: false }, { texte: 'Devis', marque: true }, { texte: ' et le ', marque: false }, { texte: 'dévis', marque: true },
  ])
  assert.deepEqual(marquer('abc', '  '), [{ texte: 'abc', marque: false }])
})

test('Nouveau vocal reprend la maquette', () => {
  const sortie = String(nouveau(ETAT))
  assert.match(sortie, /padding: 40px 48px; display: flex; flex-direction: column; gap: 32px/)
  assert.match(sortie, /L'audio ne quitte pas votre ordinateur/)
  assert.match(sortie, /border: 2px dashed #C7D2FE/)
  assert.match(sortie, /mp3 · m4a · ogg · opus · wav/)
  assert.match(sortie, /<option value="1" selected>Marie Lebon · Atelier Lebon<\/option>/)
  assert.match(sortie, /<option value="2">Thierry Hoarau<\/option>/)
  assert.match(sortie, /aria-pressed="true" style="[^"]*font-weight: 600[^"]*color: #067647/)
  assert.match(sortie, /Mode local : la transcription se fait sur cet ordinateur\. Rien n'est envoyé à un tiers\./)
  assert.match(sortie, /Aucun vocal pour l'instant/)
})

test('Nouveau vocal passe à l’ambre en cloud et explique un refus', () => {
  const cloud = String(nouveau({ ...ETAT, moteur: 'cloud' }))
  assert.match(cloud, /L'audio sera envoyé à OpenAI/)
  assert.match(cloud, /aria-pressed="true" style="[^"]*color: #B54708/)
  const refuse = String(nouveau({ ...ETAT, cloud: { ok: false, raison: "Le cloud s'active dans Réglages." }, erreur: 'Le fichier audio est illisible.', manque: ['ffmpeg'] }))
  assert.match(refuse, /disabled title="Le cloud s&#39;active dans Réglages\."/)
  assert.match(refuse, /background: #FEF3F2; border: 1px solid #FECDCA; color: #B42318[^>]*>.*Le fichier audio est illisible\./)
  assert.match(refuse, /Il manque ffmpeg/)
})

test('Transcription en cours suit l’étape courante', () => {
  const travail = { nom: 'Vocal_Marie.m4a', taille: 7130317, duree: 872, contactNom: 'Marie Lebon', moteur: 'local', modele: 'base', etape: 'transcription', pourcent: 61.6, restantS: 83, segmentsFaits: 41, segmentsTotal: 66,
    apercu: [{ debut: 468, texte: 'Pour le format.' }, { debut: 486, texte: 'Papier mat.' }, { debut: 501, texte: 'Le devis.' }] }
  assert.deepEqual(etapes(travail).map((e) => e.etat), ['fait', 'fait', 'courant', 'a-faire'])
  assert.equal(etapes(travail)[0].libelle, 'Empreinte du fichier vérifiée : nouveau vocal')
  assert.equal(etapes(travail)[2].libelle, 'Transcription · segment 41 sur 66')
  assert.equal(texteRestant(travail), 'Environ 1 min 20 s restantes')
  assert.equal(texteRestant({ ...travail, etape: 'conversion' }), "Conversion de l'audio…")
  const sortie = String(enCours({ ...ETAT, travail }))
  assert.match(sortie, /14:32 · 6,8 Mo · Marie Lebon/)
  assert.match(sortie, />Local · base<\/span>/)
  assert.match(sortie, />62 %</)
  assert.match(sortie, /aria-valuenow="62"/)
  assert.match(sortie, /width: 62%; height: 10px/)
  assert.match(sortie, /07:48<\/span>  Pour le format\./)
  assert.match(sortie, /color: #101828"><span[^>]*>08:21<\/span>  Le devis\.<span style="display: inline-block; width: 2px/)
  assert.match(sortie, /data-action="annuler"/)
})

test('Résultat montre les segments, le cache et les détails', () => {
  const vocal = { id: 3, nom: 'Vocal_Marie.m4a', contactNom: 'Marie Lebon', duree: 872, langue: 'fr', moteur: 'local', modele: 'base', coutEur: 0, creeLe: new Date(2026, 10, 24, 18, 46).getTime(),
    segments: [{ debut: 0, fin: 14, texte: 'Bonjour.' }, { debut: 66, fin: 81, texte: 'Combien sur le devis ?' }], resumes: [] }
  const sortie = String(resultat({ ...ETAT, route: 'resultat', vocal, cache: true, recherche: 'devis' }))
  assert.match(sortie, /padding: 32px 48px 40px/)
  assert.match(sortie, /Déjà traité, affichage immédiat\. Aucun retraitement, aucun coût\./)
  assert.match(sortie, /<span>Marie Lebon<\/span><span aria-hidden="true">·<\/span><span>14:32<\/span><span aria-hidden="true">·<\/span><span>Français<\/span>/)
  assert.match(sortie, /id="rech" type="search" value="devis" data-input="recherche"/)
  assert.match(sortie, /border-bottom: 1px solid #F2F4F7"><button[^>]*>00:00<\/button>/)
  assert.match(sortie, /background: #FFFCF5"><button[^>]*>01:06<\/button><p style="margin: 0; font-size: 15px; line-height: 1\.6">Combien sur le <mark>devis<\/mark> \?<\/p>/)
  assert.match(sortie, /whisper\.cpp, base/)
  assert.match(sortie, /24 novembre( 2026)?, 18:46/)
  assert.doesNotMatch(String(resultat({ ...ETAT, vocal, cache: false, recherche: '' })), /Déjà traité/)
  assert.equal(libelleMoteurDetail({ moteur: 'cloud', modele: 'gpt-transcribe' }), 'OpenAI, gpt-transcribe')
  assert.doesNotMatch(String(lignesSegments(vocal.segments, '')), /FFFCF5/)
})
