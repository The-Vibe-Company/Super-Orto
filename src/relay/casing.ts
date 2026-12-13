// The glass is 252 × 516 CSS pixels. All parts, including the side switches, are
// built in that coordinate system. Positive Y points down, toward the microphone.
type Point = [number, number, number]
type Surface = (x: number, y: number, z: number) => Point
const plane: Surface = (x, y, z) => [x, y, z]
const rear: Surface = (x, y, z) => [x, y, -z]

export function phoneMesh() {
  const vertices: number[] = []
  const indices: number[] = []
  // Build a machined piece from rounded-rectangle sections. Every bevel has its
  // own normal so the moving strip lights also appear along sub-pixel edges.
  function piece(
    centre: Point,
    width: number,
    height: number,
    radius: number,
    material: number,
    basis: Surface = plane,
    steps = 14,
  ) {
    const [cx, cy, cz] = centre
    const spine: { x: number; y: number; dx: number; dy: number }[] = []
    for (let quarter = 0; quarter < 4; quarter++) {
      const x = (quarter < 2 ? 1 : -1) * (width / 2 - radius)
      const y = (quarter === 0 || quarter === 3 ? -1 : 1) * (height / 2 - radius)
      for (let i = 0; i <= steps; i++) {
        const a = ((quarter - 1 + i / steps) * Math.PI) / 2
        spine.push({ x, y, dx: Math.cos(a), dy: Math.sin(a) })
      }
    }
    function vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
      const [u, v, w] = basis(x, y, z)
      vertices.push(cx + u, cy + v, cz + w, ...basis(nx, ny, nz), material)
    }
    let previous = -1
    function ring(offset: number, z: number, angle: number, cap = false) {
      const start = vertices.length / 7
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      const r = radius - offset
      for (const { x, y, dx, dy } of spine) vertex(x + dx * r, y + dy * r, z, dx * cos, dy * cos, sin)
      const centre = vertices.length / 7
      if (cap) vertex(0, 0, z, 0, 0, Math.sign(sin))
      for (let i = 0; i < spine.length; i++) {
        const j = (i + 1) % spine.length
        if (previous !== -1)
          indices.push(previous + i, previous + j, start + i, start + i, previous + j, start + j)
        if (cap) indices.push(start + i, start + j, centre)
      }
      previous = start
    }
    return (back: number, front: number, cut: number, detail = 4) => {
      for (let i = 0; i <= detail; i++) {
        const angle = ((i / detail - 1) * Math.PI) / 2
        ring(cut * (1 - Math.cos(angle)), back + cut * (1 + Math.sin(angle)), angle, i === 0)
      }
      for (let i = 0; i <= detail; i++) {
        const angle = ((i / detail) * Math.PI) / 2
        ring(cut * (1 - Math.cos(angle)), front - cut * (1 - Math.sin(angle)), angle, i === detail)
      }
    }
  }

  piece([0, 0, 0], 274, 538, 47, 0, plane, 22)(-15, 15, 5.5, 7)
  piece([0, 0, 0], 266, 530, 43, 1)(14.5, 16, 0.62, 2)
  piece([0, 0, 0], 264, 528, 42, 2, plane, 22)(15.3, 17.8, 1.18, 5)
  piece([0, 0, 0], 265, 529, 42.5, 3, rear, 21)(14.4, 17.5, 1.5, 5)
  // Two independent volume keys, the mute key and a power switch.
  for (const [sign, y, length] of [
    [1, -58, 78],
    [-1, -144, 25],
    [-1, -81, 48],
    [-1, -20, 48],
  ]) {
    const side: Surface = (x, y, z) => [sign * z, y, x]
    piece([0, y, 0], 13.2, length + 2.2, 6.6, 1, side, 5)(136, 137.6, 0.6, 2)
    piece([0, y, 0], 10.6, length, 5.3, 0, side, 8)(137, 140.6, 1.42, 3)
  }
  const end: Surface = (x, y, z) => [x, z, y]
  piece([0, 0, 0], 34, 11, 5.5, 1, end, 6)(267, 269.4, 0.42, 2)
  for (const sign of [-1, 1])
    for (let i = 0; i < 6; i++) {
      piece([sign * (34 + i * 8.4), 0, 0], 5.5, 5.5, 2.75, 1, end, 4)(268, 269.5, 0.5, 2)
    }
  // Optical assembly, knurled silver retaining rings, coated glass and aperture.
  piece([62, -192, 0], 117, 121, 31, 3, rear)(17.1, 24.5, 3.55)
  for (const point of [
    [86, -217, 0],
    [38, -166, 0],
  ] as const) {
    const p: Point = [...point]
    piece(p, 58, 58, 29, 0, rear)(23, 32, 1.8)
    piece(p, 53, 53, 26.5, 1, rear)(31.5, 32.8, 0.58, 2)
    piece(p, 47, 47, 23.5, 5, rear)(32.4, 33.5, 0.51, 3)
    piece(p, 24, 24, 12, 4, rear)(33.3, 33.9, 0.25, 2)
    piece(p, 19, 19, 9.5, 5, rear)(33.7, 34.4, 0.3, 2)
  }
  piece([37, -222, 0], 19, 19, 9.5, 0, rear, 8)(24, 25.1, 0.4, 2)
  piece([37, -222, 0], 16.4, 16.4, 8.2, 6, rear, 8)(24.7, 25.4, 0.3, 2)
  piece([86, -162, 0], 8, 8, 4, 1, rear, 6)(24, 25, 0.4, 2)
  return { points: new Float32Array(vertices), indices: new Uint16Array(indices) }
}
