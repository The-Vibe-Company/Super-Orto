import { readFileSync, writeFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { reduce } from './reduce.mjs'
export async function pack(raw, lit, model, standalone = false) {
  const file = readFileSync(raw),
    lightFile = readFileSync(lit)
  const [count, plain, glass] = new Uint32Array(file.buffer, file.byteOffset, 4)
  const points = new Float32Array(file.buffer, file.byteOffset + 16, count * 11)
  const light = new Float32Array(lightFile.buffer, lightFile.byteOffset, count * 7)
  const triangles = new Uint32Array(file.buffer, file.byteOffset + 16 + count * 44, plain + glass)
  // An isolated chair can be seen from all angles, including the back.
  const { n, opaque, windows, positions, indices, colors } = standalone
    ? { n: count, opaque: plain, windows: glass, positions: points, indices: triangles, colors: light }
    : await reduce(points, light, triangles, plain)
  const stream = new Uint8Array(16 + n * 18 + indices.length * 5)
  const view = new DataView(stream.buffer)
  view.setUint32(0, 0x53555033)
  for (const [i, count] of [n, opaque, windows].entries()) view.setUint32(4 + i * 4, count, true)
  const encode = (value, scale = 190) =>
    Math.round(Math.max(0, Math.min(255, scale * Math.sqrt(Math.max(0, value)))))
  // Separate byte planes and encode local differences. Only one short index delta per corner.
  for (let i = 0; i < n; i++) {
    const put = (plane, value) => {
      stream[16 + plane * n + i] = value
    }
    for (let k = 0; k < 3; k++) {
      const v = Math.round(positions[11 * i + k] * 4096)
      if (v < -32768 || v > 32767 || !Number.isFinite(v)) throw Error('Coordonnée hors du volume ' + v)
      put(k * 2, v & 255)
      put(k * 2 + 1, (v >> 8) & 255)
      put(6 + k, Math.round(positions[11 * i + k + 3] * 127))
      put(12 + k, encode(colors[i * 7 + k]))
      put(15 + k, encode(colors[i * 7 + k + 3]))
    }
    put(9, positions[i * 11 + 9])
    put(10, positions[i * 11 + 10])
    put(11, encode(colors[i * 7 + 6], 255))
  }
  for (let plane = 0; plane < 18; plane++) {
    const offset = 16 + plane * n
    if (plane === 9 || plane === 10) continue
    for (let t = offset + n - 1; t > offset; t--) stream[t] -= stream[t - 1]
  }
  let cursor = 16 + n * 18,
    prev = 0
  for (const index of indices) {
    let j = index - prev
    prev = index
    let value = ((j << 1) ^ (j >> 31)) >>> 0
    while (value >= 128) {
      stream[cursor++] = (value & 127) | 128
      value >>>= 7
    }
    stream[cursor++] = value
  }
  const data = deflateRawSync(stream.subarray(0, cursor), { level: 9 })
  writeFileSync(model, data)
  console.log('Scène', data.byteLength, 'octets')
}
