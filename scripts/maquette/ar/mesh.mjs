// The same authored surface and precomputed direct/bounce lights as the web tour.
// The native viewers need ordinary UVs rather than custom shader attributes.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MeshoptSimplifier as simplifier } from 'meshoptimizer'
import { unpack } from '../../../src/maquette/unpack.ts'

const { attributes: bytes, indices } = unpack(readFileSync('src/maquette/azur.pack'))
const stream = new DataView(bytes.buffer)
const count = bytes.length / 18
const xyz = new Float32Array(count * 3)
const colour = new Float32Array(count * 10)
for (let i = 0; i < count; i++) {
  for (let j = 0; j < 3; j++) {
    xyz[i * 3 + j] = stream.getInt16(18 * i + 2 * j, true) / 4096
    colour[i * 10 + j] = stream.getInt8(18 * i + 6 + j) / 127
    colour[i * 10 + 3 + j] = bytes[18 * i + 12 + j] / 190
    colour[i * 10 + 6 + j] = bytes[18 * i + 15 + j] / 190
  }
  colour[i * 10 + 9] = bytes[18 * i + 9]
}
await simplifier.ready
const [faces, error] = simplifier.simplifyWithAttributes(
  indices,
  xyz,
  3,
  colour,
  10,
  [0.06, 0.06, 0.06, 0.04, 0.04, 0.04, 0.035, 0.035, 0.035, 1],
  null,
  94000 * 3,
  0.003,
  ['Regularize'],
)
if (faces.length > 300000 || error > 0.003) throw Error('Maquette mobile trop détaillée ou déformée')
for (const [name, data] of Object.entries({ faces, xyz, colour }))
  writeFileSync(join(process.argv[2], name + '.bin'), data)
console.log(faces.length / 3, 'triangles, erreur', error.toFixed(5))
