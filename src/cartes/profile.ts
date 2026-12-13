// In millimetres. Each corner follows a quarter circle. The rolling edge
// has its own normals so that grazing light travels across the thin stock.
export function profile() {
  const vertices: number[] = [],
    triangles: number[] = []
  const corner = 26,
    ring = 4 * (corner + 1),
    radius = 4,
    bevel = 0.37,
    half = 0.68
  function band(angle: number, face = 0) {
    const front = angle < 0 || Object.is(angle, -0) ? -1 : 1
    const z = (half - bevel) * front + bevel * Math.sin(angle)
    const offset = radius - bevel + bevel * Math.cos(angle)
    const start = vertices.length / 7
    for (let i = 0; i < 4; i++) {
      const x = (i === 0 || i === 3 ? 1 : -1) * (42.5 - radius),
        y = (i < 2 ? 1 : -1) * (27.5 - radius)
      for (let j = 0; j <= corner; j++) {
        const a = ((i + j / corner) * Math.PI) / 2
        const u = Math.cos(a),
          v = Math.sin(a)
        vertices.push(
          x + offset * u,
          y + offset * v,
          z,
          u * Math.cos(angle),
          v * Math.cos(angle),
          Math.sin(angle),
          face,
        )
      }
    }
    return start
  }
  for (const s of [-1, 1]) {
    const center = vertices.length / 7
    vertices.push(0, 0, half * s, 0, 0, s, s)
    const start = band((s * Math.PI) / 2, s)
    for (let i = 0; i < ring; i++) {
      const j = (i + 1) % ring
      triangles.push(center, start + (s > 0 ? i : j), start + (s > 0 ? j : i))
    }
  }
  let top = band(Math.PI * 0.5)
  for (let i = 1; i <= 17; i++) {
    const a = i === 9 ? -0 : Math.PI * (0.5 - (i > 9 ? i - 1 : i) / 16)
    const bottom = band(a)
    for (let j = 0; j < ring; j++) {
      const next = (j + 1) % ring
      triangles.push(top + j, bottom + j, top + next, top + next, bottom + j, bottom + next)
    }
    top = bottom
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(triangles) }
}
