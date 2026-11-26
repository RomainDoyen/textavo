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

const PHRASE = 'Bonjour, c’est Marie de l’atelier Lebon, on avait dit livraison le douze décembre pour le devis sur papier mat, rappelle-moi vite.'
const LONG = Array.from({ length: 8 }, (_, i) => ({ debut: i * 15, fin: (i + 1) * 15, texte: PHRASE }))
const VOCAL_LONG = { id: 4, nom: 'Vocal_Marie.m4a', contactId: 1, contactNom: 'Marie Lebon', duree: 120, langue: 'fr', moteur: 'local', modele: 'base', coutEur: 0, creeLe: 1, segments: LONG, resumes: [] }
const AVEC_CLOUD = { ...ETAT, route: 'resultat', reglages: { cloudActive: true, tauxUsdEur: 0.92 }, cles: { anthropic: true }, contacts: [{ id: 1, nom: 'Marie Lebon', precision: '', cloudAutorise: true }] }
const RESUME_LOCAL = { origine: 'local', texte: 'Livraison avant le 10 décembre.\nPapier mat demandé.', modele: 'mistral', coutEur: 0, creeLe: 2 }
const RESUME_CLOUD = { origine: 'cloud', texte: 'Rappeler Marie.', modele: 'claude-haiku-5-5', coutEur: 0.004, creeLe: 3 }

test('la carte Résumé reprend la maquette avec ses puces et son pied', () => {
  const sortie = String(resultat({ ...AVEC_CLOUD, vocal: { ...VOCAL_LONG, resumes: [RESUME_LOCAL] } }))
  assert.match(sortie, /font-size: 15px; font-weight: 600"><svg[^>]*style="color: #4F46E5"[^>]*>.*<\/svg>Résumé<\/div>/)
  assert.match(sortie, /data-action="replier-resume" data-origine="local" aria-expanded="true" aria-label="Replier le résumé"/)
  assert.match(sortie, /<ul style="margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 8px; font-size: 14px; line-height: 1\.5; color: #344054">\n<li>Livraison avant le 10 décembre\.<\/li>\n<li>Papier mat demandé\.<\/li>\n<\/ul>/)
  assert.match(sortie, /<div style="font-size: 12px; color: #667085">Généré en local · 0,00 €<\/div>/)
  assert.ok(sortie.indexOf('>Résumé</div>') < sortie.indexOf('>Détails</h2>'))
  assert.ok(sortie.indexOf('>Détails</h2>') < sortie.indexOf("Besoin d'un autre résumé ?"))
  const replie = String(resultat({ ...AVEC_CLOUD, replies: ['local'], vocal: { ...VOCAL_LONG, resumes: [RESUME_LOCAL] } }))
  assert.match(replie, /aria-expanded="false" aria-label="Déplier le résumé"/)
  assert.doesNotMatch(replie, /<li>Livraison/)
})

test('deux résumés donnent deux cartes, et plus de carte « autre résumé »', () => {
  const sortie = String(resultat({ ...AVEC_CLOUD, vocal: { ...VOCAL_LONG, resumes: [RESUME_LOCAL, RESUME_CLOUD] } }))
  assert.equal(sortie.match(/>Résumé<\/div>/g).length, 2)
  assert.match(sortie, /Généré par Claude · 0,004 €/)
  assert.doesNotMatch(sortie, /Besoin d'un autre résumé/)
})

test('la carte « autre résumé » propose seulement l’origine qui manque', () => {
  const aucun = String(resultat({ ...AVEC_CLOUD, vocal: VOCAL_LONG }))
  assert.match(aucun, /Le résumé se lance à la demande, pour ce vocal seulement\. Coût estimé : &lt; 0,001 € avec un modèle cloud\./)
  assert.match(aucun, /data-action="resumer" data-origine="cloud" style="[^"]*background: #4F46E5[^>]*><svg[^>]*>.*<\/svg>Résumer<\/button>/)
  assert.match(aucun, /data-action="resumer" data-origine="local"[^>]*>.*Résumer en local<\/button>/)
  const avecLocal = String(resultat({ ...AVEC_CLOUD, vocal: { ...VOCAL_LONG, resumes: [RESUME_LOCAL] } }))
  assert.doesNotMatch(avecLocal, /data-origine="local"[^>]*>.*Résumer en local/)
  assert.match(avecLocal, /data-origine="cloud"/)
  const avecCloud = String(resultat({ ...AVEC_CLOUD, vocal: { ...VOCAL_LONG, resumes: [RESUME_CLOUD] } }))
  assert.doesNotMatch(avecCloud, /data-action="resumer" data-origine="cloud"/)
  assert.match(avecCloud, /En local, il ne coûte rien\./)
})

test('un refus grise le bouton et donne sa raison', () => {
  const court = String(resultat({ ...AVEC_CLOUD, vocal: { ...VOCAL_LONG, duree: 30, segments: LONG.slice(0, 2) } }))
  assert.match(court, /data-origine="cloud" disabled/)
  assert.match(court, /data-origine="local" disabled/)
  assert.match(court, /Le résumé demande au moins 150 mots et une minute d&#39;audio\./)
  const sansCle = String(resultat({ ...AVEC_CLOUD, cles: {}, vocal: VOCAL_LONG }))
  assert.match(sansCle, /data-origine="cloud" disabled/)
  assert.doesNotMatch(sansCle, /data-origine="local" disabled/)
  assert.match(sansCle, /La clé Anthropic se règle dans Réglages\./)
  const enCours = String(resultat({ ...AVEC_CLOUD, resume: { enCours: 'local', erreur: '' }, vocal: VOCAL_LONG }))
  assert.match(enCours, /data-origine="local" disabled[^>]*>.*Résumé en cours…<\/button>/)
  assert.match(enCours, /data-origine="cloud" disabled/)
  const erreur = String(resultat({ ...AVEC_CLOUD, resume: { enCours: null, erreur: 'Ollama ne répond pas à http://127.0.0.1:11434. Lancez Ollama, puis réessayez.' }, vocal: VOCAL_LONG }))
  assert.match(erreur, /role="alert"[^>]*>.*Ollama ne répond pas/)
})
