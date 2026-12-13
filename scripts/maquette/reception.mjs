import {
  box,
  cylinder,
  ring,
  bar,
  ball,
  lamp,
  logo,
  group,
  room,
  TAU,
  white,
  cream,
  brass,
  navy,
  ice,
  blue,
  steel,
  chrome,
  ceramic,
  gold,
  oak,
  stone,
  light,
  cloth,
  turned,
} from './geometry.mjs'
import { plant, olive, bouquet, book, stool, monitor } from './props.mjs'
const { cos, sin, PI } = Math
function racetrack(x, y, z, run, r, h, c, material) {
  group(x, y, z, 0, () => {
    box(0, 0, 0, run, h, r * 2, c, material, 0, 0, 0.108)
    for (const s of [-1, 1]) {
      const coords = [
        [0.001, -h / 2],
        [r - 0.006, -h / 2],
        [r, -h / 2 + 0.006],
        [r, h / 2 - 0.006],
        [r - 0.006, h / 2],
      ]
      for (let f = 1; f <= 5; f++) coords.push([(r - 0.006) * (1 - 0.199 * f), h / 2])
      turned((s * run) / 2, 0, 0, coords, c, material, 26, s === 1 ? 0 : PI, PI)
    }
  })
}
function counter() {
  group(-2.87, 0, 2.067, 0, () => {
    racetrack(0, 0.068, 0, 2.49, 0.409, 0.136, 0x96643e, oak)
    racetrack(0, 0.111, 0, 2.49, 0.435, 0.047, 0xffd883, light)
    racetrack(0, 0.539, 0, 2.49, 0.421, 0.807, 0xc58a56, oak)
    for (let i = 0; i < 42; i++) {
      const x = -1.228 + i * (2.456 / 41)
      box(x, 0.545, 0.421, 0.044, 0.81, 0.041, 0xe9b678, oak, 0.012, 0, 0.45)
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 19; i++) {
        const a = 0.105 + (i * (PI - 0.153)) / 19
        box(
          s * (1.245 + 0.422 * sin(a)),
          0.545,
          0.422 * cos(a),
          0.044,
          0.81,
          0.041,
          0xe9b678,
          oak,
          0.011,
          a * s,
          0.45,
        )
      }
    racetrack(0, 0.971, 0, 2.49, 0.464, 0.104, 0xfff9ee, stone)
    racetrack(0, 1.027, 0, 2.49, 0.468, 0.026, cream, ceramic)
    logo(0.824, 0.573, 0.476, 0.554, white, ceramic)
    monitor(-0.21, 1.042, 0.061, PI + 0.06, 'agenda', 0.898)
    bouquet(-1.154, 1.04, 0.135, 0.923, 0x4d83cb)
    // Appointment cards and payment terminal.
    book(0.56, 1.041, 0.133, 0.244, 0.269, 0.035, 0x8db8ec, 0.143)
    book(0.52, 1.08, 0.157, 0.252, 0.281, 0.024, 0xfcf7ec, 0.067)
    group(1.186, 1.042, 0.17, 0.33, () => {
      box(0, 0.058, 0, 0.17, 0.089, 0.235, navy, ceramic, 0.028, [0.29, 0, 0])
      box(0, 0.113, -0.028, 0.138, 0.016, 0.107, 0x69bcfa, 4, 0.004, [0.29, 0, 0])
      for (let i = 0; i < 3; i++) box(0, 0.09 - 0.006 * i, 0.053 + 0.018 * i, 0.118, 0.007, 0.01, ice)
    })
    for (let i = 0; i < 3; i++) lamp(-0.99 + i * 0.99, 0.129, 0.505, 0.092, 0xffbe72, 0.12, 0.19)
    stool(-0.18, -0.878, 0x345593, 0.602, 0.43)
  })
}
function loungeChair(x, z, yaw, c = blue, size = 1) {
  group(
    x,
    0,
    z,
    yaw,
    () => {
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          bar([a * 0.344, 0.016, b * 0.318], [a * 0.293, 0.326, b * 0.262], 0.022, brass, gold, 0.016)
      box(0, 0.411, 0, 0.79, 0.219, 0.82, c, cloth, 0.106)
      box(0, 0.519, 0.04, 0.729, 0.112, 0.735, c, cloth, 0.052)
      turned(
        0,
        0.33,
        -0.017,
        [
          [0.358, 0.002],
          [0.447, 0.023],
          [0.482, 0.059],
          [0.492, 0.46],
          [0.479, 0.523],
          [0.439, 0.556],
          [0.39, 0.548],
          [0.355, 0.5],
          [0.348, 0.339],
          [0.358, 0.002],
        ],
        c,
        cloth,
        40,
        PI * 0.388,
        PI * 1.224,
      )
      for (const side of [-1, 1]) {
        const a = PI * 0.388 * side
        ball(0.416 * sin(a), 0.597, -0.017 + 0.416 * cos(a), 0.069, 0.263, 0.074, c, cloth, 0, 14)
      }
      box(0, 0.758, -0.303, 0.591, 0.36, 0.19, c, cloth, 0.088, [-0.175, 0, 0])
    },
    size,
  )
}
function sofa() {
  // Curved bench upholstered in pale blue, three separate seat cushions.
  group(3.38, 0, 2.694, 0.055, () => {
    for (const side of [-1, 1])
      for (const zz of [-1, 1])
        bar([0.91 * side, 0.02, 0.264 * zz], [0.87 * side, 0.33, 0.23 * zz], 0.022, brass, gold, 0.025)
    const frost = 0x9acabf,
      cover = 0x689aca
    racetrack(0, 0.269, 0, 1.94, 0.449, 0.229, cover, cloth)
    for (let k = -1; k <= 1; k++) {
      const tilt = -k * 0.13
      group(k * 0.824, 0, 0.034 - k * k * 0.034, tilt, () => {
        box(0, 0.459, 0.007, 0.838, 0.194, 0.761, 0xa0c9ef, cloth, 0.094)
        box(0, 0.692, 0.357, 0.878, 0.69, 0.266, 0x80afe0, cloth, 0.13, [0.118, 0, 0])
      })
    }
    for (const s of [-1, 1]) {
      box(s * 1.236, 0.564, 0.033, 0.247, 0.552, 0.861, 0x80afe0, cloth, 0.118, [
        0,
        -0.074 * s,
        0.042 * s,
      ])
      box(s * 0.895, 0.793, 0.048, 0.464, 0.464, 0.219, s === 1 ? cream : 0x1748a6, cloth, 0.108, [
        0.19,
        -0.37 * s,
        0.205 * s,
      ])
    }
    box(0.424, 0.761, 0.077, 0.423, 0.425, 0.204, frost, cloth, 0.099, [0.246, -0.15, -0.215])
  })
}
function coffeeTable(x, z, r, h, c) {
  turned(
    x,
    0,
    z,
    [
      [0.001, 0.01],
      [r * 0.7, 0.01],
      [r * 0.715, 0.049],
      [r * 0.697, h * 0.27],
      [r * 0.496, h * 0.84],
      [r * 0.88, h - 0.061],
      [r, h - 0.036],
      [r, h - 0.018],
      [r * 0.97, h],
      [r * 0.72, h],
      [r * 0.5, h],
      [r * 0.26, h],
      [0.001, h],
    ],
    c,
    stone,
    42,
  )
}
export function reception() {
  room(1, () => {
    counter()
    olive(-4.688, 0.971, 0.947)
    plant(-4.709, 0, 3.456, 0.735, cream)
    // Sign at the boundary between the foyer and the treatment room.
    room(5, () => {
      box(-1.577, 0.441, 0.16, 0.133, 0.883, 0.103, brass, gold, 0.021)
      box(-1.577, 0.95, 0.16, 0.495, 0.394, 0.071, navy, ceramic, 0.029)
      logo(-1.58, 0.968, 0.204, 0.279, ice)
      box(-1.577, 0.038, 0.16, 0.378, 0.06, 0.298, brass, gold, 0.025)
    })
  })
  room(2, () => {
    // Handwoven rug with two lines of binding.
    group(
      3.146,
      0.018,
      2.01,
      -0.065,
      () => {
        cylinder(0, 0, 0, 1.633, 0.019, 0xe1b789, cloth, 1.633, 0, 68)
        turned(
          0,
          0.02,
          0,
          Array.from({ length: 41 }, (_, k) => [(1.584 * (40 - k)) / 40 + 0.0001, 0]),
          0xffe6c6,
          cloth,
          114,
        )
        ring(0, 0.022, 0, 1.51, 0.013, 0x9ac4dc, cloth, undefined, TAU, 70, 6)
        ring(0, 0.024, 0, 1.474, 0.008, 0xd29972, cloth, undefined, TAU, 70, 5)
      },
      [1.235, 1, 0.889],
    )
    sofa()
    loungeChair(1.294, 1.36, 1.075, 0x1851bd, 1.064)
    loungeChair(4.567, 1.154, -1.077, 0x2559b3, 1.087)
    coffeeTable(2.789, 1.565, 0.558, 0.469, 0xdaad79)
    coffeeTable(3.505, 1.852, 0.335, 0.313, white)
    book(2.797, 0.471, 1.558, 0.32, 0.422, 0.051, 0x1b5acd, 0.03)
    book(2.813, 0.524, 1.579, 0.315, 0.398, 0.037, 0x729bdc, 0.19)
    plant(3.502, 0.315, 1.855, 0.247, blue)
    plant(5.017, 0, 3.376, 0.85, 0xf4eee1)
    plant(1.043, 0, 3.421, 0.52, 0xf6e6c8)
    // Freestanding call screen, facing the lounge.
    room(5, () =>
      group(2.762, 0, 0.487, 0, () => {
        box(0, 0.038, 0, 0.704, 0.068, 0.333, steel, chrome, 0.024)
        box(0, 0.612, 0, 0.094, 1.19, 0.084, steel, chrome, 0.018)
        box(0, 1.362, 0, 1.18, 0.669, 0.068, navy, ceramic, 0.033)
        box(0, 1.362, 0.037, 1.124, 0.616, 0.014, 0x133490, 4)
        logo(-0.301, 1.385, 0.057, 0.353, white, light)
        for (let i = 0; i < 3; i++) {
          box(
            0.2,
            1.489 - i * 0.121,
            0.054,
            0.451,
            0.065,
            0.008,
            i === 0 ? 0xd4f8ff : 0x6391fd,
            4,
            0.003,
          )
          box(0.405, 1.489 - i * 0.121, 0.062, 0.032, 0.04, 0.009, i === 0 ? 0x2defb9 : 0x366ae6, 4)
        }
        lamp(0, 1.41, 0.349, 0.23, 0x6ab7ff, 0.27)
      }),
    )
  })
}
