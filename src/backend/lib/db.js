// Schéma SQLite et accès aux données. Compatible tjs:sqlite et node:sqlite : exec, prepare().all(), prepare().run().
import { debutConservation } from '../../shared/contacts.js'

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY,
  nom TEXT NOT NULL,
  precision TEXT NOT NULL DEFAULT '',
  cloud_autorise INTEGER NOT NULL DEFAULT 1,
  conservation_mois INTEGER NOT NULL DEFAULT 6
);
CREATE TABLE IF NOT EXISTS vocaux (
  id INTEGER PRIMARY KEY,
  empreinte TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  duree REAL NOT NULL,
  langue TEXT,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE CASCADE,
  moteur TEXT NOT NULL CHECK (moteur IN ('local', 'cloud')),
  modele TEXT NOT NULL,
  cout_eur REAL NOT NULL DEFAULT 0,
  texte TEXT NOT NULL,
  cree_le INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS segments (
  id INTEGER PRIMARY KEY,
  vocal_id INTEGER NOT NULL REFERENCES vocaux(id) ON DELETE CASCADE,
  rang INTEGER NOT NULL,
  debut REAL NOT NULL,
  fin REAL NOT NULL,
  texte TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS segments_vocal ON segments (vocal_id, rang);
CREATE TABLE IF NOT EXISTS resumes (
  id INTEGER PRIMARY KEY,
  vocal_id INTEGER NOT NULL REFERENCES vocaux(id) ON DELETE CASCADE,
  origine TEXT NOT NULL CHECK (origine IN ('local', 'cloud')),
  texte TEXT NOT NULL,
  modele TEXT NOT NULL,
  cout_eur REAL NOT NULL DEFAULT 0,
  cree_le INTEGER NOT NULL,
  UNIQUE (vocal_id, origine)
);
CREATE TABLE IF NOT EXISTS appels_payants (
  id INTEGER PRIMARY KEY,
  cree_le INTEGER NOT NULL,
  fournisseur TEXT NOT NULL,
  vocal_id INTEGER,
  unite TEXT NOT NULL,
  quantite REAL NOT NULL,
  cout_usd REAL NOT NULL,
  cout_eur REAL NOT NULL,
  taux REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS appels_date ON appels_payants (cree_le);
CREATE TABLE IF NOT EXISTS reglages (
  nom TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS recherche USING fts5(vocal_id UNINDEXED, source UNINDEXED, texte, tokenize = 'unicode61 remove_diacritics 2');
`

export const CONSERVATION_DEFAUT = 6

const vocalDepuis = (ligne) => ({
  id: ligne.id,
  empreinte: ligne.empreinte,
  nom: ligne.nom,
  duree: ligne.duree,
  langue: ligne.langue,
  contactId: ligne.contact_id,
  contactNom: ligne.contact_nom ?? null,
  moteur: ligne.moteur,
  modele: ligne.modele,
  coutEur: ligne.cout_eur,
  creeLe: ligne.cree_le,
})

const resumeVocal = (ligne) => ({ id: ligne.id, nom: ligne.nom, duree: ligne.duree, moteur: ligne.moteur, creeLe: ligne.cree_le, contactNom: ligne.contact_nom ?? null })

const COLONNES_CONTACT = { nom: 'nom', precision: 'precision', cloudAutorise: 'cloud_autorise', conservationMois: 'conservation_mois' }

const contactDepuis = (ligne) => ({
  id: ligne.id,
  nom: ligne.nom,
  precision: ligne.precision,
  cloudAutorise: ligne.cloud_autorise === 1,
  conservationMois: ligne.conservation_mois,
})

export function ouvrirDepot(db) {
  db.exec(SCHEMA)
  const tout = (sql, ...valeurs) => db.prepare(sql).all(...valeurs).map((ligne) => ({ ...ligne }))
  const un = (sql, ...valeurs) => tout(sql, ...valeurs)[0] ?? null
  const executer = (sql, ...valeurs) => {
    db.prepare(sql).run(...valeurs)
  }
  function transaction(fn) {
    db.exec('BEGIN')
    try {
      const resultat = fn()
      db.exec('COMMIT')
      return resultat
    } catch (erreur) {
      db.exec('ROLLBACK')
      throw erreur
    }
  }

  return {
    trouverParEmpreinte(empreinte) {
      return un('SELECT id FROM vocaux WHERE empreinte = ?', empreinte)
    },

    enregistrerVocal({ empreinte, nom, duree, langue, contactId, moteur, modele, coutEur, segments, creeLe }) {
      return transaction(() => {
        const texte = segments.map((segment) => segment.texte).join(' ')
        const { id } = un(
          'INSERT INTO vocaux (empreinte, nom, duree, langue, contact_id, moteur, modele, cout_eur, texte, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
          empreinte, nom, duree, langue ?? null, contactId ?? null, moteur, modele, coutEur ?? 0, texte, creeLe,
        )
        const inserer = db.prepare('INSERT INTO segments (vocal_id, rang, debut, fin, texte) VALUES (?, ?, ?, ?, ?)')
        segments.forEach((segment, rang) => inserer.run(id, rang, segment.debut, segment.fin, segment.texte))
        executer("INSERT INTO recherche (vocal_id, source, texte) VALUES (?, 'transcription', ?)", id, texte)
        return id
      })
    },

    lireVocal(id) {
      const ligne = un('SELECT v.*, c.nom AS contact_nom FROM vocaux v LEFT JOIN contacts c ON c.id = v.contact_id WHERE v.id = ?', id)
      if (!ligne) return null
      return {
        ...vocalDepuis(ligne),
        segments: tout('SELECT debut, fin, texte FROM segments WHERE vocal_id = ? ORDER BY rang', id),
        resumes: tout('SELECT origine, texte, modele, cout_eur AS coutEur, cree_le AS creeLe FROM resumes WHERE vocal_id = ? ORDER BY cree_le', id),
      }
    },

    derniersVocaux(limite) {
      return tout(
        'SELECT v.id, v.nom, v.duree, v.moteur, v.cree_le, c.nom AS contact_nom FROM vocaux v LEFT JOIN contacts c ON c.id = v.contact_id ORDER BY v.cree_le DESC, v.id DESC LIMIT ?',
        limite,
      ).map(resumeVocal)
    },

    listerContacts() {
      return tout(
        'SELECT c.*, (SELECT COUNT(*) FROM vocaux v WHERE v.contact_id = c.id) AS nb_vocaux FROM contacts c ORDER BY c.nom COLLATE NOCASE',
      ).map((ligne) => ({ ...contactDepuis(ligne), nbVocaux: ligne.nb_vocaux }))
    },

    creerContact({ nom, precision = '', cloudAutorise = true, conservationMois = CONSERVATION_DEFAUT }) {
      return un(
        'INSERT INTO contacts (nom, precision, cloud_autorise, conservation_mois) VALUES (?, ?, ?, ?) RETURNING id',
        nom, precision, cloudAutorise ? 1 : 0, conservationMois,
      ).id
    },

    modifierContact(id, champs) {
      const paires = Object.entries(champs).map(([nom, valeur]) => {
        if (!Object.hasOwn(COLONNES_CONTACT, nom)) throw new Error(`Champ inconnu : ${nom}`)
        return [COLONNES_CONTACT[nom], typeof valeur === 'boolean' ? Number(valeur) : valeur]
      })
      if (!paires.length) return
      executer(`UPDATE contacts SET ${paires.map(([colonne]) => `${colonne} = ?`).join(', ')} WHERE id = ?`, ...paires.map(([, valeur]) => valeur), id)
    },

    supprimerContact(id) {
      transaction(() => {
        executer('DELETE FROM recherche WHERE vocal_id IN (SELECT id FROM vocaux WHERE contact_id = ?)', id)
        executer('DELETE FROM vocaux WHERE contact_id = ?', id)
        executer('DELETE FROM contacts WHERE id = ?', id)
      })
    },

    lireContact(id) {
      const ligne = un('SELECT * FROM contacts WHERE id = ?', id)
      return ligne ? contactDepuis(ligne) : null
    },

    chercherVocaux({ fts = null, contactId = null, limite = 200 } = {}) {
      if (!fts) {
        return tout(
          'SELECT v.id, v.nom, v.duree, v.moteur, v.cree_le, c.nom AS contact_nom FROM vocaux v LEFT JOIN contacts c ON c.id = v.contact_id WHERE (? IS NULL OR v.contact_id = ?) ORDER BY v.cree_le DESC, v.id DESC LIMIT ?',
          contactId, contactId, limite,
        ).map((ligne) => ({ ...resumeVocal(ligne), extrait: null }))
      }
      const vus = new Set()
      return tout(
        `SELECT v.id, v.nom, v.duree, v.moteur, v.cree_le, c.nom AS contact_nom, snippet(recherche, 2, char(2), char(3), '…', 12) AS extrait
         FROM recherche JOIN vocaux v ON v.id = recherche.vocal_id LEFT JOIN contacts c ON c.id = v.contact_id
         WHERE recherche MATCH ? AND (? IS NULL OR v.contact_id = ?)
         ORDER BY bm25(recherche) LIMIT ?`,
        fts, contactId, contactId, limite,
      )
        .filter((ligne) => !vus.has(ligne.id) && vus.add(ligne.id))
        .map((ligne) => ({ ...resumeVocal(ligne), extrait: ligne.extrait }))
    },

    enregistrerResume({ vocalId, origine, texte, modele, coutEur = 0, creeLe }) {
      return transaction(() => {
        const { id } = un(
          'INSERT INTO resumes (vocal_id, origine, texte, modele, cout_eur, cree_le) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
          vocalId, origine, texte, modele, coutEur, creeLe,
        )
        executer("INSERT INTO recherche (vocal_id, source, texte) VALUES (?, 'resume', ?)", vocalId, texte)
        return id
      })
    },

    lireReglages() {
      return Object.fromEntries(tout('SELECT nom, valeur FROM reglages').map((ligne) => [ligne.nom, JSON.parse(ligne.valeur)]))
    },

    ecrireReglage(nom, valeur) {
      executer('INSERT INTO reglages (nom, valeur) VALUES (?, ?) ON CONFLICT (nom) DO UPDATE SET valeur = excluded.valeur', nom, JSON.stringify(valeur))
    },

    enregistrerAppel({ creeLe, fournisseur, vocalId = null, unite, quantite, coutUsd, coutEur, taux }) {
      return un(
        'INSERT INTO appels_payants (cree_le, fournisseur, vocal_id, unite, quantite, cout_usd, cout_eur, taux) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
        creeLe, fournisseur, vocalId, unite, quantite, coutUsd, coutEur, taux,
      ).id
    },

    rattacherAppels(ids, vocalId) {
      const rattacher = db.prepare('UPDATE appels_payants SET vocal_id = ? WHERE id = ?')
      for (const id of ids) rattacher.run(vocalId, id)
    },

    appelsDuVocal(vocalId) {
      return tout('SELECT fournisseur, unite, quantite, cout_eur AS coutEur, cree_le AS creeLe FROM appels_payants WHERE vocal_id = ? ORDER BY cree_le, id', vocalId)
    },

    depensesDepuis(ms) {
      return un('SELECT COALESCE(SUM(cout_eur), 0) AS total FROM appels_payants WHERE cree_le >= ?', ms).total
    },

    purger(maintenant) {
      const perimes = tout('SELECT v.id, v.cree_le, c.conservation_mois FROM vocaux v LEFT JOIN contacts c ON c.id = v.contact_id').filter(
        (ligne) => ligne.cree_le < debutConservation(maintenant, ligne.conservation_mois ?? CONSERVATION_DEFAUT),
      )
      if (!perimes.length) return 0
      transaction(() => {
        for (const { id } of perimes) {
          executer('DELETE FROM recherche WHERE vocal_id = ?', id)
          executer('DELETE FROM vocaux WHERE id = ?', id)
        }
      })
      return perimes.length
    },

    supprimerVocal(id) {
      transaction(() => {
        executer('DELETE FROM recherche WHERE vocal_id = ?', id)
        executer('DELETE FROM vocaux WHERE id = ?', id)
      })
    },
  }
}
