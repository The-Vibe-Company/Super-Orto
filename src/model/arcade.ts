import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'

// Original illustrative model. Coordinates are arbitrary drawing units. This is not a scan or an appliance.
const half = [
  // transverse position, depth, crown rotation, width, thickness, height
  [4.23, 22.4, 0.155, 8.48, 6.1, 10.6],
  [11.53, 20.07, 0.445, 6.98, 6.22, 9.43],
  [17.63, 16.12, 0.813, 7.53, 7.4, 10.67],
  [21.93, 10.13, 1.128, 7.12, 8.7, 8.83],
  [24.32, 3.33, 1.343, 7.21, 8.79, 8.19],
  [25.7, -5.62, 1.5, 10.78, 10.81, 7.85],
  [26.13, -16.24, 1.62, 10.27, 10.13, 7.44],
]
const upper = [...half, [25.42, -26, 1.71, 9.32, 9.87, 7.09]]
const lower = [
  [2.79, 19.53, 0.127, 5.55, 5.75, 9.3],
  [8.52, 18.3, 0.32, 5.98, 5.65, 9.27],
  [14.43, 15.63, 0.66, 6.86, 7.19, 10.02],
  [19.1, 10.58, 0.99, 7.28, 7.67, 8.52],
  [22.1, 3.8, 1.3, 7.5, 8.1, 8.0],
  [23.91, -5.43, 1.52, 11.5, 10.3, 7.73],
  [24.24, -16.3, 1.62, 10.58, 10.2, 7.45],
  [23.57, -26.44, 1.7, 9.7, 9.2, 7.1],
]
// The temporary dentition has two molars per quadrant and no premolars.
const youngUpper = [
  [3.42, 17.7, 0.16, 6.85, 5.74, 7.01],
  [9.44, 15.94, 0.44, 5.83, 5.3, 6.67],
  [14.48, 12.21, 0.89, 6.73, 6.54, 7.52],
  [18.06, 5.41, 1.29, 8.35, 8.4, 6.1],
  [19.61, -3.72, 1.52, 10.12, 9.32, 6.14],
]
const youngLower = [
  [2.21, 15.94, 0.11, 4.41, 4.8, 6.41],
  [6.91, 14.79, 0.35, 5.21, 5.13, 6.64],
  [11.77, 11.91, 0.77, 6.12, 6.01, 7.19],
  [15.59, 5.32, 1.23, 8.65, 8.37, 5.9],
  [17.36, -4.25, 1.53, 10.57, 9.63, 6.09],
]

function row(profile: number[][], top = true, temporary = false) {
  return [-1, 1].flatMap((sign) => {
    const side = top ? (sign < 0 ? 1 : 2) : sign < 0 ? 4 : 3
    const part = profile.map(([x, z, angle, width, depth, height], i) => ({
      sign,
      index: temporary && i >= 3 ? i + 2 : i,
      id: (side + (temporary ? 4 : 0)) * 10 + i + 1,
      center: new Vector3(x * sign, 0, z),
      angle: sign * angle,
      width,
      depth,
      height,
    }))
    return sign < 0 ? part.reverse() : part
  })
}
const teeth = row(half)
type Tooth = (typeof teeth)[number]
const rounded = (x: number, p: number) => Math.sign(x) * Math.abs(x) ** p
const bell = (x: number, z: number, r = 0.41) => Math.exp(-(x * x + z * z) / (r * r))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (t: number) => Math.min(1, Math.max(0, t))

// A sequence of closed cross-sections. Shared vertices keep the transition between sections smooth.
function rings(
  count: number,
  sides: number,
  point: (u: number, t: number) => [Vector3, Color],
  flip = false,
) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  for (let i = 0; i < count; i++)
    for (let j = 0; j < sides; j++) {
      const [p, c] = point((j * 2 * Math.PI) / sides, i / (count - 1))
      positions.push(p.x, p.y, p.z)
      colors.push(c.r, c.g, c.b)
      if (i < count - 1) {
        const a = i * sides + j,
          b = a + sides,
          d = i * sides + ((j + 1) % sides),
          c = d + sides
        if (flip) indices.push(a, c, b, a, d, c)
        else indices.push(a, b, c, a, c, d)
      }
    }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
const enamel = new Color('#fffcf4'),
  neck = new Color('#d9bfa8'),
  edge = new Color('#edf6ff')
function crown({ index: i, width, depth, height, sign }: Tooth) {
  const front = i < 3,
    canine = i === 2,
    molar = i >= 5
  const cross = front ? 0.68 : molar ? 0.61 : 0.82
  // Height, mesiodistal radius, buccolingual radius, forward displacement.
  const profile = [
    [-0.38, 0.03, 0.03, 0],
    [-0.34, 0.53, 0.58, 0],
    [-0.2, 0.69, 0.79, 0],
    [0.01, 0.795, 0.91, 0],
    [0.17, 0.865, 0.99, 0.015],
    [0.34, 0.935, 1, 0.032],
    [0.55, 0.977, front ? 0.8 : 0.99, front ? 0.18 : 0.02],
    [0.71, 1, front ? 0.6 : 0.935, front ? 0.33 : 0.035],
    [0.82, front ? 0.99 : 0.958, front ? (canine ? 0.49 : 0.38) : 0.85, front ? 0.45 : 0.03],
    [0.9, front ? 0.982 : 0.83, front ? (canine ? 0.34 : 0.24) : 0.73, front ? 0.55 : 0.02],
    [0.965, front ? 0.927 : 0.67, front ? 0.175 : 0.59, front ? 0.59 : 0.01],
    [0.995, front ? 0.853 : 0.53, front ? 0.102 : 0.47, front ? 0.6 : 0],
    [1, front ? 0.735 : 0.38, front ? 0.042 : 0.34, front ? 0.6 : 0],
    [1, front ? 0.56 : 0.26, front ? 0.025 : 0.23, front ? 0.6 : 0],
    [1, front ? 0.32 : 0.13, front ? 0.014 : 0.116, front ? 0.6 : 0],
    [1, 0.0001, 0.0001, front ? 0.6 : 0],
  ]
  return rings(profile.length, 40, (u, t) => {
    const [h, rx, rz, offset] = profile[Math.round(t * (profile.length - 1))]
    const x = rounded(Math.cos(u), cross) * rx
    const z = rounded(Math.sin(u), cross) * rz
    let y = h
    const tip = clamp((h - 0.57) / 0.38)
    let forward = z + offset
    if (front) {
      const deflection = canine
        ? 0.205 * Math.pow(Math.abs(x - 0.05 * sign), 1.25)
        : 0.045 * x * x + 0.02 * sign * x
      y -= tip * deflection
      forward += 0.037 * Math.cos(x * 7) * Math.sin(h * Math.PI) * Math.max(0, z)
      if (!canine) y += tip * 0.009 * Math.cos(x * 8.6)
      if (z < 0) forward += 0.067 * Math.sin(h * Math.PI) * Math.cos(x * 3.4)
    } else {
      const r = Math.hypot(x, z)
      const lobes = molar
        ? 0.22 * bell(x - 0.46, z - 0.46) +
          0.205 * bell(x + 0.45, z - 0.5) +
          0.2 * bell(x - 0.53, z + 0.43) +
          0.206 * bell(x + 0.46, z + 0.46) +
          0.087 * bell(x + 0.11, z + 0.61, 0.3)
        : 0.25 * bell(x, z - 0.56, 0.44) +
          0.21 * bell(x, z + 0.53, 0.4) +
          0.045 * bell(x - 0.57, z) +
          0.045 * bell(x + 0.56, z)
      const valleys = molar
        ? 0.065 * Math.exp(-45 * z * z) + 0.045 * Math.exp(-60 * x * x)
        : 0.056 * Math.exp(-48 * z * z)
      const cap = 0.78 + lobes - valleys + 0.025 * Math.cos(x * 7) * Math.cos(z * 5) + 0.02 * r
      y = lerp(h, cap, clamp((h - 0.69) / 0.27))
      y += 0.016 * tip * sign * x
      forward += 0.027 * Math.cos(x * 6.6) * Math.sin(h * Math.PI) * z
    }
    const shade = clamp((y + 0.05) * 1.48)
    const color = neck
      .clone()
      .lerp(enamel, shade)
      .lerp(edge, front ? 0.34 * tip : 0.04)
    color.multiplyScalar(0.8 + 0.2 * shade - 0.21 * Math.pow(Math.abs(x), 5))
    return [new Vector3(x * width * 0.5, height * y, depth * 0.5 * forward), color]
  })
}
function gingiva(arch: Tooth[], unit: number) {
  const centers = arch.map((t) => t.center)
  const segments = arch.length + 1
  const curve = new CatmullRomCurve3(
    [
      centers[0].clone().add(new Vector3(0, 0, -6)),
      ...centers,
      centers[centers.length - 1].clone().add(new Vector3(0, 0, -6)),
    ],
    false,
    'catmullrom',
    0.49,
  )
  const inner = new Color('#a85465'),
    wall = new Color('#d77f85'),
    rim = new Color('#e99b98')
  return rings(231, 36, (u, t) => {
    const path = curve.getPoint(t)
    const tangent = curve.getTangent(t).normalize()
    const outward = new Vector3(-tangent.z, 0, tangent.x)
    const edgeDistance = Math.min(t, 1 - t) * segments
    const taper = Math.sqrt(Math.max(0.0000001, 1 - Math.max(0, 1 - edgeDistance) ** 2))
    const phase = t * segments
    const bump = -Math.cos(phase * 2 * Math.PI)
    const slant = rounded(Math.cos(u), 0.69),
      vertical = rounded(Math.sin(u), 0.66)
    const top = clamp((vertical + 0.3) / 1.3)
    const blend = clamp((edgeDistance - 1) / 5)
    const width = lerp(6.78, 5, blend)
    const displacement = width * slant * (1 - 0.12 * top) + 0.2 * bump * (1 - top * 0.8)
    const y = vertical * 5.8 + Math.pow(top, 2) * (0.72 * bump - 0.55 * Math.abs(slant))
    const p = path.clone().addScaledVector(outward, (displacement - 1.1) * taper * unit)
    p.y = (-4.15 + y * taper) * unit
    const color = inner
      .clone()
      .lerp(wall, clamp((vertical + 1.1) * 0.84))
      .lerp(rim, top * top * 0.75)
    color.multiplyScalar(1 - 0.38 * top ** 3 + 0.04 * bump * top)
    return [p, color]
  })
}
function assembled(arch: Tooth[], unit: number) {
  const model = new Group()
  const gum = new Mesh(
    gingiva(arch, unit),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: DoubleSide }),
  )
  gum.name = 'Socle'
  model.add(gum)
  for (const tooth of arch) {
    const mesh = new Mesh(
      crown(tooth),
      new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.29,
        metalness: 0.015,
        side: DoubleSide,
      }),
    )
    mesh.position.copy(tooth.center)
    mesh.rotation.y = tooth.angle
    mesh.rotation.x = tooth.index < 2 ? -0.08 : -0.015
    mesh.userData.tooth = tooth.id
    mesh.userData.profile = { height: tooth.height, width: tooth.width, depth: tooth.depth }
    mesh.name = 'Dent ' + tooth.id
    model.add(mesh)
  }
  return model
}
export function illustration() {
  return assembled(teeth, 1)
}

// Keep these 32/20 schematic positions separate from the 14-crown sample
// used by the STL viewer, the landing page and the illustrative aligner.
export function chartArch(top: boolean, temporary: boolean) {
  const profile = temporary ? (top ? youngUpper : youngLower) : top ? upper : lower
  return assembled(row(profile, top, temporary), temporary ? 0.84 : 1)
}

// Decorative relief for the showcase. Its source is always the fourteen
// hand-drawn crowns above. No imported model or measurements enter this path.
export function decorativeRelief() {
  const shells = teeth.map((tooth) => {
    const shape = crown(tooth)
    shape.rotateY(tooth.angle)
    shape.rotateX(tooth.index < 2 ? -0.08 : -0.015)
    shape.translate(tooth.center.x, 0, tooth.center.z)
    const points = shape.getAttribute('position').array as Float32Array<ArrayBuffer>
    const outline = {
      x: tooth.center.x,
      z: tooth.center.z,
      twist: tooth.angle,
      width: tooth.width,
      depth: tooth.depth,
    }
    shape.dispose()
    return { points, ...outline }
  })
  const source = crown(teeth[0])
  const indices = source.index!.array as Uint16Array<ArrayBuffer>
  source.dispose()
  return { shells, indices }
}
