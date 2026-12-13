import { MeshoptSimplifier as simplify } from 'three/addons/libs/meshopt_simplifier.module.js'
import { green, ground, light, oak, view } from './geometry.mjs'

// Preserve the character of the baked light, especially the contact shadows.
// Colour variation is compared in gamma space along with the surface normals.
export async function reduce(p, c, source, opaque) {
  await simplify.ready
  const count = p.length / 11
  const attr = new Float32Array(count * 10)
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++) attr[i * 10 + j] = p[i * 11 + 3 + j]
    for (let j = 0; j < 7; j++) attr[i * 10 + 3 + j] = Math.sqrt(Math.max(0, c[i * 7 + j]))
  }
  const floor = [],
    props = [],
    marks = [],
    windows = [],
    triangles = []
  for (let i = 0; i < opaque; i += 3) {
    const j = source[i] * 11,
      m = p[j + 9]
    const path =
      m === view
        ? windows
        : m === light && p[j + 1] > 0.19
          ? marks
          : m === ground || (m === oak && p[j + 1] < 0.002)
            ? floor
            : props
    path.push(source[i], source[i + 1], source[i + 2])
  }
  function contract(group, target, w, a) {
    return simplify.simplifyWithAttributes(
      new Uint32Array(group),
      p,
      11,
      attr,
      10,
      [w, w, w, a, a, a, a, a, a, a * 0.34],
      null,
      target * 3,
      1,
      ['Prune', 'Permissive', 'Sparse'],
    )[0]
  }
  function include(tris) {
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i],
        b = tris[i + 1],
        d = tris[i + 2]
      const x = p[b * 11] - p[a * 11],
        y = p[b * 11 + 1] - p[a * 11 + 1],
        z = p[b * 11 + 2] - p[a * 11 + 2]
      const u = p[d * 11] - p[a * 11],
        v = p[d * 11 + 1] - p[a * 11 + 1],
        w = p[d * 11 + 2] - p[a * 11 + 2]
      const nx = y * w - z * v,
        ny = z * u - x * w,
        nz = x * v - y * u
      // The two closed walls limit the camera to the front octant. Only the
      // leaves are double-sided and some of them are open ruled surfaces.
      if (Math.max(nx, ny, nz) > 0) triangles.push(a, b, d)
      if (p[a * 11 + 9] === green && Math.min(nx, ny, nz) < 0) triangles.push(d, b, a)
    }
  }
  include(marks)
  include(contract(props, 104000, 0.013, 0.051))
  include(contract(floor, 12400, 0.055, 0.46))
  const solid = triangles.length
  // The windows, glass dividers and resin hood use the full shader at all times.
  const indices = new Uint32Array(solid + windows.length + source.length - opaque)
  indices.set(triangles)
  indices.set(windows, solid)
  indices.set(source.subarray(opaque), solid + windows.length)
  // Keep the original spatial coherence of successive vertices for compression.
  const remap = new Uint32Array(count)
  for (const i of indices) remap[i] = 1
  let n = 0
  for (let i = 0; i < count; i++) if (remap[i]) remap[i] = ++n
  const positions = new Float32Array(n * 11),
    colors = new Float32Array(n * 7)
  for (let i = 0; i < count; i++)
    if (remap[i]) {
      const k = remap[i] - 1
      for (let j = 0; j < 11; j++) positions[k * 11 + j] = p[i * 11 + j]
      for (let j = 0; j < 7; j++) colors[k * 7 + j] = c[i * 7 + j]
    }
  for (let i = 0; i < indices.length; i++) indices[i] = remap[indices[i]] - 1
  console.log('Après réduction', n, 'sommets,', indices.length / 3, 'triangles')
  return { positions, colors, indices, n, opaque: solid, windows: indices.length - solid }
}
