import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import QRCode from 'qrcode'
import sharp from 'sharp'
import { topics } from '../shared/guide.ts'
import { rooms, poster } from '../src/maquette/places.ts'
import { collection, stillFor } from '../src/galerie/collection.ts'
import { finishes } from '../shared/crystal.ts'
import { makeKit, publicSite } from './kit.mjs'

// The Vite development server sets NODE_ENV=development for child processes.
// Match React's production JSX runtime for both local and deployed downloads.
process.env.NODE_ENV = 'production'
const { build } = await import('vite')
const demo = publicSite + '/demo'
const qr = await QRCode.toDataURL(demo, {
  width: 588,
  margin: 4,
  errorCorrectionLevel: 'Q',
  color: { dark: '#071c42', light: '#ffffff' },
})
const dir = process.argv[2] || 'dist'
const files = {}
const inline = async (filename, type) =>
  'data:' + type + ';base64,' + (await readFile(filename)).toString('base64')
const names = [
  '/super-orto.mp4',
  '/super-orto.vtt',
  '/super-orto.webp',
  '/immersion/dent.webp',
  '/sillage.webp',
]
// Keep the full 1440/390 pixel source for the three zooms of every scene.
// The portable edition uses a second encoding to stay within its size budget.
for (const { slug } of topics) {
  for (const suffix of ['', '-mobile']) {
    const file = '/visite/' + slug + suffix + '.webp'
    const data = await sharp('public' + file)
      .webp({ quality: 86, effort: 5 })
      .toBuffer()
    files[file] = 'data:image/webp;base64,' + data.toString('base64')
  }
}
for (const place of ['plan', ...rooms.map((r) => r.slug)])
  for (const evening of [true, false]) names.push(poster({ place, evening }))
for (const name of names)
  files[name] = await inline(
    'public' + name,
    name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.vtt') ? 'text/vtt' : 'image/webp',
  )
// The two final scenes render on the GPU. Keep a compact image for every
// setting so a projector with WebGL disabled can still run the whole show.
async function picture(file, size) {
  const data = await sharp('public' + file)
    .resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer()
  files[file] = 'data:image/webp;base64,' + data.toString('base64')
}
await picture('/adresse.webp', 392)
await picture('/portraits.webp', 448)
await picture('/famille.webp', 760)
for (const { key } of collection)
  for (const second of [false, true]) await picture(stillFor(key, second), 636)
for (const finish of finishes) {
  await picture('/' + finish + '.webp', 720)
  for (let n = 10; n <= 100; n += 10)
    await picture('/lamelles/' + finish + '-' + n + '.webp', n === 100 ? 720 : 486)
}
const assets = JSON.stringify({ demo, qr, files }).replaceAll('<', '\\u003c')

const buildResult = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  resolve: { alias: [{ find: /(\.worker\.ts)\?worker$/, replacement: '$1?worker&inline' }] },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false,
    target: 'es2022',
    minify: 'oxc',
    // The show runs entirely in the browser. RSC module directives are irrelevant here.
    rolldownOptions: {
      output: { codeSplitting: false },
      onwarn(warning, send) {
        if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') send(warning)
      },
    },
    lib: { name: 'SuperOrto', entry: path.resolve('src/salon/offline.tsx'), formats: ['iife'] },
  },
})
const output = buildResult[0].output
const extra = output.filter((file) => file.type !== 'chunk' && !file.fileName.endsWith('.css'))
if (extra.length)
  throw Error(
    'Ressources externes détectées dans la présentation · ' + extra.map((f) => f.fileName).join(', '),
  )
const chunks = output.filter((file) => file.type === 'chunk')
if (chunks.length !== 1 || chunks[0].imports.length || chunks[0].dynamicImports.length)
  throw Error('Fichier JavaScript incomplet')
const js = chunks[0].code.replace(/<\/script/gi, '<\\/script').replaceAll('\r\n', '\n')
const hash = createHash('sha256').update(js).digest('base64')
const fonts = [
  ['@fontsource-variable/manrope', 'Manrope Variable', 'manrope-latin-wght-normal', '200 800', 'normal'],
  [
    '@fontsource-variable/dm-sans',
    'DM Sans Variable',
    'dm-sans-latin-wght-normal',
    '100 1000',
    'normal',
  ],
  [
    '@fontsource/instrument-serif',
    'Instrument Serif',
    'instrument-serif-latin-400-italic',
    '400',
    'italic',
  ],
]
let css = ''
for (const [folder, family, file, weight, style] of fonts) {
  const uri = await inline('node_modules/' + folder + '/files/' + file + '.woff2', 'font/woff2')
  css +=
    '@font-face{font-family:"' +
    family +
    '";font-weight:' +
    weight +
    ';font-style:' +
    style +
    ';font-display:swap;src:url(' +
    uri +
    ') format("woff2")}'
}
css +=
  ':root{--display:"Manrope Variable", sans-serif;--serif:"Instrument Serif",Georgia,serif;font-family:"DM Sans Variable",sans-serif;font-synthesis:none;background:#050c21;color:white;letter-spacing:-.01em}*{box-sizing:border-box}body,figure,p,h1,h2{margin:0}a,button{color:inherit;text-decoration:none;font:inherit;touch-action:manipulation}button{background:none;border:0;padding:0;cursor:pointer}svg{display:block;flex-shrink:0}:focus-visible{outline:3px solid #6b9bff;outline-offset:3px}'
css += output
  .filter((file) => file.fileName.endsWith('.css'))
  .map((f) => f.source)
  .join('')
const licenses = []
for (const pkg of [
  'react',
  'react-dom',
  'scheduler',
  'fflate',
  'three',
  'lucide-react',
  ...fonts.map((f) => f[0]),
]) {
  licenses.push(pkg + '\n' + (await readFile('node_modules/' + pkg + '/LICENSE', 'utf8')))
}
const notices = licenses.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const icon = await inline('public/marque.svg', 'image/svg+xml')
const csp =
  "default-src 'none'; script-src 'sha256-" +
  hash +
  "'; style-src 'unsafe-inline'; worker-src blob:; img-src data:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'"
const html =
  '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
  csp +
  '"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#050c21"><meta name="referrer" content="no-referrer"><link rel="icon" href="' +
  icon +
  '"><title>Super Orto · Présentation</title><style>' +
  css +
  '</style></head><body><div id="root"><p style="padding:40px">Super Orto · Ouverture de la présentation…</p><noscript>Ouvrez ce fichier dans un navigateur avec JavaScript activé.</noscript></div><template id="licences">' +
  notices +
  '</template><script type="application/json" id="so-assets">' +
  assets +
  '</script><script>' +
  js +
  '</script></body></html>'
await mkdir(dir, { recursive: true })
const saved = path.join(dir, 'super-orto-presentation.html')
await writeFile(saved, html)
await makeKit(dir, html)
console.log(
  'Présentation autonome · ' +
    saved +
    ' · ' +
    (Buffer.byteLength(html) / 1e6).toFixed(1) +
    ' Mo · ' +
    Object.keys(files).length +
    ' médias · ' +
    (js.length / 1000).toFixed(0) +
    ' ko de script',
)
