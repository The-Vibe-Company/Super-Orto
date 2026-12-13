// Orthographic lighting for the canvas renderer. Store the two studio
// environments on a disk of view normals, independently of any geometry.
export const diskSize = 160
const size = diskSize
const values = size * size * 4
type Studio = { enamel: Float32Array; glass: Float32Array }
let lamps: Studio | undefined

const clamp = (x: number) => Math.min(1, Math.max(0, x))
function strip(d: number, width: number) {
  const x = d / width
  return Math.exp(-x * x)
}
export function studio() {
  if (lamps) return lamps
  const enamel = new Float32Array(values)
  const glass = new Float32Array(values)
  for (let i = 0; i < values; i += 4) {
    let x = (((i / 4) % size) * 2) / (size - 1) - 1
    let y = (Math.floor(i / (4 * size)) * 2) / (size - 1) - 1
    const radius = x * x + y * y
    if (radius > 1) {
      x /= Math.sqrt(radius)
      y /= Math.sqrt(radius)
    }
    const z = Math.sqrt(Math.max(0, 1 - radius))
    const rx = 2 * x * z,
      ry = 2 * y * z,
      rz = 2 * z * z - 1
    const key = Math.max(0, -0.52 * x + 0.32 * y + 0.79 * z)
    const fill = Math.max(0, 0.52 * x - 0.67 * y + 0.45 * z)
    const edge = (1 - z) ** 2
    const soft = Math.max(0, -0.65 * rx + 0.41 * ry + 0.63 * rz) ** 16
    const rim = Math.max(0, 0.34 * rx + 0.84 * ry + 0.42 * rz) ** 24
    const window =
      strip(0.32 * rx + 0.92 * ry - 0.14 * rz, 0.082) * clamp(rz * 1.8 + 0.6) +
      strip(0.88 * rx - 0.32 * ry - 0.31 * rz, 0.054) * clamp(ry + 0.57)
    // Multipliers in linear light and a separate, untinted specular term.
    const diffuse = 0.3 + 0.53 * key + 0.38 * fill + 0.15 * edge
    enamel[i] = diffuse * 1.02
    enamel[i + 1] = diffuse + 0.015
    enamel[i + 2] = diffuse * 0.97 + 0.057 + 0.095 * edge
    enamel[i + 3] = 0.13 * soft + 0.06 * rim + 0.055 * window
    const glare = clamp(soft + rim + 0.84 * window)
    const shade = clamp(0.17 - ry)
    const cool = clamp(0.54 + ry * 0.53 - 0.41 * edge)
    glass[i] = 47 + cool * 85 + glare * 123
    glass[i + 1] = 121 + cool * 79 + glare * 69
    glass[i + 2] = 211 + cool * 40 + glare * 29
    glass[i + 3] = 0.27 + 0.49 * edge + 0.23 * shade + 0.52 * glare
  }
  lamps = { enamel, glass }
  return lamps
}

export function lightAt(x: number, y: number, z: number) {
  const k = (z < 0 ? -0.5 : 0.5) / Math.sqrt(x * x + y * y + z * z + 1e-20)
  return (Math.round((x * k + 0.5) * (size - 1)) + size * Math.round((y * k + 0.5) * (size - 1))) * 4
}

// Inputs may exceed one under highlights. Compress the upper part of
// the range before the display transform so the crowns retain detail.
const srgb = Float32Array.from({ length: 2049 }, (_, i) => {
  const energy = i / 1024
  const t = energy > 0.71 ? 0.71 + 0.29 * (1 - Math.exp((0.71 - energy) / 0.29)) : energy
  return 255 * (t <= 0.0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - 0.055)
})
export const displayChannel = (linear: number) =>
  srgb[Math.min(2048, Math.max(0, Math.round(linear * 1024)))]
