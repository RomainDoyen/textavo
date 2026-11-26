import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { OUTILS } from '../src/shared/catalogue.js'

const script = await readFile(new URL('../scripts/build-outils-linux.sh', import.meta.url), 'utf8')

test('ffmpeg est réduit au décodage des formats acceptés', () => {
  assert.match(script, /FFMPEG_TAG=n7\.1/)
  for (const option of ['--disable-everything', '--disable-autodetect', '--disable-network', '--enable-small', '--enable-protocol=file,pipe', '--enable-encoder=pcm_s16le', '--enable-muxer=wav,null']) {
    assert.ok(script.includes(option), option)
  }
  assert.match(script, /--enable-demuxer=mp3,mov,ogg,wav,aac/)
  assert.match(script, /--enable-decoder=mp3,mp3float,aac,alac,opus,vorbis,pcm_s16le/)
  assert.match(script, /--enable-filter=aresample,aformat,anull,silencedetect/)
  assert.match(script, /--extra-ldflags=-static/)
})

test('whisper-cli ne dépend ni de libgomp ni du processeur de la machine qui construit', () => {
  assert.match(script, /WHISPER_TAG=v1\.9\.6/)
  assert.match(script, /-DGGML_OPENMP=OFF/)
  assert.match(script, /-DBUILD_SHARED_LIBS=OFF/)
  assert.match(script, /-DGGML_NATIVE=OFF/)
  assert.match(script, /-DGGML_AVX2=ON/)
  assert.match(script, /-DCMAKE_EXE_LINKER_FLAGS="-static-libstdc\+\+ -static-libgcc"/)
  assert.match(script, /ldd .*grep -E 'libgomp\|libstdc\\\+\\\+\|libgcc_s'/)
})

test('le catalogue Linux liste les deux outils construits', () => {
  const outils = OUTILS['linux-x86_64']
  assert.deepEqual(outils.map((o) => [o.nom, o.asset]), [['ffmpeg', 'linux-x86_64-ffmpeg'], ['whisper-cli', 'linux-x86_64-whisper-cli']])
  for (const o of outils) {
    assert.match(o.sha256, /^[0-9a-f]{64}$/)
    assert.ok(Number.isInteger(o.taille) && o.taille > 100_000, o.nom)
  }
})
