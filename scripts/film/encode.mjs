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
const short = process.argv.includes('extrait')
const root = short ? 'tmp/film/extrait/' : 'tmp/film/'
const duration = short ? 16 : 32
const audio = short ? 'resonance.wav' : 'reflets.wav'
const poster = short ? '0033.jpg' : '0069.jpg'
const title = short ? 'super-orto-3d' : 'super-orto'
// A single request for all previews, made only when the viewer opens the chapter list.
const previews = short ? [33, 117, 175, 249, 352, 448] : [70, 179, 315, 424, 545, 673, 781, 909]
const width = 224,
  height = 126
const tiles = await Promise.all(
  previews.map(async (n, i) => ({
    input: await sharp(root + 'horizontal/' + String(n).padStart(4, '0') + '.jpg')
      .resize(width, height)
      .png()
      .toBuffer(),
    left: 0,
    top: height * i,
  })),
)
await sharp({ create: { width, height: height * tiles.length, channels: 3, background: '#040818' } })
  .composite(tiles)
  .webp({ quality: 86 })
  .toFile('public/' + title + '-chapitres.webp')
const cover = sharp(root + 'horizontal/' + poster)
if (short) cover.resize(1120, 630).extend({ left: 40, right: 40, extendWith: 'mirror' })
else cover.resize(1200, 630)
await cover
  .jpeg({ quality: 93, mozjpeg: true })
  .toFile(short ? 'public/bande-annonce.jpg' : 'public/film.jpg')
if (process.argv.includes('chapitres')) process.exit(0)
for (const portrait of [false, true]) {
  const source = root + (portrait ? 'vertical/' : 'horizontal/')
  const name = title + (portrait ? '-vertical' : '')
  const video = root + name + '.mp4'
  const final = 'public/' + name
  await stat(source + String(duration * 30 - 1).padStart(4, '0') + '.jpg')
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    '30',
    '-i',
    source + '%04d.jpg',
    '-i',
    root + audio,
    '-t',
    String(duration),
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
    ...(short
      ? ['-b:v', '4380k', '-x264-params', 'qcomp=0.79:aq-mode=3', '-passlogfile', root + name]
      : ['-crf', '23']),
    '-maxrate',
    short ? '13500k' : '2350k',
    '-bufsize',
    short ? '17900k' : '3800k',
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
    short
      ? 'title=Super Orto · L’orthodontie en mouvement.'
      : 'title=Super Orto · Votre cabinet, bien aligné.',
    '-metadata',
    'artist=Super Orto',
    '-metadata',
    'comment=Film de présentation · Cabinet Azur, données fictives',
  ]
  // A fixed per-frame budget smears individual particles during the last iris.
  // Let the measured motion and detail guide bit allocation over the whole spot.
  if (short) run('ffmpeg', [...args, '-pass', '1', '-an', '-f', 'null', '-'])
  run('ffmpeg', [...args, ...(short ? ['-pass', '2'] : []), video])
  const { streams, format } = JSON.parse(
    run('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', video]),
  )
  const [v, sound] = streams
  assert.equal(v.width, portrait ? 1080 : 1920)
  assert.equal(v.height, portrait ? 1920 : 1080)
  assert.equal(v.nb_frames, String(30 * duration))
  assert.equal(v.codec_name, 'h264')
  assert.equal(sound.codec_name, 'aac')
  assert.equal(sound.channels, 2)
  assert.equal(Number(format.duration), duration)

  await sharp(source + poster)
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
