# Textavo

Textavo transcrit en texte les messages vocaux reçus de clients, sur l'ordinateur. Application TinyJS pour Linux.

- `npm run outils` installe ffmpeg, whisper-cli, le modèle `ggml-base.bin` et un audio d'essai. Il faut `cmake` (`sudo apt install cmake`).
- `npm start` lance l'application avec `tinyjs dev`.
- `npm test` lance les tests.
- `npm run maquette` régénère `docs/maquette/` depuis `Maquette Vocaux.html`.

Le cahier des charges et la spec sont dans ce dossier et dans `docs/superpowers/`.
