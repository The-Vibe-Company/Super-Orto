import { illustration } from '../model/arcade.ts'
import { sculpture } from '../prism/sculpture.ts'
import { smile } from '../prism/smile.ts'
import type { Mesh } from 'three'

type Shell = {
  positions: ArrayLike<number>
  faces: ArrayLike<number>
  normals: ArrayLike<number>
}
export const stars = 98304

function crowns(): Shell {
  const drawing = illustration()
  drawing.updateMatrixWorld(true)
  const positions: number[] = [],
    normals: number[] = [],
    faces: number[] = []
  for (const item of drawing.children) {
    const piece = item as Mesh
    const geometry = piece.geometry
    if (piece.userData.tooth) {
      geometry.applyMatrix4(piece.matrixWorld)
      geometry.translate(0, -3.3, -1.7)
      const offset = positions.length / 3
      for (const point of geometry.getAttribute('position').array) positions.push(point)
      for (const n of geometry.getAttribute('normal').array) normals.push(n)
      for (const index of geometry.index!.array) faces.push(index + offset)
    }
    geometry.dispose()
    if (!Array.isArray(piece.material)) piece.material.dispose()
  }
  return { positions, normals, faces }
}

// Interleave ten bits per coordinate (Morton order). Nearby samples from
// different pieces tend to travel together, even across changes of topology.
function spread(value: number) {
  let x = Math.max(0, Math.min(1023, Math.floor(value * 288 + 512)))
  x = (x | (x << 16)) & 0x30000ff
  x = (x | (x << 8)) & 0x300f00f
  x = (x | (x << 4)) & 0x30c30c3
  return (x | (x << 2)) & 0x9249249
}

function grains(shape: Shell, count: number, scale: number, x: number, y: number, z: number) {
  const { positions: p, normals: n, faces: f } = shape
  const area = new Float64Array(f.length / 3)
  let sum = 0
  for (let j = 0; j < f.length; j += 3) {
    const a = 3 * f[j],
      b = 3 * f[j + 1],
      c = 3 * f[j + 2]
    const u = p[b] - p[a],
      v = p[b + 1] - p[a + 1],
      w = p[b + 2] - p[a + 2]
    const r = p[c] - p[a],
      s = p[c + 1] - p[a + 1],
      t = p[c + 2] - p[a + 2]
    sum += Math.hypot(v * t - w * s, w * r - u * t, u * s - v * r)
    area[j / 3] = sum
  }
  const points = new Float32Array(count * 6)
  const order = new Float64Array(count)
  const cx = Math.cos(x),
    sx = Math.sin(x),
    cy = Math.cos(y),
    sy = Math.sin(y),
    cz = Math.cos(z),
    sz = Math.sin(z)
  function turn(i: number, a: number, b: number, c: number, ratio: number) {
    const l = cy * a + sy * c,
      m = cy * c - sy * a,
      h = cx * b - sx * m
    points[i] = ratio * (cz * l - sz * h)
    points[i + 1] = ratio * (sz * l + cz * h)
    points[i + 2] = ratio * (sx * b + cx * m)
  }
  let face = 0
  for (let i = 0; i < count; i++) {
    const at = ((i + 0.5) * sum) / count
    while (face < area.length - 1 && area[face] < at) face++
    const a = 3 * f[face * 3],
      b = 3 * f[face * 3 + 1],
      c = 3 * f[face * 3 + 2]
    let u = (0.5 + (i + 1) * 0.7548776662466927) % 1
    let v = (0.5 + (i + 1) * 0.5698402909980532) % 1
    if (u + v > 1) {
      u = 1 - u
      v = 1 - v
    }
    const w = 1 - u - v,
      j = i * 6
    turn(
      j,
      u * p[a] + v * p[b] + w * p[c],
      u * p[a + 1] + v * p[b + 1] + w * p[c + 1],
      u * p[a + 2] + v * p[b + 2] + w * p[c + 2],
      scale,
    )
    const nx = u * n[a] + v * n[b] + w * n[c]
    const ny = u * n[a + 1] + v * n[b + 1] + w * n[c + 1]
    const nz = u * n[a + 2] + v * n[b + 2] + w * n[c + 2]
    turn(j + 3, nx, ny, nz, 1 / Math.max(1e-8, Math.hypot(nx, ny, nz)))
    const key = spread(points[j]) | (spread(points[j + 1]) << 1) | (spread(points[j + 2]) << 2)
    order[i] = key * count + i
  }
  order.sort()
  const sorted = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) {
    // The stride is coprime to every supported sample count. Rendering just
    // a prefix on a small device still covers the entire geometry.
    const j = (order[(i * 7919) % count] % count) * 6
    for (let k = 0; k < 6; k++) sorted[6 * i + k] = points[j + k]
  }
  return sorted
}
export function collection(count = stars) {
  return [
    grains(sculpture(), count, 1, 0.28, -0.35, -0.28),
    grains(crowns(), count, 0.047, 0.92, -0.22, 0.075),
    grains(sculpture(smile), count, 1.34, 0.12, 0.19, 0.015),
  ]
}
