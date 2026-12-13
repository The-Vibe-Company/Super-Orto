import {
  box,
  cylinder,
  ring,
  bar,
  lamp,
  logo,
  group,
  room,
  white,
  ice,
  blue,
  steel,
  matte,
  chrome,
  ceramic,
  stone,
  turned,
  pipe,
  surface,
  shape,
  display,
  neon,
  glass,
  TAU,
} from './geometry.mjs'
import { plant, stool, drawers } from './props.mjs'

const { sin, cos, PI } = Math
const enamel = 0xeaf0f9,
  hydraulic = 0x94b0cb,
  sapphire = 0x165bd4,
  bright = 0x2067e4
// Cross sections travel along the centre line from head to foot. Their normals
// follow the tilt of each segment, so the upholstery wraps under the knees.
function rest(stations, colour, finish = ceramic, depth = 0, ratio = 1) {
  const points = [],
    indices = [],
    n = 32
  const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.675)
  for (const [i, [z, y, r, h, tilt]] of stations.entries()) {
    for (let j = 0; j < n; j++) {
      const a = (TAU * j) / n,
        offset = h * curve(sin(a)) + depth
      points.push(r * curve(cos(a)) * ratio, y + offset * cos(tilt), z + offset * sin(tilt))
      if (!i) continue
      const p = (i - 1) * n + j,
        q = (i - 1) * n + ((j + 1) % n)
      indices.push(p, q, q + n, p, q + n, p + n)
    }
  }
  for (const i of [0, stations.length - 1]) {
    const k = i * n
    for (let j = 1; j < n - 1; j++) {
      if (i) indices.push(k, k + j, k + j + 1)
      else indices.push(k, k + j + 1, k + j)
    }
  }
  shape(surface(points, indices), 0, 0, 0, colour, finish)
}
function chaise() {
  // Rounded pedestal and parallelogram lift.
  box(0, 0.039, 0.037, 0.713, 0.078, 1.235, 0x405976, matte, 0.031)
  box(0, 0.093, 0.037, 0.765, 0.127, 1.256, enamel, ceramic, 0.061)
  box(0, 0.156, 0.246, 0.58, 0.067, 0.608, hydraulic, chrome, 0.03)
  box(0, 0.346, 0.081, 0.426, 0.656, 0.373, enamel, ceramic, 0.077, [-0.694, 0, 0])
  box(0, 0.354, 0.112, 0.459, 0.494, 0.2, hydraulic, chrome, 0.079, [-0.694, 0, 0])
  box(0, 0.529, -0.075, 0.445, 0.121, 0.661, enamel, ceramic, 0.056)
  for (const s of [-1, 1]) {
    cylinder(s * 0.228, 0.513, -0.118, 0.097, 0.022, white, ceramic, 0.097, [0, 0, PI / 2])
    cylinder(s * 0.246, 0.513, -0.118, 0.058, 0.02, steel, chrome, 0.058, [0, 0, PI / 2])
  }
  const seat = [
    [-0.422, 0.69, 0.204, 0.039, 0],
    [-0.385, 0.689, 0.285, 0.081, 0],
    [-0.313, 0.683, 0.334, 0.106, 0],
    [-0.16, 0.682, 0.363, 0.118, 0],
    [0.031, 0.692, 0.372, 0.121, 0],
    [0.187, 0.718, 0.36, 0.119, 0.022],
    [0.291, 0.718, 0.352, 0.121, 0.135],
    [0.38, 0.703, 0.337, 0.118, 0.332],
    [0.485, 0.662, 0.32, 0.107, 0.47],
    [0.699, 0.545, 0.285, 0.104, 0.471],
    [0.935, 0.433, 0.266, 0.103, 0.415],
    [1.121, 0.368, 0.273, 0.097, 0.206],
    [1.238, 0.346, 0.261, 0.083, 0.167],
    [1.286, 0.34, 0.229, 0.054, 0.155],
    [1.309, 0.338, 0.123, 0.031, 0.155],
  ]
  rest(seat, enamel, ceramic, -0.084, 1.015)
  rest(seat, sapphire, ceramic)
  const back = [
    [-0.978, 1.411, 0.124, 0.027, 0.905],
    [-0.959, 1.385, 0.215, 0.056, 0.905],
    [-0.924, 1.344, 0.269, 0.084, 0.9],
    [-0.866, 1.265, 0.319, 0.094, 0.92],
    [-0.803, 1.178, 0.329, 0.096, 0.93],
    [-0.69, 1.012, 0.302, 0.084, 0.958],
    [-0.581, 0.889, 0.261, 0.076, 0.812],
    [-0.509, 0.833, 0.265, 0.091, 0.752],
    [-0.43, 0.779, 0.301, 0.104, 0.59],
    [-0.382, 0.757, 0.273, 0.082, 0.47],
    [-0.349, 0.746, 0.224, 0.056, 0.47],
  ]
  rest(back, enamel, ceramic, -0.079, 1.04)
  rest(back, bright, ceramic)
  // Two articulated armrests.
  for (const s of [-1, 1]) {
    pipe(
      [
        [s * 0.22, 0.671, -0.41],
        [s * 0.377, 0.736, -0.423],
        [s * 0.453, 0.911, -0.33],
        [s * 0.44, 0.968, -0.207],
      ],
      0.044,
      enamel,
      ceramic,
    )
    box(s * 0.423, 0.999, -0.109, 0.121, 0.097, 0.557, white, ceramic, 0.046, [0.063, 0, 0])
    box(s * 0.423, 1.047, -0.11, 0.119, 0.062, 0.509, 0x144ab2, ceramic, 0.03, [0.063, 0, 0])
    cylinder(s * 0.432, 0.846, -0.36, 0.079, 0.053, steel, chrome, 0.079, [0, 0, PI / 2])
  }
  box(0, 1.439, -1.052, 0.112, 0.465, 0.06, steel, chrome, 0.025, [-0.72, 0, 0])
  group(0, 1.534, -1.061, [-0.869, 0, 0], () => {
    box(0, 0, -0.071, 0.39, 0.309, 0.114, enamel, ceramic, 0.056)
    box(0, 0, 0, 0.433, 0.323, 0.161, sapphire, ceramic, 0.076)
    box(0, 0.025, 0.052, 0.343, 0.215, 0.097, bright, ceramic, 0.047)
  })
}
function pivot(x, y, z, rot = 0, r = 0.083, h = 0.111) {
  cylinder(x, y, z, r, h, white, ceramic, r, rot)
  cylinder(x, y, z, r * 0.728, h + 0.013, steel, chrome, r * 0.728, rot)
  cylinder(x, y, z, r * 0.52, h + 0.019, white, ceramic, r * 0.52, rot)
}
function arm() {
  cylinder(0.664, 0.111, -0.266, 0.148, 0.156, white, ceramic)
  cylinder(0.664, 1.027, -0.266, 0.054, 1.83, enamel, ceramic)
  for (const y of [0.196, 1.14, 1.432, 1.93]) cylinder(0.664, y, -0.266, 0.063, 0.029, steel, chrome)
  pivot(0.664, 1.971, -0.266, 0, 0.092, 0.146)
  bar([0.664, 1.976, -0.266], [0.632, 2.088, -0.999], 0.061, enamel, ceramic, 0.062, 16)
  pivot(0.632, 2.088, -0.999, [PI / 2, 0, 0])
  bar([0.632, 2.088, -0.999], [0.039, 2.324, -0.331], 0.052, white, ceramic, 0.059, 16)
  bar([0.628, 2.013, -0.979], [0.039, 2.249, -0.326], 0.024, steel, chrome)
  pivot(0.039, 2.324, -0.331, 0, 0.084, 0.127)
  bar([0.039, 2.29, -0.331], [0.037, 2.127, -0.335], 0.039, white, ceramic)
  group(0.037, 2.116, -0.338, [0.31, -0.716, 0.04], () => {
    // A through opening in the luminaire, frosted lenses and handles.
    group(
      0,
      0,
      0,
      [PI / 2, 0, 0],
      () => {
        turned(
          0,
          0,
          0,
          [
            [0.13, -0.037],
            [0.19, -0.053],
            [0.229, -0.038],
            [0.23, 0.018],
            [0.21, 0.041],
            [0.139, 0.043],
            [0.13, 0.027],
            [0.13, -0.037],
          ],
          white,
          ceramic,
          38,
        )
        ring(0, -0.038, 0, 0.177, 0.019, 0xb8efff, neon, undefined, TAU, 36)
        ring(0, 0.043, 0, 0.188, 0.012, 0x87d9ff, neon, undefined, TAU, 36)
        cylinder(0, 0, 0, 0.137, 0.018, 0xaed8fc, glass)
      },
      [1.378, 1, 1],
    )
    for (const s of [-1, 1]) {
      pipe(
        [
          [s * 0.244, 0.079, 0],
          [s * 0.352, 0.098, 0],
          [s * 0.365, 0.042, 0],
          [s * 0.352, -0.122, -0.074],
        ],
        0.017,
        steel,
        chrome,
      )
      bar([s * 0.361, 0.043, -0.004], [s * 0.352, -0.122, -0.074], 0.023, white, ceramic)
    }
  })
  lamp(0.004, 1.856, -0.584, 0.41, 0xc0eaff, 0.184, 0.314)
  // Screen above the side unit.
  bar([0.664, 1.364, -0.266], [0.76, 1.372, 0.132], 0.041, steel, chrome)
  bar([0.76, 1.366, 0.122], [0.76, 1.519, 0.118], 0.029, steel, chrome)
  group(0.728, 1.489, 0.117, [-0.105, -1.077, 0], () => {
    box(0, 0, 0, 0.602, 0.392, 0.054, white, ceramic, 0.025)
    box(0, 0.013, 0.028, 0.562, 0.331, 0.007, 0x103477, display, 0.003)
    logo(0.081, 0.042, 0.044, 0.214, 0xaadeff, neon)
    for (let i = 0; i < 4; i++)
      box(-0.184, 0.097 - 0.051 * i, 0.036, 0.11, 0.015, 0.008, i === 0 ? 0x9fe5ff : 0x6498df, display)
    box(0.081, -0.096, 0.037, 0.176, 0.014, 0.006, 0x4ab4ff, neon)
    logo(0, 0, -0.028, 0.116, 0x7896b3, chrome, PI)
  })
}
function sideUnit() {
  box(0.625, 0.49, -0.277, 0.382, 0.815, 0.651, white, ceramic, 0.104)
  box(0.623, 0.518, -0.281, 0.403, 0.499, 0.679, hydraulic, ceramic, 0.109)
  box(0.623, 0.551, -0.281, 0.416, 0.402, 0.685, white, ceramic, 0.109)
  bar([0.644, 0.804, -0.393], [0.644, 0.804, -0.644], 0.083, white, ceramic)
  turned(
    0.644,
    0.716,
    -0.701,
    [
      [0.001, 0],
      [0.092, 0],
      [0.114, 0.093],
      [0.196, 0.148],
      [0.208, 0.216],
      [0.186, 0.218],
      [0.152, 0.167],
      [0.027, 0.158],
      [0.001, 0.145],
    ],
    0xb5e1f3,
    ceramic,
  )
  pipe(
    [
      [0.771, 0.865, -0.677],
      [0.837, 1.061, -0.652],
      [0.668, 1.092, -0.682],
      [0.603, 1.046, -0.699],
    ],
    0.017,
    steel,
    chrome,
  )
  bar([0.643, 0.81, -0.135], [0.695, 0.905, 0.525], 0.042, white, ceramic)
  bar([0.695, 0.905, 0.525], [0.458, 1.117, 0.665], 0.036, steel, chrome)
  box(0.489, 1.147, 0.644, 0.519, 0.111, 0.387, white, ceramic, 0.049)
  box(0.489, 1.204, 0.641, 0.468, 0.025, 0.35, hydraulic, chrome, 0.012)
  for (let i = 0; i < 3; i++) {
    const x = 0.33 + i * 0.093
    pipe(
      [
        [x, 1.109, 0.808],
        [x, 0.987, 0.853],
        [x, 0.569, 0.827],
        [0.58 + i * 0.032, 0.47, 0.585],
        [0.622, 0.535, -0.117],
      ],
      0.0125,
      0xc6d4df,
      ceramic,
      22,
    )
    bar([x, 1.11, 0.821], [x, 1.271, 0.838], 0.02, white, ceramic, 0.019)
    bar([x, 1.266, 0.835], [x, 1.319, 0.867], 0.013, steel, chrome)
  }
  box(0.652, 1.223, 0.712, 0.107, 0.034, 0.134, blue, display, 0.007)
}
function builtins() {
  for (let k = 0; k < 6; k++) {
    const x = -4.736 + 0.768 * k
    drawers(x, 0.088, -3.509, 0.759, 0.758, 0.633, k === 3 ? 1 : 3, k === 1 || k === 4 ? 0x95c1e6 : ice)
  }
  box(-2.817, 0.049, -3.539, 4.545, 0.093, 0.524, steel, chrome, 0.017)
  box(-2.815, 0.864, -3.493, 4.665, 0.065, 0.719, 0xfffcf4, stone, 0.022, 0, 0.071)
  box(-2.815, 0.819, -3.151, 4.565, 0.014, 0.018, 0x98caff, neon)
  lamp(-2.815, 0.721, -3.045, 0.127, 0x86ccff, 0.235, 0.079)
  group(-3.157, 0.897, -3.489, 0, () => {
    turned(
      0,
      0,
      0.04,
      [
        [0.002, 0.003],
        [0.165, 0.003],
        [0.209, 0.041],
        [0.232, 0.101],
        [0.231, 0.124],
        [0.21, 0.134],
        [0.173, 0.073],
        [0.013, 0.051],
        [0.001, 0.052],
      ],
      white,
      ceramic,
      26,
    )
    cylinder(0, 0.057, 0.04, 0.027, 0.017, steel, chrome)
    pipe(
      [
        [0.147, 0.004, -0.178],
        [0.147, 0.23, -0.178],
        [0.115, 0.339, -0.14],
        [0.003, 0.344, -0.039],
        [0.009, 0.279, 0.014],
      ],
      0.021,
      steel,
      chrome,
      24,
    )
  })
  for (let i = 0; i < 3; i++) {
    const x = -2.69 + i * 0.106,
      c = i === 0 ? 0x319adc : ice,
      h = 0.134 + 0.041 * i
    cylinder(x, 0.899 + h / 2, -3.395, 0.044, h, c, ceramic, 0.045, 0, 11)
    cylinder(x, 0.913 + h, -3.395, 0.025, 0.041, steel, chrome, 0.026, 0, 9)
    cylinder(x, 0.99, -3.395, 0.047, 0.044, i === 0 ? ice : 0x71b3e8, matte, 0.047, 0, 11)
  }
  plant(-4.796, 0.897, -3.474, 0.355, 0x4788ba)
  box(-1.36, 0.997, -3.43, 0.467, 0.186, 0.265, white, ceramic, 0.045)
  box(-1.36, 1.091, -3.43, 0.344, 0.038, 0.181, 0xb6daf2, ceramic, 0.017)
  box(-1.36, 0.995, -3.291, 0.167, 0.05, 0.009, 0x356cad, display)
}
export function seat() {
  chaise()
  arm()
  sideUnit()
}
export function treatment() {
  room(3, () => {
    builtins()
    group(
      -2.517,
      0,
      -1.639,
      1.058,
      () => {
        seat()
        stool(-0.442, -1.535, 0x3f8fd9, 0.611, 0.331)
        stool(0.878, -1.386, 0x2159b6, 0.583, -0.59, false)
      },
      1.093,
    )
    plant(-0.811, 0, -2.62, 0.655, white)
  })
}
