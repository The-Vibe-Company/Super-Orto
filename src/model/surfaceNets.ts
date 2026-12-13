const mix = (a: number, b: number, t: number) => a + t * (b - a)
// Extract the visible surface of an illustrative volume. The field needs
// two exterior samples on each side so gradients can be interpolated.
export function surfaceNets(
  field: Float32Array,
  width: number,
  height: number,
  depth: number,
  spacing: number,
  origin: number[],
) {
  const lattice = new Uint32Array(field.length)
  const offsets = [1, width, width * height]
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
