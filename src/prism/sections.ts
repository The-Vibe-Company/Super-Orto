import { Earcut } from 'three/src/extras/Earcut.js'
import type { Sculpture } from './sculpture.ts'

export const spacing = 0.2424
export const stride = 8
export type Shell = Pick<Sculpture, 'faces' | 'positions' | 'normals'>
export type Sections = { attributes: Float32Array; indices: Uint32Array; profiles: Float32Array }
type Crossing = { offset: number; adjacent: Crossing[]; done: boolean }

// A dedicated cut of the hero artwork. The ten parallel cuts are clear of
// the original vertices. Each triangle intersects at most one plane.
export function sectionMesh({ positions, normals, faces }: Shell): Sections {
  const points: number[] = [],
    indices: number[] = [],
    profiles: number[] = []
  const count = positions.length / 3,
    layer = new Int8Array(count)
  for (let i = 0; i < count; i++) {
    const a = 3 * i
    layer[i] = Math.round(positions[a + 1] / spacing)
    points.push(
      positions[a],
      positions[a + 1],
      positions[a + 2],
      normals[a],
      normals[a + 1],
      normals[a + 2],
      layer[i],
      0,
    )
  }

  // Weld the intersection once per *original* edge. The two rims and their
  // caps share exact positions but have independent normals and transforms.
  const cut = new Map<number, Crossing>()
  function crossing(i: number, j: number) {
    const lower = layer[i] < layer[j] ? i : j,
      upper = lower === i ? j : i
    const key = lower * count + upper
    const shared = cut.get(key)
    if (shared) return shared
    const lo = layer[lower],
      hi = layer[upper]
    if (hi - lo !== 1) throw Error('Arête de la sculpture hors des plans de coupe')
    const y = (lo + 0.5) * spacing
    const a = lower * stride,
      b = upper * stride
    const t = (y - points[a + 1]) / (points[b + 1] - points[a + 1])
    const between = (k: number) => points[a + k] + (points[b + k] - points[a + k]) * t
    const x = between(0),
      z = between(2),
      nx = between(3),
      ny = between(4),
      nz = between(5)
    const offset = points.length / stride
    points.push(x, y, z, nx, ny, nz, lo, 0, x, y, z, nx, ny, nz, hi, 0)
    points.push(x, y, z, 0, 1, 0, lo, 1, x, y, z, 0, -1, 0, hi, -1)
    const point: Crossing = { offset, adjacent: [], done: false }
    cut.set(key, point)
    return point
  }
  for (let k = 0; k < faces.length; k += 3) {
    let a = faces[k],
      b = faces[k + 1],
      c = faces[k + 2]
    if (layer[a] === layer[b] && layer[b] === layer[c]) {
      indices.push(a, b, c)
      continue
    }
    // Rotate to put the isolated vertex first without changing the winding.
    if (layer[a] === layer[b]) [a, b, c] = [c, a, b]
    else if (layer[c] === layer[a]) [a, b, c] = [b, c, a]
    const u = crossing(a, b),
      v = crossing(a, c)
    u.adjacent.push(v)
    v.adjacent.push(u)
    const side = Number(layer[a] > layer[b]),
      other = 1 - side
    indices.push(
      a,
      u.offset + side,
      v.offset + side,
      b,
      c,
      v.offset + other,
      b,
      v.offset + other,
      u.offset + other,
    )
  }
  const outlines = new Map<number, Outline[]>()
  for (const start of cut.values()) {
    if (start.done) continue
    const loop: number[] = [],
      plane: number[] = []
    let point: Crossing = start,
      prev: Crossing | undefined
    do {
      if (point.done || point.adjacent.length !== 2) throw Error('Contour ouvert dans le cristal')
      point.done = true
      const next: Crossing = point.adjacent[0] === prev ? point.adjacent[1] : point.adjacent[0]
      const a = point.offset * stride
      loop.push(point.offset)
      plane.push(points[a], points[a + 2])
      profiles.push(points[a], points[a + 1], points[a + 2], points[a + 6])
      prev = point
      point = next
    } while (point !== start)
    const level = points[start.offset * stride + 6]
    const paths = outlines.get(level) ?? []
    paths.push({ loop, plane })
    outlines.set(level, paths)
  }
  for (const paths of outlines.values()) closeFaces(paths, indices)
  return {
    attributes: new Float32Array(points),
    indices: new Uint32Array(indices),
    profiles: new Float32Array(profiles),
  }
}

type Outline = { loop: number[]; plane: number[] }

// The two roots cut two separate discs, whereas the grooves between cusps
// leave holes within a single outline. Preserve those holes on both caps.
function contains(outer: Outline, inner: Outline) {
  const [x, z] = inner.plane,
    p = outer.plane
  let inside = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (
      p[i + 1] > z !== p[j + 1] > z &&
      x < p[i] + ((z - p[i + 1]) * (p[j] - p[i])) / (p[j + 1] - p[i + 1])
    )
      inside = !inside
  }
  return inside
}
function closeFaces(paths: Outline[], indices: number[]) {
  const depth = paths.map((p) => paths.filter((o) => o !== p && contains(o, p)).length)
  paths.forEach((outer, i) => {
    if (depth[i] % 2) return
    const loop = outer.loop.slice(),
      plane = outer.plane.slice(),
      holes: number[] = []
    paths.forEach((p, j) => {
      if (depth[j] !== depth[i] + 1 || !contains(outer, p)) return
      holes.push(loop.length)
      loop.push(...p.loop)
      plane.push(...p.plane)
    })
    const cap = Earcut.triangulate(plane, holes)
    if (cap.length !== (loop.length + 2 * holes.length - 2) * 3)
      throw Error('Découpe incomplète du cristal')
    for (let j = 0; j < cap.length; j += 3) {
      const a = loop[cap[j]],
        b = loop[cap[j + 1]],
        c = loop[cap[j + 2]]
      // Positive winding in (x,z) faces down the y axis.
      indices.push(a + 3, b + 3, c + 3, a + 2, c + 2, b + 2)
    }
  })
}
