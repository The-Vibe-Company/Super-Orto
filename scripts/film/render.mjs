// Offline frame renderer. Bundle just the drawn scenes and map their assets to local files.
// No live application, remote URLs, personal data or real session during rendering.
import { build } from 'vite'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
const args = process.argv.slice(2)
const short = args.includes('extrait')
const folder = short ? 'tmp/film/extrait/' : 'tmp/film/'
const portrait = args.includes('portrait')
const name = portrait ? 'vertical' : 'horizontal'
const final = args.includes('rendu')
const seconds = args.filter((a) => Number.isFinite(Number(a))).map(Number)
const quality = final || args.includes('hd') ? 1 : 0.5
const directory = folder + name + (final ? '' : '-essai') + '/'
await mkdir(directory, { recursive: true })
const compound = await build({
  configFile: false,
  publicDir: false,
  resolve: { alias: [{ find: /(\.worker\.ts)\?worker$/, replacement: '$1?worker&inline' }] },
  logLevel: 'error',
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: {
      name: 'Film',
      entry: resolve(short ? 'scripts/film/orbit.mjs' : 'scripts/film/stage.mjs'),
      formats: ['iife'],
    },
  },
})
const { code } = [compound]
  .flat()
  .flatMap((out) => out.output)
  .find((a) => a.type === 'chunk')
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
    '--disable-background-timer-throttling',
  ],
})
try {
  const page = await browser.newPage({ locale: 'fr-FR', viewport: { width: 520, height: 390 } })
  page.on('console', (e) => {
    if (['warning', 'error'].includes(e.type()) && !e.text().includes('GPU stall'))
      console.log(e.text().slice(-270))
  })
  page.on('pageerror', (e) => console.log(e.message))
  const fonts = {
    book: '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2',
    sans: '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
    display: '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
  }
  await page.route('**/*', (route) => {
    const file = new URL(route.request().url()).pathname.slice(1)
    if (!file)
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8>' })
    if (short && file === 'azur.pack')
      return route.fulfill({ path: 'src/maquette/azur.pack', contentType: 'application/octet-stream' })
    if (file in fonts)
      return route.fulfill({ path: 'node_modules/' + fonts[file], contentType: 'font/woff2' })
    if (!/^(?:visite\/)?[a-z-]+\.webp$/.test(file)) return route.abort()
    return route.fulfill({ path: (file.startsWith('famille-') ? folder : 'public/') + file })
  })
  await page.goto('https://studio.invalid/')
  await page.addScriptTag({ content: code })
  await page.evaluate(
    async (opts) => {
      window.movie = await window.Film.create(opts)
    },
    { portrait, ratio: quality },
  )
  const start = performance.now()
  const frames = final
    ? Array.from({ length: short ? 480 : 960 }, (_, i) => i).filter(
        (i) => !seconds.length || seconds.includes(Math.floor(i / (short ? 30 : 120))),
      )
    : seconds.length
      ? seconds.map((t) => Math.round(t * 30))
      : short
        ? [42, 111, 190, 260, 337, 400, 455]
        : Array.from({ length: 8 }, (_, i) => i * 120 + 73)
  let count = 0
  for (const i of frames) {
    const output = directory + String(i).padStart(4, '0') + '.jpg'
    if (!Number.isInteger(i) || i < 0 || i >= (short ? 480 : 960)) throw Error('Image hors séquence')
    if (final && args.includes('suite') && existsSync(output)) continue
    const frame = await page.evaluate((i) => window.movie(i / 30), i)
    await writeFile(output, Buffer.from(frame, 'base64'))
    count++
    if (count === 1 || count % 90 === 0 || count === frames.length)
      console.log(name, i, '·', Math.round(performance.now() - start) / 1000 + 's')
  }
} finally {
  await browser.close()
}
