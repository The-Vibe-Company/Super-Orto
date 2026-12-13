// An original miniature sculpture in arbitrary units. The same signed field is used
// to polygonise the outside and to trace reflected rays inside the crystal.
const mix = (a: number, b: number, t: number) => a + t * (b - a)
const saturate = (x: number) => Math.min(1, Math.max(0, x))
function melt(a: number, b: number, radius: number) {
  const overlap = Math.max(radius - Math.abs(a - b), 0)
  return Math.min(a, b) - (overlap * overlap) / (4 * radius)
}
function lobe(x: number, y: number, z: number, w: number, h: number, d: number) {
  return (Math.sqrt((x * x) / (w * w) + (y * y) / (h * h) + (z * z) / (d * d)) - 1) * Math.min(w, h, d)
}

function root(x: number, y: number, z: number, s: number) {
  const t = saturate((0.2 - y) * 0.68)
  const bend = t * t * (3.3 - 2.23 * t) - 0.053 * Math.sin(4.5 * t)
  const center = 0.406 + (s > 0 ? 0.118 : 0.166) * bend
  const side = x - center * s + (s > 0 ? 0.158 : 0.012) * t ** 5 + 0.033 * t
  const long = y + (s > 0 ? 0.506 : 0.455)
  const thick = 1 - 0.52 * t + 0.083 * Math.sin(t * 5.3)
  const back = z + (s > 0 ? 0.09 : -0.113) * t - 0.035
  const length = s > 0 ? 0.823 : 0.812
  const waist = 0.791 + 0.24 * Math.abs(back)
  const radius = 0.524 * thick
  const dx = side / (radius * waist)
  const dz = back / (radius * 1.35)
  const dy = long / length
  return (Math.sqrt(dx * dx + dz * dz + dy ** 6) - 1) * radius
}

function sculpt(x: number, y: number, z: number) {
  const shoulders = 1 - 0.181 * saturate(0.7 - y) + 0.026 * z
  const cheek = x + 0.084 * (0.51 - y) - 0.033 * z
  const front = z + 0.025 * x + 0.015 - 0.042 * y
  const u = Math.abs(cheek) / (0.987 * shoulders)
  const v = Math.abs(front) / (0.827 * shoulders)
  const h = Math.abs(y - 0.537) / 0.59
  const side = u * u * u + v * v * v
  let body = (Math.sqrt(Math.sqrt(side * Math.sqrt(side) + h * h * h * h)) - 1) * 0.63
  body = melt(body, lobe(cheek + 0.449, y - 0.77, front - 0.33, 0.489, 0.501, 0.467), 0.19)
  body = melt(body, lobe(cheek - 0.455, y - 0.803, front - 0.32, 0.47, 0.453, 0.472), 0.165)
  body = melt(body, lobe(cheek + 0.419, y - 0.77, front + 0.37, 0.476, 0.493, 0.437), 0.155)
  body = melt(body, lobe(cheek - 0.452, y - 0.783, front + 0.344, 0.466, 0.525, 0.452), 0.155)
  const roots = melt(root(x, y, z, -1), root(x, y, z, 1), 0.172)
  const d = melt(body, roots, 0.335)
  if (Math.abs(d) > 0.17) return d
  const t = saturate((y + 0.35) * 1.12) * saturate((0.17 - Math.abs(d)) * 12)
  const a = cheek + 0.1 * Math.sin(y * 3.1 + front) - 0.02
  const b = front + 0.053 * Math.sin(x * 5.9 - y)
  const grooves =
    0.043 * Math.exp(-a * a * 64) * saturate((y - 0.17) * 1.37) +
    0.04 * Math.exp(-b * b * 72) * saturate((y - 0.48) * 1.45)
  return (
    d +
    t *
      (grooves +
        0.0095 * Math.sin(cheek * 9.4 - y * 2.7 + 0.4) * Math.cos(front * 8 - 2.6 * y) +
        0.0065 * Math.sin(front * 6.6 - y * 6.1) * Math.sin(cheek * 6.3 + y * 3.4))
  )
}

export type Sculpture = ReturnType<typeof sculpture>
export function sculpture(shape = sculpt) {
  const width = 90,
    height = 116,
    depth = 76,
    spacing = 0.026
  const count = width * height * depth
  const field = new Float32Array(count)
  const lattice = new Uint32Array(count)
  const offsets = [1, width, width * height]
  const origin = [width, height, depth].map((n) => (-(n - 1) * spacing) / 2)
  let index = 0
  for (let z = 0; z < depth; z++)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        field[index++] = shape(origin[0] + x * spacing, origin[1] + y * spacing, origin[2] + z * spacing)
  // Surface nets. Each cut cell contributes a single shared vertex and
  // a smooth normal interpolated between the gradients on its cut edges.
  const positions: number[] = [],
    normals: number[] = [],
    faces: number[] = []
  const edges: number[][] = []
  const corners = [
    0,
    1,
    width,
    width + 1,
    width * height,
    width * height + 1,
    width * height + width,
    width * height + width + 1,
  ]
  for (let axis = 0; axis < 3; axis++) {
    for (let c = 0; c < 8; c++) {
      if ((c & (1 << axis)) === 0) edges.push([axis, c, corners[c], corners[c + (1 << axis)]])
    }
  }
  for (let z = 1; z < depth - 2; z++) {
    for (let y = 1; y < height - 2; y++) {
      for (let x = 1; x < width - 2; x++) {
        const i = x + y * width + z * width * height
        const inside = field[i] < 0
        let hit = false
        for (let j = 1; j < 8; j++) {
          if (field[i + corners[j]] < 0 !== inside) {
            hit = true
            break
          }
        }
        if (!hit) continue
        let px = 0,
          py = 0,
          pz = 0,
          nx = 0,
          ny = 0,
          nz = 0,
          hits = 0
        for (const [axis, c, ia, ib] of edges) {
          const a = i + ia,
            b = i + ib
          if (field[a] < 0 === field[b] < 0) continue
          const t = field[a] / (field[a] - field[b])
          hits++
          px += axis === 0 ? t : c & 1
          py += axis === 1 ? t : (c >> 1) & 1
          pz += axis === 2 ? t : (c >> 2) & 1
          nx += mix(field[a + 1] - field[a - 1], field[b + 1] - field[b - 1], t)
          ny += mix(field[a + width] - field[a - width], field[b + width] - field[b - width], t)
          nz += mix(
            field[a + width * height] - field[a - width * height],
            field[b + width * height] - field[b - width * height],
            t,
          )
        }
        const u = positions.length / 3
        lattice[i] = u
        positions.push(
          origin[0] + (x + px / hits) * spacing,
          origin[1] + (y + py / hits) * spacing,
          origin[2] + (z + pz / hits) * spacing,
        )
        const r = Math.hypot(nx, ny, nz)
        normals.push(nx / r, ny / r, nz / r)
        for (let axis = 0; axis < 3; axis++) {
          if (field[i + offsets[axis]] < 0 === inside) continue
          const j = offsets[(axis + 1) % 3],
            k = offsets[(axis + 2) % 3]
          const v = lattice[i - j],
            w = lattice[i - j - k],
            q = lattice[i - k]
          if (inside) faces.push(u, v, w, u, w, q)
          else faces.push(u, q, w, u, w, v)
        }
      }
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    faces: new Uint32Array(faces),
    field,
    volume: [width, height, depth],
    size: [width * spacing, height * spacing, depth * spacing],
  }
}
