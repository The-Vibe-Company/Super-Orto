import { diskSize } from '../model/canvas/lighting.ts'
import type { Surface } from './assembly.ts'

const values = diskSize * diskSize * 4
const clamp = (t: number) => Math.max(0, Math.min(1, t))
function strip(d: number, width: number) {
  const k = d / width
  return Math.exp(-k * k)
}
function smooth(x: number) {
  const a = clamp(x)
  return a * a * (3 - 2 * a)
}
let cache: Record<Surface, Float32Array> | undefined
// Five measured-in-image-space finishes in a shared imaginary studio.
// Orthographic view normals address the same light field in GLSL and on CPU.
export function lightFields() {
  if (cache) return cache
  const chrome = new Float32Array(values),
    ceramic = new Float32Array(values),
    base = new Float32Array(values),
    enamel = new Float32Array(values),
    band = new Float32Array(values)
  for (let i = 0; i < values; i += 4) {
    let x = (2 * ((i / 4) % diskSize)) / (diskSize - 1) - 1
    let y = (2 * Math.floor(i / (4 * diskSize))) / (diskSize - 1) - 1
    const radius = x * x + y * y
    if (radius > 1) {
      x /= Math.sqrt(radius)
      y /= Math.sqrt(radius)
    }
    const z = Math.sqrt(Math.max(0, 1 - radius))
    const rx = 2 * x * z,
      ry = 2 * y * z,
      rz = 2 * z * z - 1
    const edge = (1 - z) ** 2
    const key = clamp(-0.48 * x + 0.69 * y + 0.58 * z)
    const bounce = clamp(0.24 * x - 0.78 * y + 0.57 * z)
    const side = clamp(0.85 * x - 0.18 * y - 0.42 * z)
    const rim = strip(0.92 * rx + 0.28 * ry - 0.19 * rz, 0.1) * clamp(ry + 0.46)
    const box = strip(0.25 * rx + 0.91 * ry - 0.35 * rz, 0.112) * smooth(rz * 1.9 + 0.38)
    const long = strip(0.12 * rx + 0.8 * ry + 0.42 * rz, 0.065) * clamp(-ry + 0.51)
    const flash = clamp(-0.51 * rx + 0.67 * ry + 0.55 * rz)
    const warm = flash ** 12
    const glint = clamp(0.81 * rx + 0.29 * ry + 0.5 * rz) ** 40
    const light = box + 0.61 * rim + 0.82 * long + 0.9 * warm + glint
    // The polished metal reflects a white ceiling and a row of dark flags.
    const line = 0.19 * rx + 0.87 * ry - 0.29 * rz
    const reflected =
      0.039 +
      smooth(8 * line + 0.79) * 0.59 +
      0.29 * strip(line + 0.5, 0.131) +
      0.17 * strip(line + 0.83, 0.135)
    const steel = (reflected + 0.42 * edge) * (1 - 0.68 * strip(rx - 0.4 * ry + 0.41 * rz, 0.16))
    chrome[i] = steel
    chrome[i + 1] = steel * 1.035
    chrome[i + 2] = steel * 1.09
    chrome[i + 3] =
      0.5 * light + 0.47 * strip(line + 0.25, 0.047) + 0.41 * strip(rx + 0.32 * ry - 0.68 * rz, 0.07)
    const pearl = 0.17 + 0.63 * key + 0.12 * bounce + 0.17 * z
    enamel[i] = pearl + 0.08 * warm
    enamel[i + 1] = pearl + 0.046 + 0.085 * edge
    enamel[i + 2] = pearl + 0.13 + 0.29 * edge + 0.23 * side
    enamel[i + 3] = light * 0.147 + 0.102 * warm
    ceramic[i] = 0.83 * pearl + 0.086
    ceramic[i + 1] = 0.83 * pearl + 0.071
    ceramic[i + 2] = 0.91 * pearl + 0.14
    ceramic[i + 3] = light * 0.56 + 0.14 * edge
    const optical = 0.32 + 0.76 * key + 0.66 * bounce + 0.4 * z
    base[i] = optical + 0.13 * side
    base[i + 1] = optical + 0.47 * side
    base[i + 2] = optical + 0.28
    base[i + 3] = 0.16 * light + 0.114 * edge + 0.085 * warm
    const dye = 0.2 + 0.72 * key + 0.34 * bounce + 0.33 * z
    band[i] = dye
    band[i + 1] = dye
    band[i + 2] = dye + 0.23 * side
    band[i + 3] =
      0.28 * box +
      0.085 * rim +
      0.19 * long +
      0.095 * warm +
      0.108 * edge +
      0.5 * glint +
      0.55 * flash ** 82
  }
  cache = { chrome, ceramic, enamel, base, band }
  return cache
}
