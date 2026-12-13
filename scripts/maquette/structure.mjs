import { Shape } from 'three'
import {
  box,
  board,
  cylinder,
  ring,
  bar,
  ball,
  lamp,
  logo,
  lettering,
  group,
  room,
  random,
  white,
  wood,
  brass,
  navy,
  ice,
  matte,
  ceramic,
  gold,
  oak,
  panel,
  stone,
  ground,
  glass,
  view,
  bulb,
  light,
  neon,
} from './geometry.mjs'

const limestone = 0xfff6e8,
  wall = 0xfaf7ef,
  frame = 0x9b6742,
  cornice = 0xefe3d5
const halfWidth = 5.56,
  halfDepth = 4.08,
  H = 3.12
function slab(w, d, top, thickness, r, c, mat) {
  // Dense top for the light map and four smoothly rounded outer corners.
  const h = top - thickness / 2
  box(0, h, 0, w - 2 * r, thickness, d, c, mat, 0, 0, 0.24)
  for (const s of [-1, 1]) {
    box(s * (w / 2 - r / 2), h, 0, r, thickness, d - 2 * r, c, mat, 0, 0, 0.24)
    for (const t of [-1, 1]) {
      const qx = s * (w / 2 - r),
        qz = t * (d / 2 - r)
      const yaw = s > 0 ? (t > 0 ? 0 : Math.PI / 2) : t < 0 ? Math.PI : -Math.PI / 2
      const profile = new Shape()
      profile.moveTo(0, 0)
      profile.lineTo(0, -r)
      profile.absarc(0, 0, r, -Math.PI / 2, 0, false)
      profile.lineTo(0, 0)
      group(qx, top, qz, yaw, () =>
        board(profile, 0, -thickness, 0, thickness, c, mat, [-Math.PI / 2, 0, 0], 0),
      )
    }
  }
}

function windowArch(x, w, bottom, centre, h = H, sea = true) {
  // Arched wooden casements, cut out of a solid wall.
  const r = w / 2
  group(x, 0, 0, 0, () => {
    box(0, bottom / 2, 0, w, bottom, 0.22, wall, matte, 0, 0, 0.19)
    const outer = new Shape()
    outer.moveTo(-r, centre)
    outer.absarc(0, centre, r, Math.PI, 0, true)
    outer.lineTo(r, h)
    outer.lineTo(-r, h)
    outer.closePath()
    board(outer, 0, 0, -0.11, 0.22, wall, matte, 0, 0)
    const arch = new Shape()
    arch.moveTo(-r, bottom)
    arch.lineTo(r, bottom)
    arch.lineTo(r, centre)
    arch.absarc(0, centre, r, 0, Math.PI, false)
    arch.closePath()
    board(arch, 0, 0, -0.058, 0.012, sea ? 0x83c6ff : 0x1e5297, sea ? view : panel, 0, 0)
    ring(0, centre, 0.023, r - 0.044, 0.047, frame, oak, 0, Math.PI, 40, 9)
    ring(0, centre, 0.06, r - 0.046, 0.012, brass, gold, 0, Math.PI, 40)
    for (const s of [-1, 1])
      box(s * (r - 0.04), (centre + bottom) / 2, 0.022, 0.078, centre - bottom, 0.107, frame, oak, 0.008)
    box(0, bottom, 0.085, w + 0.16, 0.094, 0.355, limestone, ceramic, 0.022, 0, 0.08)
    box(0, (bottom + centre + r) / 2, 0.007, 0.039, centre + r - bottom, 0.048, frame, oak, 0.006)
    box(0, centre - 0.04, 0.012, w - 0.07, 0.035, 0.045, frame, oak, 0.006)
    for (const side of [-1, 1]) {
      bar([0.017 * side, centre, 0], [0.69 * side * r, centre + 0.69 * r, 0], 0.014, frame, oak)
    }
  })
}
function wallWithArches(span, windows) {
  let x = -span / 2
  for (const [mid, w, bottom, centre] of windows) {
    const from = mid - w / 2
    if (from > x) box((from + x) / 2, H / 2, 0, from - x, H, 0.22, wall, matte, 0, 0, 0.134)
    windowArch(mid, w, bottom, centre)
    x = mid + w / 2
  }
  if (span / 2 > x) box((span / 2 + x) / 2, H / 2, 0, span / 2 - x, H, 0.22, wall, matte, 0, 0, 0.134)
  box(0, H, 0.0, span + 0.025, 0.081, 0.235, limestone, stone, 0.022)
  box(0, 0.085, 0.118, span, 0.17, 0.041, cornice, stone, 0.009)
}
function flooring() {
  slab(11.62, 8.69, -0.32, 0.19, 0.38, 0x153768, panel)
  slab(11.66, 8.72, -0.298, 0.052, 0.39, 0x61d4ff, neon)
  slab(11.83, 8.9, -0.06, 0.249, 0.46, limestone, stone)
  slab(11.8, 8.87, -0.042, 0.027, 0.45, 0xcab59c, ground)
  // Ceramic squares in the clinical wing.
  for (let i = 0; i < 14; i++)
    for (let j = 0; j < 5; j++) {
      const dx = 11.2 / 14,
        dz = 4.33 / 5
      box(
        (i - 6.5) * dx,
        -0.02,
        -4.13 + (j + 0.5) * dz,
        dx - 0.0036,
        0.04,
        dz - 0.0036,
        0xe6edf1,
        ground,
        0,
        0,
        0.063,
      )
    }
  // White oak planks and a brass transition strip towards reception.
  for (let i = 0; i < 23; i++) {
    const x = (i - 11) * 0.483
    const staggering = (i % 3) * 0.65
    for (let j = 0; j < 3; j++) {
      const lo = Math.max(0.21, 0.21 + j * 2.15 - staggering),
        hi = Math.min(4.128, 0.21 + (j + 1) * 2.15 - staggering)
      if (hi - lo < 0.005) continue
      const d = Math.round((random() - 0.5) * 8)
      box(
        x,
        -0.022,
        (hi + lo) / 2,
        0.48,
        0.044,
        hi - lo - 0.004,
        0xf2d1a5 + d * 0x010101,
        oak,
        0,
        0,
        0.079,
      )
    }
  }
  box(0, 0, 0.206, 11.1, 0.01, 0.024, brass, gold)
  for (const s of [-1, 1]) {
    box(5.58 * s, -0.02, 0, 0.056, 0.055, 8.3, brass, gold)
    box(0, -0.02, 4.14 * s, 11.21, 0.055, 0.048, brass, gold)
  }
}
function divider() {
  // Slatted partition separates the two rear spaces. The low glass edge keeps the view open.
  box(0.03, 0.46, -2.01, 0.17, 0.92, 3.98, ice, matte, 0.012)
  for (let i = 0; i < 10; i++) box(0.03, 1.926, -3.73 + 0.139 * i, 0.173, 2.14, 0.065, wood, oak, 0.009)
  box(0.023, 1.56, -1.45, 0.031, 1.28, 1.96, 0x74c9eb, glass, 0.007)
  for (const z of [-2.46, -0.48]) box(0.03, 1.51, z, 0.077, 1.25, 0.04, brass, gold, 0.009)
  box(0.03, 2.159, -1.47, 0.062, 0.04, 2.04, brass, gold, 0.004)
  box(0.03, 0.93, -1.94, 0.204, 0.062, 3.96, white, stone, 0.011)
  for (const s of [-1, 1]) {
    box(s * 3.86, 0.42, 0.155, 3.27, 0.84, 0.105, white, ceramic, 0.015)
    box(s * 3.86, 0.853, 0.15, 3.33, 0.066, 0.14, wood, oak, 0.009)
    box(s * 3.86, 1.158, 0.155, 3.15, 0.575, 0.027, 0x93d4ee, glass, 0.009)
    box(s * 3.86, 1.45, 0.155, 3.21, 0.025, 0.045, brass, gold, 0.007)
    for (const x of [2.26, 3.85, 5.46]) box(s * x, 1.147, 0.151, 0.033, 0.628, 0.04, brass, gold, 0.005)
  }
  // Slim screen at the left of the reception counter.
  for (let i = 0; i < 10; i++) box(-5.306 + 0.117 * i, 1.43, 0.235, 0.055, 2.86, 0.141, wood, oak, 0.012)
  box(-4.78, 2.87, 0.235, 1.182, 0.07, 0.155, wood, oak, 0.015)
}
export function structure() {
  flooring()
  group(-0.012, 0, -3.99, 0, () =>
    wallWithArches(2 * halfWidth, [
      [-3.97, 1.83, 0.96, 1.934],
      [-1.79, 1.83, 0.96, 1.934],
      [3.57, 2.07, 1.02, 1.896],
    ]),
  )
  group(-5.455, 0, 0.083, Math.PI / 2, () =>
    wallWithArches(2 * halfDepth, [
      [1.384, 1.571, 0.92, 2.023],
      [3.22, 1.321, 0.92, 2.044],
    ]),
  )
  // Return pilasters and a suspended cornice.
  box(-5.44, H / 2, 4.14, 0.255, H, 0.15, cornice, stone, 0.026)
  box(5.47, H / 2, -3.97, 0.167, H, 0.241, cornice, stone, 0.025)
  divider()
  room(1, () => {
    group(-5.312, 0, 2.04, Math.PI / 2, () => {
      box(0, 1.5, 0, 2.68, 2.93, 0.085, 0x153f99, panel, 0.032)
      box(0, 0.077, 0.037, 2.69, 0.155, 0.078, 0x173773, ceramic, 0.009)
      logo(0, 2.02, 0.089, 0.852, white, light)
      lettering('Super Orto', 0, 1.293, 0.085, 0.232, white, light)
      for (const s of [-1, 1]) box(1.34 * s, 1.5, 0.034, 0.022, 2.87, 0.058, brass, gold, 0.008)
      box(0, 2.88, 0.059, 2.62, 0.025, 0.037, 0xffd697, light)
      lamp(0, 2.41, 0.25, 0.46, 0xffd098, 0.35)
    })
  })
  // Three pendants with warm opal glass.
  room(6, () => {
    for (const [x, y, z, scale] of [
      [-3.68, 2.59, 2.54, 0.9],
      [-3.012, 2.36, 2.5, 1.15],
      [-2.33, 2.68, 2.47, 0.76],
    ]) {
      cylinder(x, (H + y) / 2, z, 0.011, H - y, navy, matte, 0.011, 0, 8)
      cylinder(x, y + 0.13, z, 0.057, 0.12, brass, gold)
      ball(x, y - 0.039, z, 0.199 * scale, 0.19 * scale, 0.199 * scale, 0xfff2d5, bulb, 0, 22)
      lamp(x, y - 0.108, z, 0.48 * scale, 0xffc97e, 0.192, 0.14)
    }
    bar([-5.448, H, 2.631], [-2.32, H, 2.47], 0.021, brass, gold)
  })
  lamp(3.35, 2.65, 2.25, 1.71, 0xffd3a4, 0.41)
  lamp(-2.87, 2.85, -1.68, 1.2, 0xc1e4ff, 0.36)
  lamp(2.07, 2.67, -2.238, 1.13, 0xffcf9e, 0.44)
}
