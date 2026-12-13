// Re-render the home page's three stills and the signature directly from its WebGL sculpture.
// The source modules are served by the local Vite development server.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5179/api/health')
  const images = await page.evaluate(async () => {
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
    const images = [0, 1, 2].map((finish) => {
      render.render({ ...initial, finish })
      return still()
    })
    render.dispose()
    const smile = (x, y, z) => {
      const tube = (radius, height) => {
        const side = Math.sqrt(x * x + Math.min(y - height, 0) ** 2) - radius
        const rise = Math.max(y - height, 0)
        return Math.sqrt(side * side + z * z + rise * rise) - 0.143
      }
      return Math.min(tube(0.925, 0.416), tube(0.476, 0.56))
    }
    const emblem = prism(canvas, sculpture(smile), false)
    emblem.render({ ...initial, angles: { x: 0.16, y: -0.39, z: -0.28 }, zoom: 1.415 })
    images.push(still())
    emblem.dispose()
    return images
  })
  for (const [index, name] of ['cristal', 'nacre', 'empreinte', 'sourire'].entries()) {
    const image = sharp(Buffer.from(images[index], 'base64'))
    const sizes = name === 'cristal' ? [1280, 790] : [name === 'sourire' ? 1024 : 1280]
    for (const size of sizes) {
      const asset = name + (size === 790 ? '-mini' : '')
      const output = await image
        .clone()
        .resize(size)
        .webp({ quality: name === 'empreinte' ? 91 : 88, alphaQuality: 94, effort: 6 })
        .toFile('public/' + asset + '.webp')
      console.log(asset, output.size)
    }
  }
} finally {
  await browser.close()
}
