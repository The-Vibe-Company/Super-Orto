// Centimetre-scale architectural model. Everything here is authored in metres.
// Local +z points towards the near, open edge. Geometry is generated offline.
import { readFileSync, writeFileSync } from 'node:fs'
import {
  BufferGeometry,
  Float32BufferAttribute,
  Color,
  Matrix4,
  Matrix3,
  Euler,
  Vector3,
  Quaternion,
  SphereGeometry,
  CylinderGeometry,
  TorusGeometry,
  CatmullRomCurve3,
  TubeGeometry,
  LatheGeometry,
  Vector2,
  ExtrudeGeometry,
  ShapePath,
} from 'three'
import fontkit from '@pdf-lib/fontkit'

export const TAU = Math.PI * 2
export const finish = {
  matte: 0,
  ceramic: 1,
  chrome: 2,
  bulb: 3,
  display: 4,
  gold: 5,
  oak: 6,
  cloth: 7,
  glass: 8,
  view: 9,
  neon: 10,
  stone: 11,
  light: 12,
  green: 13,
  ground: 14,
  panel: 15,
  sky: 16,
  sculpture: 17,
  amber: 18,
}
export const {
  matte,
  ceramic,
  chrome,
  bulb,
  display,
  gold,
  oak,
  cloth,
  glass,
  view,
  neon,
  stone,
  light,
  green,
  ground,
  panel,
  sky,
  sculpture,
  amber,
} = finish
export const white = 0xf5f7fa,
  cream = 0xffefda,
  mist = 0xcaddf1,
  blue = 0x1858e1,
  sea = 0x1589c7,
  navy = 0x102c56,
  ice = 0xebf4ff,
  wood = 0xdfac79,
  brass = 0xe5ae67,
  steel = 0x9aafc9,
  rubber = 0x22334b
const up = new Vector3(0, 1, 0)
const vertices = [],
  triangles = [],
  transparent = [],
  lamps = []
let matrix = new Matrix4()
let zone = 0
let seed = 70271
export const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
export const choose = (values) => values[Math.floor(random() * values.length)]
export const point = (...args) => new Vector3(...args)
const quat = (r) =>
  r?.isQuaternion
    ? r
    : new Quaternion().setFromEuler(
        new Euler(...(typeof r === 'number' ? [0, r, 0] : r || [0, 0, 0]), 'YXZ'),
      )
const transform = (x, y, z, rotation, sizes) =>
  new Matrix4().compose(point(x, y, z), quat(rotation), point(...sizes))

export function group(x, y, z, rotation, fn, scale = 1) {
  const before = matrix
  matrix = matrix
    .clone()
    .multiply(transform(x, y, z, rotation, Array.isArray(scale) ? scale : [scale, scale, scale]))
  fn()
  matrix = before
}
export function room(index, fn) {
  const before = zone
  zone = index
  fn()
  zone = before
}
export function lamp(x, y, z, power = 1, colour = 0xffc882, radius = 0.14, day = 0.012) {
  const p = point(x, y, z).applyMatrix4(matrix)
  lamps.push(...p.toArray(), ...new Color(colour).toArray(), power, radius, day)
}
const vector = new Vector3(),
  norm = new Vector3()
export function shape(mesh, x, y, z, tint, material = matte, rotation = 0, sizes = [1, 1, 1]) {
  const transformMatrix = matrix.clone().multiply(transform(x, y, z, rotation, sizes))
  const normalMatrix = new Matrix3().getNormalMatrix(transformMatrix)
  const { position, normal } = mesh.attributes,
    index = mesh.index
  const indices = material === glass || material === amber ? transparent : triangles
  const colour = new Color(tint).toArray()
  const lookup = new Map(),
    ids = []
  for (let i = 0; i < position.count; i++) {
    vector.fromBufferAttribute(position, i).applyMatrix4(transformMatrix)
    norm.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix)
    // Weld UV seams in the primitives before lighting. The shader uses world positions.
    const key = [...vector.toArray(), ...norm.toArray()].map((v) => Math.round(v * 1e5)).join('/')
    let v = lookup.get(key)
    if (v === undefined) {
      v = vertices.length / 11
      lookup.set(key, v)
      vertices.push(vector.x, vector.y, vector.z, norm.x, norm.y, norm.z, ...colour, material, zone)
    }
    ids.push(v)
  }
  for (let i = 0; i < (index?.count || position.count); i += 3) {
    const a = ids[index ? index.getX(i) : i],
      b = ids[index ? index.getX(i + 1) : i + 1],
      c = ids[index ? index.getX(i + 2) : i + 2]
    if (a !== b && b !== c && a !== c) indices.push(a, b, c)
  }
  mesh.dispose()
}
export function surface(points, idx, normals) {
  const geom = new BufferGeometry()
  geom.setAttribute('position', new Float32BufferAttribute(points, 3))
  geom.setIndex(idx)
  if (normals) geom.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  else geom.computeVertexNormals()
  return geom
}

// Rounded boxes with denser areas for soft baked shadows on long straight faces.
// Surfaces are indexed directly. Thin shelves get only the bevel segments they need.
export function box(x, y, z, w, h, d, c, mat = matte, r = 0, rot = 0, step = 0.165) {
  const positions = [],
    idx = [],
    normals = []
  r = Math.min(w * 0.499, h * 0.499, d * 0.499, r)
  const dim = [w, h, d],
    core = dim.map((a) => a / 2 - r)
  const segments = r >= 0.08 ? 3 : r >= 0.027 ? 2 : r > 0 ? 1 : 0
  const coords = core.map((a, k) => {
    const rows = []
    for (let i = 0; i < segments; i++) rows.push(-dim[k] / 2 + (r * i) / segments)
    const n = Math.max(1, Math.ceil((a * 2) / step))
    for (let i = 0; i <= n; i++) rows.push(a * ((i * 2) / n - 1))
    for (let i = 1; i <= segments; i++) rows.push(a + (r * i) / segments)
    return rows
  })
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1]) {
      const i = (axis + 1) % 3,
        j = (axis + 2) % 3
      const a = coords[i],
        b = coords[j],
        off = positions.length / 3
      // Do not subdivide buried undersides on large bases.
      if (axis === 1 && side === -1 && mat === ground) continue
      for (let t = 0; t < b.length; t++)
        for (let s = 0; s < a.length; s++) {
          const p = [0, 0, 0]
          p[axis] = (side * dim[axis]) / 2
          p[i] = a[s]
          p[j] = b[t]
          const q = p.map((v, k) => Math.max(-core[k], Math.min(core[k], v)))
          const n = p.map((v, k) => v - q[k])
          if (!r) n[axis] = side
          const length = Math.hypot(...n) || 1
          for (let k = 0; k < 3; k++) {
            positions.push(q[k] + (r * n[k]) / length)
            normals.push(n[k] / length)
          }
          if (!s || !t) continue
          const v = off + t * a.length + s,
            l = v - 1,
            m = v - a.length,
            bottom = m - 1
          if (side === 1) idx.push(bottom, m, v, bottom, v, l)
          else idx.push(bottom, v, m, bottom, l, v)
        }
    }
  shape(surface(positions, idx, normals), x, y, z, c, mat, rot)
}
export function cylinder(x, y, z, r, h, c, mat = matte, rt = r, rot = 0, n = 20) {
  shape(new CylinderGeometry(rt, r, h, n, Math.max(1, Math.ceil(h / 0.23))), x, y, z, c, mat, rot)
}
export function bar(a, b, r, c, mat = matte, r2 = r, n = 12) {
  const start = point(...a),
    end = point(...b),
    dir = end.clone().sub(start)
  const length = dir.length()
  if (length < 0.00001) return
  const mid = start.lerp(end, 0.5)
  cylinder(
    mid.x,
    mid.y,
    mid.z,
    r,
    length,
    c,
    mat,
    r2,
    new Quaternion().setFromUnitVectors(up, dir.normalize()),
    n,
  )
}
export function ball(x, y, z, a, b, d, c, mat = matte, rot = 0, n = 16) {
  shape(new SphereGeometry(1, n, Math.max(6, Math.round(n * 0.6))), x, y, z, c, mat, rot, [a, b, d])
}
export function ring(
  x,
  y,
  z,
  r,
  thick,
  c,
  mat = matte,
  rot = [Math.PI / 2, 0, 0],
  arc = TAU,
  n = 30,
  radial = 7,
) {
  shape(new TorusGeometry(r, thick, radial, n, arc), x, y, z, c, mat, rot)
}
export function turned(x, y, z, profile, c, mat = matte, n = 26, rot = 0, arc = TAU) {
  shape(
    new LatheGeometry(
      profile.map((p) => new Vector2(...p)),
      n,
      0,
      arc,
    ),
    x,
    y,
    z,
    c,
    mat,
    rot,
  )
}
export function pipe(path, r, c, mat = matte, n = 16) {
  const line = new CatmullRomCurve3(path.map((v) => point(...v)))
  shape(new TubeGeometry(line, n, r, 7, false), 0, 0, 0, c, mat)
}
export function board(outline, x, y, z, depth, c, mat = matte, rot = 0, bevel = 0.004) {
  const mesh = new ExtrudeGeometry(outline, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  })
  shape(mesh, x, y, z, c, mat, rot)
}
let face
export function lettering(text, x, y, z, height, c, mat = matte, rot = 0) {
  face ??= fontkit.create(
    readFileSync('node_modules/@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff'),
  )
  const { glyphs, positions } = face.layout(text)
  const scale = height / face.capHeight
  const width = positions.reduce((n, p) => n + p.xAdvance, 0) * scale
  group(x, y, z, rot, () => {
    let offset = -width / 2
    for (const [i, g] of glyphs.entries()) {
      const path = new ShapePath()
      for (const { command, args } of g.path.commands) {
        if (command === 'closePath') {
          path.currentPath?.closePath()
          continue
        }
        const op = command === 'quadraticCurveTo' ? 'quadraticCurveTo' : command
        const values = args.map((v, k) => v * scale + (k % 2 ? 0 : offset))
        path[op](...values)
      }
      const shapes = path.toShapes(false)
      if (shapes.length) {
        shape(
          new ExtrudeGeometry(shapes, { depth: 0.006, bevelEnabled: false, curveSegments: 4 }),
          0,
          0,
          0,
          c,
          mat,
        )
      }
      offset += positions[i].xAdvance * scale
    }
  })
}
export function logo(x, y, z, size, c, mat = light, rot = 0) {
  group(
    x,
    y,
    z,
    rot,
    () => {
      for (const [r, offset] of [
        [0.42, 0.09],
        [0.217, 0.16],
      ]) {
        ring(0, offset, 0, r, 0.059, c, mat, [0, 0, Math.PI], Math.PI, 21)
        for (const side of [-1, 1]) ball(side * r, offset, 0, 0.059, 0.059, 0.059, c, mat, 0, 10)
      }
    },
    size,
  )
}
export function exportScene(file) {
  const header = new Uint32Array([
    vertices.length / 11,
    triangles.length,
    transparent.length,
    lamps.length / 9,
  ])
  console.log('Sommets, indices opaques, transparents, lampes', Array.from(header))
  const payload = [
    header,
    new Float32Array(vertices),
    new Uint32Array(triangles),
    new Uint32Array(transparent),
    new Float32Array(lamps),
  ]
  writeFileSync(file, Buffer.concat(payload.map((v) => Buffer.from(v.buffer))))
}
