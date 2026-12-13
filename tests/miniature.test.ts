import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { miniatureLinks, miniatureAddress } from '../src/maquette/miniature.ts'

const { validateBytes } = createRequire(import.meta.url)('gltf-validator') as {
  validateBytes: (
    b: Uint8Array,
  ) => Promise<{
    issues: { numErrors: number; numWarnings: number; messages: unknown[] }
    info: { totalTriangleCount: number }
  }>
}

for (const variant of ['jour', 'soir']) {
  const links = miniatureLinks('https://cabinet.example', variant === 'soir')
  test('La maquette ' + variant + ' est un GLB autonome conforme à l’échelle de 36 cm', async () => {
    const bytes = readFileSync('public' + links.glb)
    assert.ok(bytes.length < 9_000_000)
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
    assert.equal(bytes.readUInt32LE(8), bytes.length)
    const { issues, info } = await validateBytes(bytes)
    assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages.slice(0, 3)))
    assert.ok(info.totalTriangleCount > 80000 && info.totalTriangleCount <= 100000)
    const data = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
    assert.ok(!data.extensionsRequired)
    assert.ok(data.materials.length <= 10)
    for (const img of data.images) {
      assert.equal(img.uri, undefined)
      assert.equal(img.mimeType, 'image/jpeg')
    }
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity]
    for (const mesh of data.meshes)
      for (const primitive of mesh.primitives) {
        assert.ok(!('COLOR_0' in primitive.attributes))
        const pos = data.accessors[primitive.attributes.POSITION]
        for (let j = 0; j < 3; j++) {
          min[j] = Math.min(min[j], pos.min[j])
          max[j] = Math.max(max[j], pos.max[j])
        }
      }
    assert.equal(min[1], 0)
    assert.deepEqual(
      min.map((v, i) => Math.round((max[i] - v) * 1000)),
      [360, 112, 271],
    )
  })
  test(
    'L’archive Apple ' + variant + ' réunit la couche binaire et les textures alignées sur 64 octets',
    () => {
      const bytes = readFileSync('public' + links.usdz)
      assert.ok(bytes.length < 9_000_000)
      let offset = 0
      const names = []
      while (bytes.readUInt32LE(offset) === 0x04034b50) {
        const length = bytes.readUInt16LE(offset + 26)
        const name = bytes.toString('utf8', offset + 30, offset + 30 + length)
        const start = offset + 30 + length + bytes.readUInt16LE(offset + 28)
        assert.equal(start % 64, 0)
        assert.equal(bytes.readUInt16LE(offset + 8), 0)
        if (!offset) assert.equal(bytes.toString('ascii', start, start + 8), 'PXR-USDC')
        else assert.equal(bytes.readUInt16BE(start), 0xffd8)
        names.push(name)
        offset = start + bytes.readUInt32LE(offset + 18)
      }
      assert.equal(bytes.readUInt32LE(offset), 0x02014b50)
      assert.deepEqual(names, [
        'azur-' + variant + '.usdc',
        ...['shell', 'props', 'lamps', 'sea'].map((s) => variant + '-' + s + '.jpg'),
      ])
    },
  )
}
test('Le lien du lecteur ne transporte que le nom public et le choix de lumière', () => {
  const base = 'https://cabinet.example'
  for (const [evening, path] of [
    [false, '/miniature'],
    [true, '/miniature?heure=soir'],
  ] as const) {
    const links = miniatureLinks(base, evening)
    assert.equal(links.share, base + path)
    const intent = new URL(links.android)
    assert.equal(intent.hostname, 'arvr.google.com')
    assert.equal(intent.searchParams.get('file'), base + links.glb)
    assert.equal(intent.searchParams.get('mode'), 'ar_preferred')
    const fallback = intent.hash.split('S.browser_fallback_url=')[1].split(';')[0]
    assert.equal(decodeURIComponent(fallback), base + miniatureAddress(evening, true))
  }
})
