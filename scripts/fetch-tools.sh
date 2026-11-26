#!/usr/bin/env bash
# Installe ffmpeg et whisper-cli dans executables/, les modèles dans resources/models/, et l'audio d'essai dans samples/.
set -euo pipefail
cd "$(dirname "$0")/.."

WHISPER_TAG=v1.9.6
MODELES="${MODELES:-ggml-base.bin}"
mkdir -p executables resources/models samples build-tools

if [ ! -x executables/ffmpeg ]; then
  curl -fL --retry 3 -o build-tools/ffmpeg.tar.xz https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz
  tar -xJf build-tools/ffmpeg.tar.xz -C build-tools
  cp build-tools/ffmpeg-*-amd64-static/ffmpeg executables/ffmpeg
  chmod +x executables/ffmpeg
fi

if [ ! -x executables/whisper-cli ]; then
  command -v cmake >/dev/null || { echo "cmake est requis : sudo apt install cmake" >&2; exit 1; }
  [ -d build-tools/whisper.cpp ] || git clone --depth 1 --branch "$WHISPER_TAG" https://github.com/ggml-org/whisper.cpp build-tools/whisper.cpp
  cmake -S build-tools/whisper.cpp -B build-tools/whisper.cpp/build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_SDL2=OFF
  cmake --build build-tools/whisper.cpp/build --config Release -j "$(nproc)" --target whisper-cli
  cp build-tools/whisper.cpp/build/bin/whisper-cli executables/whisper-cli
  chmod +x executables/whisper-cli
fi

for modele in $MODELES; do
  if [ ! -f "resources/models/$modele" ]; then
    curl -fL --retry 3 -o "resources/models/$modele.part" "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/$modele"
    mv "resources/models/$modele.part" "resources/models/$modele"
  fi
done

if [ ! -f samples/anciens-canadiens-15min.mp3 ]; then
  curl -fL --retry 3 -o build-tools/chapitre-01.mp3 https://archive.org/download/les_anciens_canadiens_2203_librivox/ancienscanadiens_01_gaspe_64kb.mp3
  executables/ffmpeg -nostdin -hide_banner -loglevel error -y -i build-tools/chapitre-01.mp3 -t 900 -c copy samples/anciens-canadiens-15min.mp3
fi

executables/ffmpeg -version | head -1
echo "whisper-cli $WHISPER_TAG : $(executables/whisper-cli --help >/dev/null 2>&1 && echo prêt || echo 'ne démarre pas')"
ls -lh resources/models/ samples/anciens-canadiens-15min.mp3
