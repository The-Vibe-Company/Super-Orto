// Poster frames for the machines that cannot create a WebGL context. Each
// frame is rendered from the closed meshes with the full internal ray pass.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { finishes } from '../shared/crystal.ts'
const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const path = 'public/lamelles'
  await mkdir(path, { recursive: true })
  const page = await browser.newPage()
  await page.goto('http://127.0.0.1:5179/api/health')
  await page.evaluate(async () => {
    const { prism, initial } = await import('/src/prism/draw.ts')
    const { sculpture } = await import('/src/prism/sculpture.ts')
    const { sectionMesh } = await import('/src/prism/sections.ts')
    const { lights } = await import('/src/prism/cuts.ts')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1664
    const model = sculpture()
    const render = prism(canvas, model)
    if (!render) throw Error('WebGL 2 requis')
    const cut = lights(render.gl, sectionMesh(model), model.size)
    window.shot = async (finish, opening) => {
      if (finish === 3) await render.cosmos()
      cut.amount = opening / 100
      render.render({ ...initial, finish }, false, undefined, cut.draw)
      if (render.gl.getError() !== 0) throw Error('Rendu incomplet de la sculpture')
      return canvas.toDataURL().split(',')[1]
    }
  })
  let bytes = 0
  for (const [finish, label] of finishes.entries()) {
    if (process.argv[2] && label !== process.argv[2]) continue
    for (let opening = 100; opening >= 10; opening -= 10) {
      const encoded = await page.evaluate(([i, k]) => window.shot(i, k), [finish, opening])
      const target = path + '/' + label + '-' + opening + '.webp'
      const image = sharp(Buffer.from(encoded, 'base64'))
      const info = await image
        .resize(opening === 100 ? 1160 : 830)
        .webp({ effort: 5, quality: finish === 2 ? 90 : 86, alphaQuality: 94 })
        .toFile(target)
      bytes += info.size
      console.log(target, info.size)
    }
  }
  console.log('Total', bytes)
} finally {
  await browser.close()
}
