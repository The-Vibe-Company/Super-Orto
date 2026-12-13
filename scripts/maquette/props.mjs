import {
  box,
  cylinder,
  ring,
  bar,
  ball,
  logo,
  group,
  random,
  choose,
  TAU,
  white,
  cream,
  brass,
  navy,
  ice,
  blue,
  steel,
  rubber,
  matte,
  ceramic,
  gold,
  light,
  neon,
  green,
  display,
  cloth,
  chrome,
  turned,
  shape,
  surface,
  pipe,
  point,
} from './geometry.mjs'

const { cos, sin, PI } = Math
const foliage = [0x418350, 0x53813a, 0x3e8446, 0x216743, 0x398959, 0x91ae4a]
export function leaf(a, b, drop, breadth, color = choose(foliage), twist = 0) {
  const origin = point(...a),
    d = point(...b).sub(origin)
  const sideways = point(-d.z, 0.01, d.x).normalize().multiplyScalar(breadth)
  const points = [],
    indices = []
  const n = 7
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const base = origin.clone().addScaledVector(d, t)
    base.y += drop * Math.sin(t * PI)
    base.addScaledVector(sideways, twist * t * t)
    const w = sin(Math.pow(t, 0.98) * PI) ** 0.81
    for (const side of [-1, 0, 1]) {
      const p = base.clone().addScaledVector(sideways, w * side)
      p.y += w * (side === 0 ? 0.12 : 0.35 * side * twist - 0.13) * breadth
      points.push(...p.toArray())
      const s = i * 3 + side + 1
      if (i && side !== -1) indices.push(s - 4, s - 3, s, s - 4, s, s - 1)
    }
  }
  shape(surface(points, indices), 0, 0, 0, color, green)
}
export function pot(x, y, z, c = white, scale = 1) {
  group(
    x,
    y,
    z,
    0,
    () => {
      turned(
        0,
        0,
        0,
        [
          [0.001, 0.01],
          [0.222, 0.01],
          [0.264, 0.038],
          [0.319, 0.428],
          [0.324, 0.49],
          [0.325, 0.537],
          [0.316, 0.56],
          [0.28, 0.56],
          [0.268, 0.53],
          [0.268, 0.49],
        ],
        c,
        ceramic,
        26,
      )
      ring(0, 0.048, 0, 0.257, 0.012, brass, gold)
      cylinder(0, 0.497, 0, 0.283, 0.02, 0x453531)
    },
    scale,
  )
}
export function plant(x, y, z, scale = 1, c = white) {
  group(
    x,
    y,
    z,
    0,
    () => {
      pot(0, 0, 0, c)
      for (let i = 0; i < 18; i++) {
        const a = i * 2.399 + random() * 0.43
        const t = i / 17,
          r = 0.78 - 0.43 * t + 0.11 * random(),
          h = 0.75 + t * 1.235 + random() * 0.13
        const s = [0.1 * cos(a), 0.485, 0.1 * sin(a)]
        const start = [r * 0.37 * cos(a), 0.64 + t * 0.47, r * 0.37 * sin(a)]
        const end = [r * cos(a), h, r * sin(a)]
        bar(s, start, 0.011, 0x387038, green, 0.009, 6)
        const curve = 0.24 + random() * 0.14
        leaf(start, end, curve, 0.114 + random() * 0.081, choose(foliage), random() - 0.5)
      }
    },
    scale,
  )
}

function branch(a, b, r, depth) {
  const origin = point(...a),
    tip = point(...b)
  bar(a, b, r, 0x945f32, matte, r * 0.7, 6)
  if (depth > 0) {
    for (let k = 0; k < 3; k++) {
      const az = random() * TAU
      const from = origin.clone().lerp(tip, k === 0 ? 1 : 0.27 + random() * 0.6)
      const distance = depth * 0.09 + 0.06
      const to = from.clone().add(point(cos(az) * distance, 0.165 + random() * 0.22, sin(az) * distance))
      branch(from.toArray(), to.toArray(), r * 0.52, depth - 1)
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const az = i * 2.4
      const p = origin.clone().lerp(tip, 0.13 + i * 0.12)
      const length = 0.055 + random() * 0.05
      const color = choose([0x64864c, 0x496e3a, 0x91a34a, 0x5c9748])
      ball(
        p.x + cos(az) * 0.076,
        p.y + 0.043,
        p.z + sin(az) * 0.076,
        length,
        0.023,
        0.039,
        color,
        green,
        [0, -az, random() * 0.43 + 0.19],
        6,
      )
    }
  }
}
export function olive(x, z, h = 1) {
  group(
    x,
    0,
    z,
    0,
    () => {
      pot(0, 0, 0, cream, 1.14)
      bar([0, 0.52, 0], [-0.04, 1.12, -0.07], 0.075, 0x895032, matte, 0.052)
      branch([-0.04, 1.11, -0.07], [0.13, 1.54, 0.18], 0.049, 2)
      branch([-0.035, 0.94, -0.055], [-0.23, 1.31, -0.23], 0.039, 2)
    },
    h,
  )
}
export function bouquet(x, y, z, size = 1, colour = 0x508aba) {
  group(
    x,
    y,
    z,
    0,
    () => {
      turned(
        0,
        0,
        0,
        [
          [0.005, 0],
          [0.104, 0.001],
          [0.143, 0.055],
          [0.134, 0.2],
          [0.071, 0.275],
          [0.067, 0.31],
          [0.05, 0.31],
        ],
        colour,
        ceramic,
        24,
      )
      for (let j = 0; j < 12; j++) {
        const a = 2.4 * j,
          b = 0.11 + random() * 0.15,
          h = 0.45 + 0.21 * random(),
          p = b * cos(a),
          q = b * sin(a)
        bar([0, 0.27, 0], [p, h, q], 0.005, 0x688446, green, 0.003, 5)
        leaf([p * 0.36, 0.38, q * 0.36], [p * 1.09, h - 0.052, q * 1.14], 0.063, 0.043, choose(foliage))
        for (let k = 0; k < 3; k++) {
          const ang = (k * TAU) / 3 + 0.26 * j,
            r = 0.035 + random() * 0.025
          ball(
            p + r * cos(ang),
            h + 0.02 * random(),
            q + r * sin(ang),
            0.042,
            0.035,
            0.043,
            choose([0xffc42b, 0xffdb62, 0xfff0a3, 0xfff7dd]),
            matte,
            0,
            7,
          )
        }
      }
    },
    size,
  )
}
export function book(x, y, z, w, d, h, colour, angle = 0) {
  group(x, y, z, angle, () => {
    box(0, h / 2, 0, w, h, d, colour, matte, 0.005)
    box(0.004, h / 2, 0.002, w - 0.003, h * 0.62, d - 0.005, cream)
    box(-w * 0.21, h + 0.0007, -d * 0.204, w * 0.32, 0.002, d * 0.038, ice)
    box(-w * 0.137, h + 0.0007, -d * 0.12, w * 0.47, 0.002, d * 0.02, ice)
  })
}
export function stool(x, z, shade = blue, height = 0.57, yaw = 0, back = true) {
  group(x, 0, z, yaw, () => {
    for (let i = 0; i < 5; i++)
      group(0, 0, 0, (TAU * i) / 5, () => {
        bar([0, 0.163, 0], [0.266, 0.106, 0], 0.024, steel, chrome, 0.016, 8)
        cylinder(0.27, 0.056, 0, 0.047, 0.044, rubber, matte, 0.047, [PI / 2, 0, 0], 9)
      })
    cylinder(0, height * 0.44, 0, 0.038, height * 0.5, steel, chrome)
    cylinder(0, height * 0.66, 0, 0.049, height * 0.32, navy, ceramic)
    turned(
      0,
      height - 0.14,
      0,
      [
        [0.002, 0],
        [0.18, 0.012],
        [0.253, 0.048],
        [0.286, 0.077],
        [0.274, 0.135],
        [0.245, 0.151],
        [0.14, 0.155],
        [0.001, 0.148],
      ],
      shade,
      cloth,
      24,
    )
    if (back) {
      pipe(
        [
          [0, height - 0.124, -0.07],
          [0, height - 0.115, -0.262],
          [0, height + 0.05, -0.289],
          [0, height + 0.274, -0.286],
        ],
        0.023,
        steel,
        chrome,
      )
      box(0, height + 0.252, -0.269, 0.493, 0.259, 0.095, shade, cloth, 0.043, [-0.132, 0, 0])
    }
  })
}
export function monitor(x, y, z, yaw = 0, mode = 'agenda', size = 1) {
  group(
    x,
    y,
    z,
    yaw,
    () => {
      box(0, 0.02, 0, 0.375, 0.039, 0.266, 0xb6c4d2, ceramic, 0.016)
      box(0, 0.195, -0.046, 0.125, 0.36, 0.069, 0xc0cfdd, ceramic, 0.018, [-0.11, 0, 0])
      group(0, 0.49, 0, 0, () => {
        box(0, 0, 0, 0.888, 0.54, 0.063, ice, ceramic, 0.03)
        box(0, 0.021, 0.033, 0.866, 0.484, 0.019, rubber, ceramic, 0.009)
        box(0, 0.021, 0.045, 0.821, 0.443, 0.009, mode === 'agenda' ? 0xdde8fa : 0x0d2755, display)
        logo(0, -0.243, 0.035, 0.058, navy, ceramic)
        logo(0, 0.018, -0.033, 0.182, 0x7394b8, chrome, Math.PI)
        if (mode === 'agenda') {
          box(-0.346, 0.02, 0.052, 0.13, 0.442, 0.004, 0x2261da, display)
          box(0.064, 0.191, 0.052, 0.62, 0.03, 0.004, blue, display)
          for (let i = 0; i < 5; i++)
            for (let j = 0; j < 4; j++)
              if ((i + j) % 3 !== 0)
                box(
                  -0.184 + i * 0.126,
                  0.108 - j * 0.082,
                  0.053,
                  0.107,
                  0.063,
                  0.003,
                  choose([0x71adff, 0xa18cff, 0xeeb667, 0x71dacc]),
                  display,
                )
        } else if (mode === 'scan') {
          for (let i = 0; i < 14; i++) {
            const a = (i / 13 - 0.5) * PI
            const cx = 0.282 * sin(a),
              cy = 0.129 - 0.243 * cos(a)
            box(cx, cy, 0.063, 0.072, 0.077, 0.025, 0xd4f4ff, neon, 0.011, [0, 0, a])
            box(cx, cy, 0.076, 0.057, 0.06, 0.008, 0x58abdc, display, 0.003, [0, 0, a])
          }
          for (let i = 0; i < 3; i++)
            box(0.324, 0.145 - i * 0.044, 0.052, 0.063, 0.018, 0.005, 0x78d6ed, display)
        } else {
          logo(0, 0.037, 0.068, 0.296, 0x86cdff, light)
          box(0, -0.143, 0.055, 0.26, 0.014, 0.006, 0x58adff, neon)
        }
      })
      box(0, 0.023, 0.326, 0.494, 0.041, 0.162, white, ceramic, 0.017)
      for (let j = 0; j < 3; j++) box(0, 0.045, 0.307 + j * 0.029, 0.427, 0.005, 0.015, 0xadc2db, matte)
      ball(0.368, 0.029, 0.319, 0.05, 0.028, 0.074, white, ceramic)
    },
    size,
  )
}
export function drawers(x, y, z, width, height, depth, n = 3, c = white) {
  box(x, y + height / 2, z, width - 0.01, height - 0.01, depth - 0.018, 0xa6b8c5, matte, 0.012)
  for (let i = 0; i < n; i++) {
    const h = (height - 0.02) / n,
      cy = y + (i + 0.5) * h
    box(x, cy, z + depth / 2, width - 0.012, h - 0.012, 0.037, c, ceramic, 0.009)
    box(x, cy + h * 0.21, z + depth / 2 + 0.033, width * 0.34, 0.02, 0.036, steel, chrome, 0.007)
  }
}
