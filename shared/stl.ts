// ASCII and little-endian binary STL. Never trust a triangle count before checking the byte length.
import { uploadSize } from './media.ts'
const maxFaces = Math.floor((uploadSize - 84) / 50)
const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
const invalid = () =>
  new Error('Modèle STL vide ou illisible. Choisissez un fichier binaire ou ASCII de 8 Mo maximum.')
function bounded(x: number) {
  if (!Number.isFinite(x) || Math.abs(x) > 1e7) throw invalid()
  return x
}
const decoder = new TextDecoder('utf-8', { fatal: true })
function binaryCount(bytes: Uint8Array) {
  if (bytes.byteLength < 134) return 0
  const count = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true)
  return count > 0 && 84 + count * 50 === bytes.byteLength ? count : 0
}
export function looksLikeStl(bytes: Uint8Array) {
  return !!binaryCount(bytes) || /^\s*solid\s/i.test(new TextDecoder().decode(bytes.subarray(0, 40)))
}
function ascii(bytes: Uint8Array) {
  const text = decoder.decode(bytes).replaceAll('\r', '\n').trim()
  const first = text.indexOf('\n')
  if (first === -1 || first > 1024 || !/^solid(?:\s|$)/i.test(text)) throw invalid()
  let cursor = first
  function token() {
    while (cursor < text.length && text.charCodeAt(cursor) <= 32) cursor++
    const start = cursor
    while (cursor < text.length && text.charCodeAt(cursor) > 32) cursor++
    if (cursor === start || cursor - start > 64) throw invalid()
    return text.slice(start, cursor).toLowerCase()
  }
  function expect(s: string) {
    if (token() !== s) throw invalid()
  }
  function number() {
    const value = token()
    if (!numberPattern.test(value)) throw invalid()
    return bounded(Number(value))
  }
  const result = new Float32Array(Math.min(maxFaces, Math.floor(bytes.byteLength / 65) + 1) * 9)
  let index = 0
  for (;;) {
    const begin = token()
    if (begin === 'endsolid') break
    if (begin !== 'facet' || index + 9 > result.length) throw invalid()
    expect('normal')
    for (let k = 0; k < 3; k++) number()
    expect('outer')
    expect('loop')
    for (let v = 0; v < 3; v++) {
      expect('vertex')
      for (let k = 0; k < 3; k++) result[index++] = number()
    }
    expect('endloop')
    expect('endfacet')
  }
  if (!index || text.length - cursor > 1024 || text.slice(cursor).trim().includes('\n')) throw invalid()
  return result.slice(0, index)
}
export function parseStl(bytes: Uint8Array) {
  if (!bytes.byteLength || bytes.byteLength > uploadSize) throw invalid()
  const count = binaryCount(bytes)
  const result = count ? new Float32Array(count * 9) : ascii(bytes)
  if (count) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    for (let i = 0; i < count; i++) {
      const offset = 84 + i * 50
      for (let n = 0; n < 3; n++) bounded(view.getFloat32(offset + 4 * n, true))
      for (let k = 0; k < 9; k++) result[i * 9 + k] = bounded(view.getFloat32(offset + 12 + 4 * k, true))
    }
  }
  // Recompute normals from the vertices at display time. Require at least one surface.
  for (let i = 0; i < result.length; i += 9) {
    const x = result[i + 3] - result[i],
      y = result[i + 4] - result[i + 1],
      z = result[i + 5] - result[i + 2]
    const a = result[i + 6] - result[i],
      b = result[i + 7] - result[i + 1],
      c = result[i + 8] - result[i + 2]
    if (Math.abs(y * c - z * b) + Math.abs(z * a - x * c) + Math.abs(x * b - y * a) > 1e-14)
      return result
  }
  throw invalid()
}
