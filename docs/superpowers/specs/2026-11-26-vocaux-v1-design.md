# Vocaux v1 — design

26 novembre 2026

Vocaux transcrit des messages vocaux déjà enregistrés, sur la machine de l'utilisateur, et garde le texte pour le relire. La v1 est une application de bureau TinyJS pour Linux.

## Décisions

- L'application est TinyJS. La page est l'interface. Le backend JavaScript (txiki.js) tient le pipeline, les fichiers, SQLite et les appels HTTP.
- La transcription locale est whisper.cpp (`whisper-cli`) avec un modèle GGML. ffmpeg convertit l'audio. Le projet ne contient pas de code C++ ni de Python. Le backend lance ces deux programmes et lit leur sortie.
- La transcription cloud est OpenAI, modèle `gpt-transcribe`, à 0,0045 $ par minute d'audio.
- Le résumé cloud est Anthropic, à partir du texte déjà transcrit. Anthropic ne reçoit pas le fichier audio.
- Le résumé local est Ollama, sur la machine, sans coût.
- Le système de référence est Linux x64, la machine de développement.
- Les écrans Nouveau vocal, Transcription en cours et Résultat reprennent la maquette (`Maquette Vocaux.html`) pour la disposition, les textes, les couleurs et la typo. Le libellé du moteur affiche whisper.cpp, là où la maquette écrit encore faster-whisper.
- Historique, Contacts et Réglages n'ont pas de maquette. Ils utilisent la même barre latérale, la même typo et les mêmes couleurs.
- Aucun vocal client n'est disponible. Cela ne bloque pas la construction. Une comparaison de qualité aura lieu quand une dizaine de vrais fichiers existera.

## Architecture

Une fenêtre de 1280×820. Identifiant d'application `app.vocaux.desk`.

La page appelle des fonctions nommées du backend (`deposer`, `annuler`, `historique`, `exporter`, `resumer`, `regler`). Elle ne reçoit jamais un chemin de commande libre ni une requête SQL libre. Le backend renvoie du JSON et émet des événements de progression.

Le pipeline d'un fichier nouveau :

1. La page donne le chemin du fichier et, s'il y en a un, le contact.
2. Le backend calcule le SHA-256 des octets d'origine.
3. Si cette empreinte est déjà en base, la page ouvre le résultat enregistré. Rien n'est converti, rien n'est envoyé.
4. Sinon, ffmpeg produit un wav temporaire, mono, 16 kHz.
5. Le moteur choisi renvoie des segments `{ debut, fin, texte }` et la langue détectée.
6. Le backend enregistre le vocal et ses segments, puis supprime les fichiers temporaires.
7. La page affiche le résultat. L'export et le résumé lisent ces données. Un résumé ne part que sur un clic.

`whisper-cli` et `ffmpeg` sont cherchés d'abord dans le dossier `executables/` de TinyJS (`paths().executables`), ensuite dans le `PATH`. Les modèles GGML sont dans `resources/models/` (`paths().resources`). Le modèle par défaut est `ggml-base.bin`. S'il manque un programme ou le modèle, l'écran le dit et aucune transcription n'est simulée. Le backend ne s'appuie jamais sur `import.meta.url`, qui ne fonctionne pas dans une application construite.

## Données

Un seul fichier SQLite, dans le dossier de données TinyJS. Il sert de cache, d'historique et de journal des coûts. FTS5 est disponible dans le runtime.

| Table | Contenu |
| --- | --- |
| vocaux | Empreinte SHA-256 unique, nom du fichier, date, durée, langue, contact, moteur, texte complet |
| segments | Vocal, début, fin, texte |
| resumes | Vocal, origine `local` ou `cloud`, texte, modèle, date, coût estimé en euros |
| contacts | Nom, libellé secondaire, cloud autorisé ou local obligatoire, durée de conservation en mois |
| appels_payants | Date, fournisseur, vocal, minutes ou jetons, coût en dollars, coût en euros, taux utilisé |

Règles :

- Le fichier audio n'est jamais enregistré. Les wav temporaires et les fichiers envoyés au cloud sont supprimés dès la fin du traitement, y compris en cas d'erreur ou d'annulation.
- La recherche plein texte porte sur les transcriptions et les résumés. Les mots saisis sont passés en paramètres liés, jamais collés dans la requête SQL.
- La durée de conservation par défaut est 6 mois. Au lancement, les vocaux plus vieux que la durée de leur contact sont supprimés avec leurs segments et leurs résumés.
- Supprimer un vocal retire ses segments et ses résumés. Supprimer un contact retire aussi tous ses vocaux.
- Les clés d'API OpenAI et Anthropic vivent dans `app.secrets`, sous les noms `openai` et `anthropic`. Elles ne sont écrites ni dans SQLite, ni dans `store.json`, ni dans le projet.

## Écrans

La barre latérale est commune : Vocaux, Nouveau vocal, Historique, Contacts, Réglages, le mode en cours, et le compteur « Cloud ce mois-ci » en euros sur le plafond.

**Nouveau vocal.** Zone de dépôt, bouton de fichier. La phrase sous le bouton liste les formats de la maquette : mp3, m4a, ogg, opus, wav. Le mp4 du cahier des charges est accepté aussi. Liste de contacts. Bascule Local / Cloud. Phrase qui dit si l'audio reste sur la machine ou part chez OpenAI. Liste des derniers vocaux.

**Transcription en cours.** Nom, durée, taille, contact, moteur. Barre de progression. Quatre étapes : empreinte, conversion, transcription, enregistrement. Aperçu des segments déjà reçus. Bouton Annuler. Phrase rappelant que seul le texte est conservé.

**Résultat.** Titre du fichier, contact, durée, langue, moteur. Copier, Exporter .txt, Exporter .srt. Recherche dans la transcription, avec le mot surligné. Segments cliquables par horodatage. Bloc résumé. Bloc détails. Zone « Besoin d'un autre résumé ? » avec le coût estimé et le bouton Résumer.

**Historique.** Recherche et filtre par contact. Chaque ligne ouvre le résultat. Suppression d'un vocal.

**Contacts.** Nom, précision, autorisation du cloud, durée de conservation. Suppression du contact et de ses vocaux.

**Réglages.** Activation du cloud avec l'avertissement que l'audio part chez OpenAI. Champs des deux clés. Plafond mensuel en euros, défaut 10 €. Taux dollar vers euro, défaut 0,92, utilisé seulement pour l'affichage et le plafond. Modèle GGML. Adresse d'Ollama, défaut `http://127.0.0.1:11434`. Modèle Anthropic : le plus petit modèle Haiku proposé par l'API Messages au moment du branchement, stocké dans une seule constante du backend et modifiable dans cet écran.

Copier place le texte des segments, sans horodatage, dans le presse-papiers. Le .txt reprend chaque segment précédé de son temps de début. Le .srt est un sous-titre standard.

## Moteurs

Les deux transcriptions respectent le même contrat de segments. Le reste de l'application ignore lequel a travaillé.

Le cloud n'est proposé que s'il est activé dans les réglages. Un contact « local obligatoire » désactive la bascule Cloud et empêche l'envoi, même si le cloud global est actif. Sans contact, le réglage global s'applique.

Avant chaque envoi OpenAI, une confirmation affiche la durée, le coût estimé en euros et le reste du plafond. À 80 % du plafond, le compteur le signale. Si le coût estimé dépasse ce qui reste du plafond, la confirmation est refusée et le backend refuse l'appel.

`gpt-transcribe` renvoie du texte sans horodatage. Le backend découpe donc le wav en morceaux d'environ 30 secondes avant l'envoi. ffmpeg (`silencedetect`) repère les silences. Chaque coupe tombe sur le silence le plus proche de 30 secondes, entre 20 et 40 secondes après la coupe précédente ; sans silence dans cette fenêtre, la coupe tombe à 30 secondes. Chaque morceau part dans un appel séparé et devient un segment, dont les temps sont ceux du morceau dans le fichier d'origine. La langue du vocal est la première langue renvoyée par le premier morceau qui en renvoie une. Les segments cloud sont plus longs que les segments locaux.

Chaque morceau a droit à deux essais au plus. Il n'y a pas de boucle. Si un morceau échoue deux fois, la transcription s'arrête, rien n'est enregistré, et les minutes déjà envoyées sont inscrites dans `appels_payants`.

Si whisper.cpp échoue, par manque de mémoire ou programme absent, l'application le dit et propose le cloud quand le contact l'autorise. Elle ne bascule pas seule.

## Résumés

Aucun résumé ne part tout seul. Un vocal peut avoir un résumé local et un résumé cloud, pas deux de la même origine. Le bouton correspondant disparaît une fois ce résumé enregistré.

Le résumé est refusé sous 150 mots ou sous 1 minute d'audio. Le texte envoyé à Anthropic est la transcription, après retrait des « euh » isolés et des blancs répétés. Ollama reçoit le même texte. Si Ollama ne répond pas, le bouton local l'explique et n'appelle pas Anthropic à sa place.

Le coût Anthropic entre dans le même plafond que la transcription OpenAI. L'estimation est affichée avant le clic de confirmation, dans la zone déjà prévue par la maquette.

## Erreurs

- Fichier illisible ou format refusé : message sur l'écran de dépôt, rien n'est écrit en base.
- Annulation : les processus ffmpeg et whisper-cli sont arrêtés, les temporaires sont supprimés, aucun vocal partiel n'est enregistré.
- Échec après deux essais sur un morceau cloud : le vocal n'est pas enregistré. Les minutes déjà facturées restent dans le compteur. L'utilisateur peut relancer.
- Plafond atteint : l'envoi ne part pas.
- Clé absente : le bouton concerné indique qu'elle se règle dans Réglages.

## Construction

Chaque couche laisse l'application utilisable.

1. **Transcription locale visible.** Coque TinyJS, barre latérale, trois écrans de la maquette. Dépôt, conversion, whisper-cli, progression, aperçu, annulation, écran résultat pour ce vocal. La liste des derniers vocaux peut être vide.
2. **Mémoire.** Empreinte, SQLite, historique, recherche, filtre par contact, exports, copie, suppression d'un vocal. Un fichier déjà traité s'ouvre sans retraitement.
3. **OpenAI.** Contacts, réglages du cloud, clé, découpage sur les silences, confirmation du coût, plafond, compteur, refus au-delà du plafond, deux essais au plus par morceau.
4. **Résumés.** Ollama et Anthropic, seuils, un résumé par origine, coût Anthropic dans le plafond.
5. **Oubli.** Purge selon la durée de conservation, suppression d'un contact et de ses vocaux, vérification que les clés et les audios ne restent nulle part.

## Tests

Les fonctions pures sont testées avec `node --test`, sans fenêtre : empreinte, estimation du coût, plafond à 80 % et à 100 %, choix des coupes sur les silences, construction du .txt et du .srt, requête de recherche, seuils de résumé, refus du cloud pour un contact local.

Un test qui lance whisper-cli ne s'exécute que si `executables/whisper-cli`, `executables/ffmpeg` et `resources/models/ggml-base.bin` sont présents. Leur absence ne fait pas échouer les autres tests.

À chaque couche, l'écran concerné est ouvert dans l'application et comparé à la maquette pour la disposition et les textes.

## Hors v1

File d'attente de plusieurs fichiers, application mobile, sous-titrage en direct, récupération automatique depuis Messenger ou Discord, synchronisation entre postes, traduction, comptes utilisateurs, binaire GPU. Le binaire de la v1 est le binaire CPU.
