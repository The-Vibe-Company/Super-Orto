import {
  box,
  cylinder,
  bar,
  ball,
  lamp,
  group,
  room,
  choose,
  white,
  cream,
  wood,
  brass,
  navy,
  ice,
  steel,
  matte,
  chrome,
  ceramic,
  gold,
  oak,
  stone,
  light,
  turned,
  pipe,
  display,
  amber,
  neon,
  rubber,
} from './geometry.mjs'
import { plant, book, stool, monitor, drawers } from './props.mjs'

const { cos, sin, PI } = Math
const teal = 0x40b8b2,
  lagoon = 0x68b4dc,
  glacier = 0xa9d2ec,
  blueberry = 0x2353ae,
  birch = 0xe6b980
function pack(x, y, z, w, h, d, c, seal = ice) {
  box(x, y + h / 2, z, w, h, d, c, matte, 0.009, 0, 0.24)
  box(x, y + 0.58 * h, z + d / 2, w * 0.55, h * 0.29, 0.005, seal, matte)
  box(x, y + 0.576 * h, z + d / 2 + 0.003, w * 0.3, h * 0.064, 0.004, 0x5987b3, matte)
}
function supplies() {
  group(1.269, 0, -3.499, 0, () => {
    box(0, 1.399, -0.282, 1.835, 2.77, 0.066, 0xcb9b68, oak, 0.016)
    for (const x of [-0.903, 0.903]) box(x, 1.397, 0, 0.078, 2.794, 0.662, birch, oak, 0.018)
    const shelf = [0.112, 0.616, 1.159, 1.699, 2.21, 2.788]
    for (const y of shelf) {
      box(0, y - 0.031, 0, 1.844, 0.062, 0.64, birch, oak, 0.014, 0, 0.105)
      if (y > 1.3) {
        box(0, y - 0.069, 0.235, 1.695, 0.022, 0.038, 0xffdeb4, light)
        lamp(0, y - 0.135, 0.212, 0.088, 0xffc48a, 0.167, 0.08)
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = -0.573 + i * 0.573
      pack(x, shelf[0], 0.025, 0.53, 0.366, 0.539, choose([0x487faf, 0x5084bf, 0x3169a8]))
      box(x, 0.465, 0.025, 0.541, 0.041, 0.556, 0x4373ae, ceramic, 0.008)
      box(x, 0.411, 0.297, 0.148, 0.026, 0.007, 0x1f4984, matte, 0.002)
    }
    for (let i = 0; i < 7; i++) {
      const x = -0.719 + i * 0.236
      const c = [ice, lagoon, glacier, white, white, teal, teal][i]
      pack(x, shelf[1], 0.012, 0.202, 0.297 + (i > 3 ? 0.058 : 0.084), 0.447, c)
    }
    for (let i = 0; i < 4; i++) {
      const x = -0.623 + i * 0.414
      for (let j = 0; j < (i === 1 ? 2 : 3); j++)
        pack(
          x,
          shelf[2] + j * 0.139,
          0.011,
          0.375,
          0.128,
          0.401,
          [teal, ice, 0xffdeb7, blueberry][i],
          j === 2 ? glacier : ice,
        )
    }
    for (let i = 0; i < 4; i++) {
      const x = -0.729 + i * 0.167
      box(
        x,
        shelf[3] + 0.197,
        0.009,
        0.152,
        0.39,
        0.45,
        [0x3166bb, glacier, lagoon, ice][i],
        matte,
        0.008,
      )
      cylinder(x, shelf[3] + 0.301, 0.239, 0.027, 0.009, navy, matte, 0.027, [PI / 2, 0, 0], 9)
      box(x, shelf[3] + 0.129, 0.239, 0.081, 0.11, 0.008, white)
    }
    for (let i = 0; i < 2; i++) pack(0.029 + i * 0.233, shelf[3], 0.056, 0.216, 0.202, 0.311, ice)
    pack(0.631, shelf[3], 0.018, 0.377, 0.246, 0.382, teal)
    plant(-0.546, shelf[4], 0.014, 0.197, blueberry)
    for (let j = 0; j < 3; j++) {
      const x = -0.133 + 0.378 * j
      pack(x, shelf[4], -0.011, 0.341, 0.373, 0.404, j === 1 ? 0x919fb4 : cream)
      box(x, shelf[4] + 0.352, -0.01, 0.35, 0.052, 0.408, white, matte, 0.009)
    }
  })
}
function cast(x, y, z, rot = 0, size = 1, c = white) {
  group(
    x,
    y,
    z,
    rot,
    () => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 13 - 0.5) * PI
        const x = 0.138 * sin(a),
          q = 0.168 * cos(a) - 0.064
        box(x, 0.028, q, 0.064, 0.05, 0.077, c, ceramic, 0.014, [0, a, 0])
        ball(x, 0.061, q, 0.029, 0.041, 0.035, 0xfff8ea, ceramic, [0, a, 0], 7)
      }
    },
    size,
  )
}
function printer() {
  group(2.676, 0.905, -3.368, 0.118, () => {
    for (const x of [-0.215, 0.215])
      for (const z of [-0.194, 0.194]) cylinder(x, 0.018, z, 0.041, 0.035, rubber, matte)
    box(0, 0.141, 0, 0.624, 0.235, 0.597, 0x1f3548, ceramic, 0.039)
    box(0, 0.259, 0, 0.635, 0.04, 0.61, steel, chrome, 0.016)
    box(0, 0.144, 0.302, 0.227, 0.128, 0.016, 0x4ea2ec, display, 0.006)
    box(-0.027, 0.158, 0.311, 0.111, 0.024, 0.004, 0xd4e7ff, neon)
    box(0, 0.118, 0.311, 0.166, 0.012, 0.004, 0x5cdbef, display)
    cylinder(0.208, 0.124, 0.31, 0.035, 0.025, steel, chrome, 0.033, [PI / 2, 0, 0], 13)
    box(0, 0.307, 0, 0.538, 0.065, 0.491, 0x344354, ceramic, 0.014)
    box(0, 0.339, 0, 0.451, 0.026, 0.403, 0xec9741, neon, 0.012)
    for (const x of [-0.089, 0.089]) bar([x, 0.351, -0.215], [x, 0.885, -0.215], 0.031, steel, chrome)
    box(0, 0.711, -0.089, 0.134, 0.097, 0.285, navy, ceramic, 0.014)
    box(0, 0.639, 0.018, 0.382, 0.063, 0.364, steel, chrome, 0.022)
    group(0, 0.606, 0, [PI, 0, 0], () => cast(0, 0, 0, 0, 0.853, ice))
    box(0, 0.611, 0, 0.615, 0.674, 0.588, 0xf57817, amber, 0.035)
    box(0, 0.949, 0, 0.584, 0.024, 0.557, 0xda5715, ceramic, 0.011)
    lamp(0, 0.423, 0.244, 0.114, 0xff9440, 0.194, 0.071)
  })
}
function station() {
  // Workbench, monitor, input devices, casts, task light and a resin printer.
  box(3.853, 0.854, -3.286, 2.93, 0.102, 1.011, 0xfffbf1, stone, 0.029, 0, 0.065)
  drawers(2.782, 0.112, -3.273, 0.746, 0.698, 0.855, 3, cream)
  drawers(4.852, 0.112, -3.273, 0.768, 0.698, 0.855, 2, cream)
  for (const x of [2.786, 4.85]) box(x, 0.055, -3.274, 0.674, 0.11, 0.725, wood, oak, 0.014)
  box(3.823, 0.702, -3.296, 1.423, 0.176, 0.787, cream, ceramic, 0.019)
  box(3.823, 0.67, -2.889, 0.579, 0.019, 0.036, steel, chrome, 0.005)
  box(3.85, 0.796, -2.801, 2.735, 0.02, 0.02, 0xffcd86, light)
  lamp(3.883, 0.653, -2.656, 0.205, 0xffc276, 0.194, 0.097)
  printer()
  monitor(3.845, 0.905, -3.324, -0.019, 'scan', 1.272)
  lamp(3.813, 1.438, -3.142, 0.153, 0x6ab8ff, 0.251, 0.079)
  cast(3.279, 0.905, -2.998, 0.233, 0.94)
  cast(4.694, 0.905, -3.013, -0.509, 0.841, 0xc0dced)
  book(4.917, 0.906, -3.421, 0.41, 0.328, 0.04, blueberry, 0.208)
  book(4.896, 0.948, -3.44, 0.399, 0.324, 0.051, glacier, -0.069)
  group(5.115, 0.905, -3.556, -1.29, () => {
    cylinder(0, 0.033, 0, 0.137, 0.063, navy, ceramic)
    cylinder(0, 0.319, 0, 0.021, 0.573, brass, gold)
    ball(0, 0.61, 0, 0.051, 0.05, 0.05, brass, gold)
    bar([0, 0.61, 0], [0.008, 0.98, 0.229], 0.019, brass, gold)
    bar([0.008, 0.98, 0.229], [0, 0.984, 0.655], 0.018, brass, gold)
    group(0.003, 0.945, 0.674, [0.342, 0, 0.03], () => {
      turned(
        0,
        0,
        0,
        [
          [0.161, -0.126],
          [0.175, -0.123],
          [0.172, -0.083],
          [0.08, 0.054],
          [0.053, 0.068],
          [0.002, 0.066],
        ],
        0x235aba,
        ceramic,
        21,
      )
      cylinder(0, -0.121, 0, 0.157, 0.021, 0xffe6bc, light)
    })
    lamp(0.002, 0.79, 0.643, 0.205, 0xffde9d, 0.121, 0.19)
  })
  stool(3.781, -2.045, 0x236bcc, 0.605, PI - 0.16)
}
function trolley() {
  group(1.237, 0, -1.558, -0.373, () => {
    for (const x of [-0.419, 0.419])
      for (const z of [-0.25, 0.25]) {
        cylinder(x, 0.069, z, 0.062, 0.041, rubber, matte, 0.062, [PI / 2, 0, 0], 11)
        cylinder(x, 0.069, z, 0.031, 0.053, steel, chrome, 0.031, [PI / 2, 0, 0], 11)
        bar([x, 0.123, z], [x, 1.038, z], 0.024, steel, chrome)
      }
    for (const x of [-0.419, 0.419])
      pipe(
        [
          [x, 1.032, -0.25],
          [x, 1.159, -0.262],
          [x, 1.208, 0],
          [x, 1.159, 0.262],
          [x, 1.032, 0.25],
        ],
        0.022,
        steel,
        chrome,
      )
    for (const [i, y] of [0.196, 0.587, 0.991].entries()) {
      box(0, y, 0, 0.932, 0.044, 0.575, ice, ceramic, 0.019)
      for (const z of [-0.267, 0.267])
        box(0, y + 0.045, z, 0.897, 0.054, 0.03, i === 2 ? blueberry : lagoon, ceramic, 0.014)
    }
    for (let i = 0; i < 3; i++)
      pack(-0.265 + i * 0.265, 0.22, 0, 0.245, 0.238, 0.397, [blueberry, ice, lagoon][i])
    for (let i = 0; i < 2; i++) {
      pack(-0.176 + i * 0.354, 0.609, 0.014, 0.325, 0.125, 0.373, [ice, teal][i])
      pack(-0.176 + i * 0.354, 0.737, 0.014, 0.325, 0.129, 0.373, [ice, teal][i])
    }
    cast(-0.154, 1.015, 0.034, 0.268, 1.084)
    book(0.168, 1.024, -0.027, 0.246, 0.274, 0.039, 0x739add, 0.064)
    book(0.18, 1.064, -0.017, 0.235, 0.264, 0.039, cream, 0.084)
  })
}
export function laboratory() {
  room(4, () => {
    supplies()
    station()
    trolley()
    plant(4.954, 0, -1.151, 0.917, cream)
  })
}
