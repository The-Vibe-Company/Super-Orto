// Final H.264 / AAC, including BT.709 conversion, web streaming metadata and poster.
// Run from the repository root with FFmpeg (libx264) and FFprobe on the PATH.
import { spawnSync } from 'node:child_process'
import { stat, rename } from 'node:fs/promises'
import sharp from 'sharp'
import assert from 'node:assert/strict'
function run(app, params) {
  const result = spawnSync(app, params, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  if (result.status !== 0) throw result.error || Error(app + ' a échoué')
  return result.stdout
}
for (const portrait of [false, true]) {
  const source = 'tmp/film/' + (portrait ? 'vertical/' : 'horizontal/')
  const name = 'super-orto' + (portrait ? '-vertical' : '')
  const video = 'tmp/film/' + name + '.mp4'
  const final = 'public/' + name
  await stat(source + '0959.jpg')
  run('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    '30',
    '-i',
    source + '%04d.jpg',
    '-i',
    'tmp/film/reflets.wav',
    '-t',
    '32',
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-vf',
    'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-threads',
    '8',
    '-crf',
    '23',
    '-maxrate',
    '2350k',
    '-bufsize',
    '3800k',
    '-g',
    '60',
    '-profile:v',
    'high',
    '-level',
    '4.1',
    '-color_range',
    'tv',
    '-colorspace',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_primaries',
    'bt709',
    '-c:a',
    'aac',
    '-b:a',
    '144k',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    '-metadata',
    'title=Super Orto · Votre cabinet, bien aligné.',
    '-metadata',
    'artist=Super Orto',
    '-metadata',
    'comment=Film de présentation · Cabinet Azur, données fictives',
    video,
  ])
  const { streams, format } = JSON.parse(
    run('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', video]),
  )
  const [v, sound] = streams
  assert.equal(v.width, portrait ? 1080 : 1920)
  assert.equal(v.height, portrait ? 1920 : 1080)
  assert.equal(v.nb_frames, '960')
  assert.equal(v.codec_name, 'h264')
  assert.equal(sound.codec_name, 'aac')
  assert.equal(sound.channels, 2)
  assert.equal(Number(format.duration), 32)
  await sharp(source + '0069.jpg')
    .resize({ width: portrait ? 792 : 1536 })
    .webp({ quality: 90 })
    .toFile(final + '.webp')
  await rename(video, final + '.mp4')
  console.log(
    final,
    v.width + '×' + v.height,
    v.nb_frames + ' images',
    format.duration + ' s',
    format.size + ' octets',
  )
}
