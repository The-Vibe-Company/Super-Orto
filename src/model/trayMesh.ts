import { surfaceNets } from './surfaceNets.ts'
import type { decorativeRelief } from './arcade.ts'

type Pattern = ReturnType<typeof decorativeRelief>
const width = 196,
  height = 47,
  depth = 164,
  spacing = 0.36
const origin = [-35, -2.7, -26]

// Project the fixed decorative relief into a height map. Only the outside
// silhouette is needed for the stylised transparent layer in the viewer.
function projection({ shells, indices }: Pattern) {
  const map = new Float32Array(width * depth).fill(-10)
  for (const { points: p } of shells) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3,
        b = indices[i + 1] * 3,
        c = indices[i + 2] * 3
      const x0 = (p[a] - origin[0]) / spacing,
        z0 = (p[a + 2] - origin[2]) / spacing
      const bx = (p[b] - p[a]) / spacing,
        bz = (p[b + 2] - p[a + 2]) / spacing
      const cx = (p[c] - p[a]) / spacing,
        cz = (p[c + 2] - p[a + 2]) / spacing
      const denom = bx * cz - bz * cx
      if (Math.abs(denom) < 1e-8) continue
      const left = Math.ceil(x0 + Math.min(0, bx, cx)),
        right = Math.floor(x0 + Math.max(0, bx, cx))
      const top = Math.ceil(z0 + Math.min(0, bz, cz)),
        bottom = Math.floor(z0 + Math.max(0, bz, cz))
      for (let z = top; z <= bottom; z++) {
        for (let x = left; x <= right; x++) {
          const u = ((x - x0) * cz - (z - z0) * cx) / denom
          const v = ((z - z0) * bx - (x - x0) * bz) / denom
          if (u < 0 || v < 0 || u + v > 1) continue
          const j = x + z * width
          map[j] = Math.max(map[j], (1 - u - v) * p[a + 1] + u * p[b + 1] + v * p[c + 1])
        }
      }
    }
  }
  return map
}
function glossLine(points: Float32Array, pattern: Pattern) {
  const edge = new Float32Array(points.length / 3)
  const parts = pattern.shells.map((t) => ({ ...t, c: Math.cos(t.twist), s: Math.sin(t.twist) }))
  for (let i = 0; i < edge.length; i++) {
    let closest = 10
    for (const t of parts) {
      const x = points[i * 3] - t.x,
        z = points[i * 3 + 2] - t.z
      const u = (2 * (t.c * x - t.s * z)) / t.width,
        v = (t.s * x + t.c * z) / t.depth
      closest = Math.min(closest, u * u + v * v)
    }
    const scallop = Math.max(0, Math.min(1.05, closest - 0.18))
    edge[i] = points[3 * i + 1] - (1.14 + scallop * scallop * 0.9)
  }
  return edge
}

export function trayMesh(pattern: Pattern) {
  const map = projection(pattern)
  const slice = width * height
  let field = new Float32Array(slice * depth)
  let temp = new Float32Array(field.length)
  for (let z = 0; z < depth; z++)
    for (let y = 4; y < height; y++)
      for (let x = 0; x < width; x++)
        field[x + y * width + z * slice] = Math.min(
          1,
          Math.max(0, (map[x + z * width] - origin[1]) / spacing - y + 0.5),
        )
  for (let k = 0; k < 3; k++) {
    for (const d of [1, width, slice]) {
      for (let i = d; i < field.length - d; i++)
        temp[i] = 0.25 * (field[i - d] + 2 * field[i] + field[i + d])
      const swap = field
      field = temp
      temp = swap
    }
  }
  for (let i = 0; i < field.length; i++) field[i] = 0.15 - field[i]
  const { positions, normals, faces } = surfaceNets(field, width, height, depth, spacing, origin)
  return { positions, normals, faces, edge: glossLine(positions, pattern) }
}
