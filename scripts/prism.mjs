// Re-render the home page stills and the signature directly from its WebGL sculpture.
// The source modules are served by the local Vite development server.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
import { finishes } from '../shared/crystal.ts'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5179/api/health')
  const choices = finishes
    .map((name, finish) => ({ name, finish }))
    .filter(({ name }) => !process.argv[2] || name === process.argv[2])
  if (!choices.length) throw Error('Matière inconnue')
  const images = await page.evaluate(async (choices) => {
    const { prism, initial } = await import('/src/prism/draw.ts')
    const { sculpture } = await import('/src/prism/sculpture.ts')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 2048
    function still() {
      const gl = canvas.getContext('webgl2')
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Rendu incomplet de la sculpture')
      return canvas.toDataURL().split(',')[1]
    }
    const render = prism(canvas, sculpture())
    if (!render) throw new Error('WebGL 2 requis')
    const images = []
    for (const { finish } of choices) {
      if (finish === 3) await render.cosmos()
      render.render({ ...initial, finish, previous: finish })
      images.push(still())
    }
    render.dispose()
    const { smile, signatureVolume, signaturePose } = await import('/src/prism/smile.ts')
    const emblem = prism(canvas, sculpture(smile, signatureVolume), false)
    for (const { finish } of choices) {
      if (finish === 3) await emblem.cosmos()
      emblem.render({ ...initial, ...signaturePose, finish, previous: finish })
      images.push(still())
    }
    emblem.dispose()
    return images
  }, choices)
  for (const [index, name] of [
    ...choices.map(({ name }) => name),
    ...choices.map(({ name, finish }) => (finish === 0 ? 'sourire' : 'sourire-' + name)),
  ].entries()) {
    const image = sharp(Buffer.from(images[index], 'base64'))
    const sizes =
      name === 'cristal' || name === 'nebuleuse'
        ? [1280, 790]
        : [name.startsWith('sourire') ? 1024 : 1280]
    for (const size of sizes) {
      const asset = name + (size === 790 ? '-mini' : '')
      const output = await image
        .clone()
        .resize(size)
        .webp({ quality: name.endsWith('empreinte') ? 91 : 88, alphaQuality: 94, effort: 6 })
        .toFile('public/' + asset + '.webp')
      console.log(asset, output.size)
    }
  }
} finally {
  await browser.close()
}
