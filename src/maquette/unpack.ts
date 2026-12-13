import { inflateSync } from 'fflate'
export type PavilionMesh = {
  attributes: Uint8Array<ArrayBuffer>
  indices: Uint32Array<ArrayBuffer>
  opaque: number
}
const invalid = () => new Error('La maquette est incomplète.')
export function unpack(bytes: Uint8Array): PavilionMesh {
  const data = inflateSync(bytes)
  if (data.byteLength < 16) throw invalid()
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const count = view.getUint32(4, true),
    opaque = view.getUint32(8, true),
    glass = view.getUint32(12, true)
  let pos = 16 + count * 18
  if (
    view.getUint32(0) !== 0x53555033 ||
    pos + opaque + glass > data.length ||
    !count ||
    opaque % 3 ||
    glass % 3
  )
    throw invalid()
  const attributes = new Uint8Array(count * 18),
    indices = new Uint32Array(opaque + glass)
  for (let plane = 0; plane < 18; plane++) {
    const offset = 16 + plane * count
    const difference = plane !== 9 && plane !== 10
    let prior = 0
    for (let i = 0; i < count; i++) {
      if (difference) prior += data[offset + i]
      else prior = data[offset + i]
      attributes[i * 18 + plane] = prior
    }
  }
  let previous = 0
  for (let i = 0; i < indices.length; i++) {
    let shift = 0,
      value = 0,
      byte = 0
    do {
      if (pos >= data.length || shift >= 32) throw invalid()
      byte = data[pos++]
      value |= (byte & 127) << shift
      shift += 7
    } while (byte >= 128)
    previous += (value >>> 1) ^ -(value & 1)
    if (previous < 0 || previous >= count) throw invalid()
    indices[i] = previous
  }
  if (pos !== data.length) throw invalid()
  return { attributes, indices, opaque }
}
