# Mesures de vitesse

Audio : *Les Anciens Canadiens*, chapitre 1 (LibriVox, domaine public), coupé à 15 min, français, une voix.
Machine : Intel Core i5-11300H (4 cœurs, 8 cœurs logiques, 23 Go de mémoire). whisper.cpp v1.9.6, CPU seul, 7 threads.

| Modèle | Temps pour 15 min | Mémoire max | Facteur temps réel |
| --- | --- | --- | --- |
| tiny | 89,1 s | 346 Mo | 0,099 |
| base | 142,0 s | 454 Mo | 0,158 |

Le facteur temps réel vaut le temps de calcul divisé par 900 s.

Ces mesures portent sur la vitesse seulement. La qualité sera mesurée sur de vrais vocaux de clients, quand il y en aura.
