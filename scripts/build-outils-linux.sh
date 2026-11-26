#!/usr/bin/env bash
# Construit les outils Linux que l'installation télécharge : ffmpeg réduit au décodage audio, en statique, et whisper-cli sans libgomp.
# Les fichiers sortent dans build-tools/outils/ sous leur nom publié, avec leur taille et leur empreinte pour src/shared/catalogue.js.
set -euo pipefail
cd "$(dirname "$0")/.."

FFMPEG_TAG=n7.1
WHISPER_TAG=v1.9.6
SYSTEME=linux-x86_64
SORTIE=build-tools/outils
mkdir -p "$SORTIE"

[ -d build-tools/ffmpeg-src ] || git clone --depth 1 --branch "$FFMPEG_TAG" https://git.ffmpeg.org/ffmpeg.git build-tools/ffmpeg-src
(
  cd build-tools/ffmpeg-src
  ./configure \
    --disable-everything --disable-autodetect --disable-network --disable-doc --disable-ffplay --disable-ffprobe \
    --disable-x86asm --enable-static --disable-shared --enable-small --enable-swresample \
    --enable-protocol=file,pipe \
    --enable-demuxer=mp3,mov,ogg,wav,aac \
    --enable-decoder=mp3,mp3float,aac,alac,opus,vorbis,pcm_s16le,pcm_s24le,pcm_s32le,pcm_f32le,pcm_u8,pcm_alaw,pcm_mulaw,adpcm_ima_wav,adpcm_ms \
    --enable-parser=mpegaudio,aac,opus,vorbis \
    --enable-encoder=pcm_s16le --enable-muxer=wav,null \
    --enable-filter=aresample,aformat,anull,silencedetect \
    --extra-ldflags=-static
  make -j "$(nproc)" ffmpeg
)
cp build-tools/ffmpeg-src/ffmpeg "$SORTIE/$SYSTEME-ffmpeg"
strip "$SORTIE/$SYSTEME-ffmpeg"

[ -d build-tools/whisper.cpp ] || git clone --depth 1 --branch "$WHISPER_TAG" https://github.com/ggml-org/whisper.cpp build-tools/whisper.cpp
cmake -S build-tools/whisper.cpp -B build-tools/whisper.cpp/build-outils -DCMAKE_BUILD_TYPE=Release \
  -DBUILD_SHARED_LIBS=OFF -DGGML_OPENMP=OFF -DGGML_NATIVE=OFF -DGGML_AVX=ON -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON \
  -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON -DWHISPER_SDL2=OFF \
  -DCMAKE_EXE_LINKER_FLAGS="-static-libstdc++ -static-libgcc"
cmake --build build-tools/whisper.cpp/build-outils --config Release -j "$(nproc)" --target whisper-cli
cp build-tools/whisper.cpp/build-outils/bin/whisper-cli "$SORTIE/$SYSTEME-whisper-cli"
strip "$SORTIE/$SYSTEME-whisper-cli"

if ldd "$SORTIE/$SYSTEME-whisper-cli" | grep -E 'libgomp|libstdc\+\+|libgcc_s'; then
  echo "whisper-cli dépend encore d'une bibliothèque absente de certains systèmes." >&2
  exit 1
fi

for nom in ffmpeg whisper-cli; do
  fichier="$SORTIE/$SYSTEME-$nom"
  echo "{ nom: '$nom', asset: '$SYSTEME-$nom', taille: $(stat -c %s "$fichier"), sha256: '$(sha256sum "$fichier" | cut -d' ' -f1)' },"
done
