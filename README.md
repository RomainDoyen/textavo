# Textavo

Textavo transcrit en texte les messages vocaux reçus de clients, sur l'ordinateur. Application TinyJS pour Linux.

- `npm run outils` installe ffmpeg, whisper-cli, le modèle `ggml-base.bin` et un audio d'essai. Il faut `cmake` (`sudo apt install cmake`).
- `scripts/build-outils-linux.sh` construit dans `build-tools/outils/` le ffmpeg réduit et le whisper-cli autonome que Textavo télécharge au premier lancement, puis affiche les lignes à reporter dans `OUTILS` de `src/shared/catalogue.js`. Pour essayer l'installation sans GitHub : `python3 -m http.server 8766 --directory build-tools/outils` puis `TEXTAVO_OUTILS_URL=http://127.0.0.1:8766 npm start`. `TEXTAVO_MODELES_URL` sert de même les modèles depuis un dossier local plutôt que depuis Hugging Face.
- `npm start` lance l'application avec `tinyjs dev`.
- `npm test` lance les tests.
- `npm run maquette` régénère `docs/maquette/` depuis `Maquette Vocaux.html`.

Le cahier des charges et la spec sont dans ce dossier et dans `docs/superpowers/`.
