# Cahier des charges – Transcription locale de messages vocaux

Nov 26, 2026 · @moatrax

Stack retenue : application TinyJS, transcription locale par whisper.cpp.

## 1. Contexte et objectifs

L'outil transforme en texte les messages vocaux longs (10 à 15 minutes) reçus de clients sur Messenger, Discord ou d'autres messageries, pour les lire en quelques minutes au lieu de les écouter en entier.

**Problème.** Écouter un vocal de 15 minutes prend 15 minutes, impose de rester attentif et ne permet pas de retrouver un détail plus tard.

**Objectifs de la v1**

- Obtenir la transcription d'un fichier audio déposé dans l'outil, sans connaissance technique.
- Tourner en local par défaut : aucun audio ne quitte l'ordinateur sans action explicite.
- Proposer un moteur cloud optionnel pour les machines trop lentes.
- Plafonner les dépenses liées aux services payants.
- Conserver un historique des transcriptions, consultable par recherche de mots.

**Précision sur « sans IA ».** La reconnaissance vocale de qualité repose sur un modèle d'apprentissage. Ici, « sans IA » signifie : pas de service cloud obligatoire, pas d'abonnement, pas de données envoyées à un tiers par défaut.

## 2. Périmètre

La v1 traite des fichiers audio déjà enregistrés, un par un, sur un seul système d'exploitation ; tout ce qui touche au temps réel est exclu.

| Inclus dans la v1 | Exclu de la v1 |
| --- | --- |
| Dépôt d'un fichier audio (glisser-déposer ou sélection) | Sous-titrage en direct de l'audio système |
| Transcription locale avec horodatage | Fenêtre flottante, overlay, mode click-through |
| Moteur cloud optionnel, un seul fournisseur | Application mobile |
| Cache par empreinte du fichier | Récupération automatique des vocaux depuis Messenger ou Discord |
| Historique SQLite avec recherche plein texte | Synchronisation entre plusieurs postes |
| Export en .txt et .srt | Gestion multi-utilisateurs et licences |
| Résumé optionnel, à la demande | Traduction automatique |
| Application de bureau TinyJS | Produit en ligne de commande |

## 3. Utilisateurs et cas d'usage

L'utilisateur principal est un indépendant ou une petite équipe qui reçoit régulièrement de longs vocaux de clients, sans compétence technique particulière.

**Parcours type d'un vocal**

1. L'utilisateur télécharge le vocal depuis Messenger ou Discord, ou le dépose tel quel s'il l'a déjà.
2. Il glisse le fichier dans l'outil et indique le client concerné (facultatif).
3. L'outil calcule l'empreinte du fichier ; si le vocal existe déjà, il affiche la transcription enregistrée sans rien retraiter.
4. Sinon, il transcrit avec le moteur choisi et affiche le texte avec les horodatages.
5. L'utilisateur lit, copie ou exporte le texte, et lance un résumé s'il le souhaite.
6. Plus tard, il retrouve un passage par recherche de mots dans tout l'historique.

**Cas secondaires**

- Traiter plusieurs vocaux d'un même client à la suite.
- Relire un ancien échange pour retrouver un engagement (délai, prix, demande).
- Utiliser un ordinateur modeste en basculant sur le moteur cloud.

## 4. Fonctionnalités

Sept fonctions sont indispensables pour une v1 utilisable ; les autres viennent ensuite, dans l'ordre du tableau.

| Fonctionnalité | Priorité | Détail |
| --- | --- | --- |
| Application TinyJS | Indispensable | Fenêtre de bureau : glisser-déposer, texte horodaté, historique, barre de progression, réglages. Les écrans suivent la maquette du dossier |
| Import de fichier audio | Indispensable | Formats courants (mp3, m4a, ogg, opus, wav, mp4), glisser-déposer, conversion par ffmpeg |
| Transcription locale | Indispensable | whisper.cpp (whisper-cli), modèle GGML choisi selon la machine, horodatage par segment |
| Cache par empreinte | Indispensable | Un fichier déjà traité n'est jamais retraité ni renvoyé au cloud |
| Historique et recherche | Indispensable | SQLite, recherche plein texte, filtre par client |
| Export | Indispensable | .txt et .srt, copie dans le presse-papiers |
| Suppression des données | Indispensable | Bouton de suppression par vocal et durée de conservation réglable |
| Moteur cloud optionnel | Souhaitable | Un fournisseur, activé dans les réglages, estimation du coût avant envoi |
| Bascule automatique | Souhaitable | Test de vitesse au premier lancement, proposition du cloud si le local est trop lent |
| Résumé à la demande | Souhaitable | Seuil minimal de longueur, modèle bon marché ou modèle local |
| Réglage par client | Souhaitable | Cloud autorisé ou interdit selon la sensibilité du contact |
| Traitement par lot | Plus tard | File d'attente de plusieurs fichiers |

## 5. Architecture technique

L'outil est une application TinyJS. La page reçoit le fichier et affiche le résultat. Le backend JavaScript interroge le cache en premier ; le choix du moteur n'a lieu que pour un vocal nouveau.

1. La page reçoit le fichier (glisser-déposer ou sélection) et le nom du contact, facultatif.
2. Le backend calcule l'empreinte SHA-256 du fichier.
3. Si cette empreinte est déjà en base, la transcription enregistrée s'affiche et le pipeline s'arrête.
4. Sinon, ffmpeg convertit l'audio en wav mono 16 kHz. Le fichier converti est temporaire.
5. Le moteur retenu produit les segments. En local, c'est whisper-cli. En cloud, c'est l'API du fournisseur choisi, après confirmation du coût.
6. Le backend enregistre le texte et les segments, puis supprime les fichiers temporaires.
7. La page affiche le texte horodaté. L'export et le résumé partent de ces données ; le résumé ne part que sur clic.

whisper.cpp et ffmpeg sont des programmes fournis avec l'application. Le backend les lance et lit leur sortie. Le projet n'écrit pas le moteur de reconnaissance : il n'y a pas de code C++ à produire.

**Stack**

- Application : TinyJS. La page est l'interface. Le backend tourne sur txiki.js (fichiers, processus, HTTP, SQLite).
- Transcription locale : whisper.cpp, programme `whisper-cli`, modèles GGML (tiny, base ou small selon la machine).
- Conversion audio : ffmpeg, lancé par le backend.
- Base de données : SQLite par `tjs:sqlite`, recherche plein texte FTS5, compilée dans le runtime.
- Empreinte de fichier : SHA-256.
- Cloud : un fournisseur, appelé en HTTP par le backend, derrière le même contrat de segments que le moteur local.
- Résumé local optionnel : Ollama, en HTTP sur la machine.
- Clés d'API : coffre du système, via `app.secrets`.
- Livrable de la v1 : l'application de bureau. Les écrans suivent la maquette du dossier.

## 6. Moteurs de transcription et bascule local/cloud

Le moteur local est le choix par défaut ; le cloud n'intervient que sur décision explicite de l'utilisateur, jamais en silence.

**Interface commune.** Les deux moteurs respectent le même contrat : ils reçoivent un fichier audio et renvoient une liste de segments (début, fin, texte) plus la langue détectée. Le backend traduit la sortie de whisper-cli et la réponse HTTP du cloud vers ce contrat. Le reste du programme ignore quel moteur a travaillé, ce qui permet d'ajouter un fournisseur sans réécriture.

|  | Moteur local | Moteur cloud |
| --- | --- | --- |
| Technologie | whisper.cpp (`whisper-cli`), modèle GGML quantifié | API de transcription d'un fournisseur (OpenAI ou Groq à trancher) |
| Coût | Nul | À la minute d'audio, de l'ordre de 0,006 $/min chez OpenAI (à vérifier sur la page tarifaire) |
| Confidentialité | L'audio reste sur la machine | L'audio est envoyé à un tiers |
| Machine modeste (4 à 8 Go, sans GPU) | Modèle tiny ou base, de 1 à 3 fois la durée de l'audio, qualité plus faible | Sans contrainte, délai de quelques secondes à quelques minutes |
| Limites | Qualité moindre sur les accents et le créole | Taille de fichier plafonnée (25 Mo chez OpenAI), compression et découpage nécessaires |

**Règles de bascule**

1. Le local est actif par défaut ; le cloud s'active dans les réglages, avec un message qui précise que l'audio part chez un tiers.
2. Au premier lancement, un test de vitesse mesure le local. S'il dépasse 3 fois la durée de l'audio, l'outil propose le cloud.
3. Si le local échoue (mémoire insuffisante, par exemple), l'outil propose de réessayer en cloud, sans le faire seul.
4. Chaque contact porte un réglage : cloud autorisé ou local obligatoire.
5. Avant tout envoi cloud, l'outil affiche la durée, le coût estimé et le reste du plafond mensuel.
6. L'audio compressé envoyé au cloud est un fichier temporaire, supprimé dès la réponse reçue.

## 7. Garde-fous de coûts

La transcription locale ne coûte rien ; les garde-fous visent le moteur cloud et le résumé, les deux seuls postes payants.

| Garde-fou | Règle |
| --- | --- |
| Cache par empreinte | Un même fichier (hash) n'est jamais retraité ; c'est l'économie la plus importante |
| Résumé à la demande | Aucun résumé automatique, un bouton « Résumer » |
| Seuil minimal | Pas de résumé sous 150 mots ou sous 1 minute d'audio |
| Un appel par vocal | Au maximum 2 essais en cas d'erreur, jamais de boucle de relance |
| Nettoyage avant envoi | Retrait des « euh », répétitions et blancs pour réduire les tokens facturés |
| Plafond de dépense | Compteur mensuel réglable, avertissement à 80 % et blocage à 100 % |
| Estimation avant envoi | Coût prévu affiché et à confirmer pour chaque envoi cloud |
| Modèle économique | Petit modèle bon marché pour les résumés |
| Option gratuite | Petit modèle local (Ollama) pour le résumé, sans coût ni donnée sortante |

Chaque appel payant est enregistré dans la base avec le moteur utilisé, la durée traitée et le coût estimé, ce qui alimente le compteur mensuel.

## 8. Persistance des données

Les données vivent dans un seul fichier SQLite, dans le dossier de données de l'application TinyJS, sans serveur. Ce fichier sert à la fois de cache, d'historique et de suivi des coûts.

| Table | Contenu |
| --- | --- |
| vocaux | Empreinte du fichier (clé unique), date, durée, langue détectée, contact, moteur utilisé, texte transcrit |
| segments | Rattachés à un vocal : début, fin, texte (pour l'export .srt et la navigation) |
| resumes | Rattachés à un vocal : texte du résumé, modèle utilisé, date |
| contacts | Nom, réglage « cloud autorisé ou local obligatoire », durée de conservation |
| appels\_payants | Date, moteur, minutes ou tokens traités, coût estimé |

**Règles**

- Seul le texte est conservé ; le fichier audio n'est jamais enregistré.
- La recherche plein texte repose sur l'extension FTS5 de SQLite, sur les transcriptions et les résumés.
- Une purge automatique supprime les vocaux au-delà de la durée de conservation du contact (par défaut 6 mois, réglable).
- Un bouton supprime un vocal ou tout l'historique d'un contact, avec ses résumés et ses segments.

## 9. Confidentialité et conformité

Les vocaux de clients contiennent des données personnelles et parfois commerciales : le mode local reste le défaut, et toute sortie de données vers un tiers est visible et choisie.

- **Audio non conservé.** Aucun fichier audio n'est enregistré par l'outil ; les fichiers temporaires de conversion sont supprimés après usage.
- **Aucune télémétrie.** Aucun texte ni audio n'est envoyé à l'éditeur de l'outil.
- **Cloud en connaissance de cause.** L'activation du cloud affiche un avertissement ; le réglage par contact permet d'interdire le cloud pour les clients confidentiels.
- **Résumé externe.** Un résumé par API envoie le texte du vocal à un tiers ; le mode local (Ollama) évite ce point.
- **Durée de conservation.** Suppression automatique après la durée choisie et suppression manuelle à tout moment.
- **Chiffrement.** Le disque est chiffré (BitLocker sous Windows, FileVault sous macOS) ou la base est chiffrée ; à trancher en phase de conception.
- **Information des clients.** L'utilisateur reste responsable d'informer ses clients que leurs vocaux sont transcrits, selon le RGPD ; l'outil rappelle ce point à l'activation du cloud.
- **Clés d'API.** Stockées dans le coffre du système via `app.secrets` (Trousseau sous macOS, Credential Manager sous Windows, Secret Service sous Linux), jamais en clair dans un fichier.

## 10. Exigences de performance et de qualité

Les cibles sont des ordres de grandeur à valider par des mesures sur la machine réelle de l'utilisateur, avant toute promesse.

| Exigence | Cible |
| --- | --- |
| Vocal de 15 minutes, machine récente avec CPU | Transcrit en 1 à 3 minutes |
| Vocal de 15 minutes, machine avec GPU NVIDIA | Transcrit en moins d'une minute |
| Vocal de 15 minutes, machine modeste (4 à 8 Go, sans GPU) | De 5 à 15 minutes en arrière-plan, ou bascule cloud |
| Vocal déjà traité (cache) | Affichage immédiat |
| Recherche dans l'historique | Résultat en moins d'une seconde |
| Mémoire utilisée | Compatible avec 8 Go de RAM pour le modèle base GGML |
| Interface pendant le traitement | La page reste utilisable ; whisper-cli tourne dans un processus séparé, le backend relaie la progression |

**Vitesse.** Aucun vocal client n'est disponible pour l'instant. La mesure de durée utilise un enregistrement français d'environ 15 minutes, libre de droits. Ce fichier sert à chronométrer la machine. Il ne dit rien sur le bruit, les accents ou le créole des vrais messages.

**Qualité.** Le français lu est bien géré par Whisper ; le créole, les accents marqués et les vocaux enregistrés dans le bruit donnent des erreurs plus fréquentes. Un modèle plus gros (small) améliore le résultat au prix de la vitesse. Dès que l'utilisateur a une dizaine de vocaux réels, ils deviennent le jeu de référence pour comparer les modèles et les moteurs. Cette comparaison ne bloque pas la construction de l'application.

**CPU et GPU.** Le binaire whisper.cpp de la v1 vise le CPU. Un binaire GPU (CUDA, Vulkan ou Metal) n'est ajouté que si la mesure de vitesse montre qu'il est nécessaire sur la machine de référence.

**Formats et taille.** Les vocaux de messagerie (opus, m4a, ogg) sont convertis en mono 16 kHz par ffmpeg avant traitement ; les vocaux très longs sont découpés pour respecter les limites du cloud.

## 11. Plan de réalisation

Le livrable est l'application TinyJS. Il n'y a pas de version en ligne de commande à livrer d'abord. Les durées sont des ordres de grandeur pour un travail à temps partiel.

1. **Mesure de vitesse (3 à 5 jours).** whisper-cli et ffmpeg transcrivent un enregistrement français libre de droits d'environ 15 minutes, sans interface. Critère de passage : la durée et la mémoire sont notées sur la machine de référence, pour un modèle tiny et un modèle base. Cette étape dit si le binaire CPU suffit. Elle ne juge pas la qualité des vocaux clients.
2. **Application minimale (environ 1 semaine).** Coque TinyJS : dépôt d'un fichier, conversion, lancement de whisper-cli, affichage des segments et barre de progression. Critère de passage : un vocal nouveau s'affiche avec ses horodatages, et la fenêtre reste utilisable pendant le traitement.
3. **Cache et historique (3 à 5 jours).** Empreinte du fichier, base SQLite, recherche plein texte, export .txt et .srt. Critère de passage : un vocal déjà traité s'affiche sans retraitement.
4. **Moteur cloud et garde-fous (1 à 2 semaines).** Contrat commun des moteurs, un fournisseur cloud, estimation du coût, plafond mensuel, réglage par contact. Critère de passage : le coût est affiché avant l'envoi et le plafond bloque l'envoi.
5. **Résumé optionnel (3 à 5 jours).** Résumé à la demande avec seuil minimal, modèle bon marché ou local. Critère de passage : aucun appel de résumé sans clic, et jamais deux fois pour le même vocal.
6. **Confidentialité et suppression (3 à 5 jours).** Purge automatique, suppression manuelle, clés d'API dans `app.secrets`, avertissements d'activation du cloud. Critère de passage : une clé n'apparaît dans aucun fichier du projet ni du dossier de données, et un vocal supprimé disparaît avec ses segments et son résumé.

## 12. Risques et questions ouvertes

Le risque principal reste la qualité sur le créole et les accents. Il ne peut pas être mesuré tant que l'utilisateur n'a pas de vocaux réels. La construction de l'application ne l'attend pas. La première mesure ne porte que sur la vitesse.

| Risque | Parade |
| --- | --- |
| Qualité insuffisante sur le créole ou les enregistrements bruités | Dès qu'une dizaine de vocaux réels est disponible, les comparer au modèle retenu ; essai du modèle small ou du cloud si le résultat ne convient pas |
| Machine trop lente en local | Test de vitesse initial et bascule cloud proposée |
| Fuite de données clients | Local par défaut, cloud explicite, réglage par contact, purge automatique |
| Dépassement de budget cloud | Cache, estimation avant envoi, plafond mensuel |
| Récupération du fichier audio depuis Messenger | Procédure documentée ; en dernier recours, enregistrement du son système |
| Hallucinations de Whisper sur les silences | Retrait des silences avant transcription |
| Empaquetage de whisper.cpp et de ffmpeg | Les deux programmes sont fournis avec l'application. La v1 vise un seul système, avec un binaire CPU |

**Décisions prises**

- [x] L'application est une app TinyJS : page pour l'interface, backend JavaScript pour le pipeline. Python n'est pas utilisé.
- [x] Le moteur local est whisper.cpp (`whisper-cli`), lancé par le backend. ffmpeg est lancé de la même façon.
- [x] La v1 est l'application de bureau. Il n'y a pas de produit en ligne de commande.
- [x] Aucun vocal client n'est disponible au départ. La mesure initiale porte sur la vitesse, avec un audio français libre de droits. Le jeu de qualité attend les vrais fichiers.

**Questions à trancher**

- [ ] Quel système d'exploitation et quelle machine servent de référence (GPU NVIDIA ou non) ?
- [ ] Quelles langues dominent dans les vocaux (français, créole, anglais) ?
- [ ] Quel fournisseur cloud choisir (OpenAI, Groq ou autre) ?
- [ ] Le résumé est-il local et gratuit, ou via une API payante ?
- [ ] Combien de vocaux par mois, pour dimensionner le plafond de dépense ?
- [ ] Les vocaux sont-ils assez sensibles pour imposer le local seul ?
