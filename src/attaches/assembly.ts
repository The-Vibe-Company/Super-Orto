import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  TubeGeometry,
  Vector3,
  type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { contactLight } from '../odontogram/contact.ts'
import { illustration } from '../model/arcade.ts'
import { pigments, positions, type Style } from './palette.ts'

// A stylised piece of jewellery on the original fictional cast. Coordinates
// are drawing units. No scan, dental chart or user-supplied geometry is read.
type Solid = Mesh<BufferGeometry, MeshStandardMaterial>
export type Surface = 'chrome' | 'ceramic' | 'enamel' | 'base' | 'band'
function finish(surface: Surface, tint: string, shaded = true) {
  const m = new MeshStandardMaterial({ color: tint, vertexColors: shaded, side: DoubleSide })
  m.name = surface
  return m
}

function clasp() {
  const parts: BufferGeometry[] = []
  function piece(
    w: number,
    h: number,
    d: number,
    r: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    shade: number,
  ) {
    const block = new RoundedBoxGeometry(w, h, d, 2, r)
    block.deleteAttribute('uv')
    block.rotateX(angle)
    block.translate(x, y, z)
    const p = block.getAttribute('position')
    const values: number[] = []
    for (let i = 0; i < p.count; i++) {
      const centre = 1 - 0.31 * Math.exp(-7 * p.getX(i) ** 2) - 0.25 * Math.exp(-6 * p.getY(i) ** 2)
      const occlusion = shade * centre * (0.61 + 0.39 * Math.min(1, p.getZ(i) * 0.67))
      values.push(occlusion, occlusion, occlusion)
    }
    block.setAttribute('color', new Float32BufferAttribute(values, 3))
    parts.push(block)
  }
  piece(3.84, 3.55, 0.54, 0.24, 0, 0, 0.03, 0, 0.68)
  piece(3.03, 2.52, 0.68, 0.18, 0, 0, 0.48, 0, 0.59)
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      piece(1.34, 1.15, 0.88, 0.25, x * 0.811, y * 0.935, 1.07, y * 0.104, 1)
      piece(1.27, 0.53, 0.42, 0.16, x * 0.811, y * 1.25, 1.31, -y * 0.25, 0.97)
    }
  const combined = mergeGeometries(parts)
  const shape = mergeVertices(combined, 0.0001)
  for (const part of parts) part.dispose()
  combined.dispose()
  return shape
}

function elastic() {
  const round = (x: number) => Math.sign(x) * Math.abs(x) ** 0.63
  const path = Array.from({ length: 32 }, (_, i) => {
    const a = (2 * Math.PI * i) / 32
    return new Vector3(
      1.76 * round(Math.cos(a)),
      1.71 * round(Math.sin(a)),
      0.86 + 0.94 * Math.cos(a) ** 6,
    )
  })
  const tube = new TubeGeometry(new CatmullRomCurve3(path, true), 56, 0.45, 14, true)
  const p = tube.getAttribute('position'),
    n = tube.getAttribute('normal')
  const values: number[] = []
  for (let i = 0; i < p.count; i++) {
    const occlusion = Math.min(
      1,
      0.875 + 0.19 * n.getZ(i) + 0.08 * (p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i)),
    )
    values.push(occlusion, occlusion, occlusion)
  }
  tube.setAttribute('color', new Float32BufferAttribute(values, 3))
  return tube
}

function stand(mesh: Solid) {
  const p = mesh.geometry.getAttribute('position')
  const c = mesh.geometry.getAttribute('color')
  const edge = new Color('#92b7f4'),
    deep = new Color('#1839a1')
  const ao = mesh.geometry.getAttribute('contact')
  for (let i = 0; i < c.count; i++) {
    const softness = Math.max(0, Math.min(1, (p.getY(i) + 9) * 0.1))
    const color = deep.clone().lerp(edge, 0.085 + 0.915 * softness)
    color.multiplyScalar((0.4 + 0.68 * c.getX(i)) * (0.21 + 0.79 * ao.getX(i)))
    c.setXYZ(i, color.r, color.g, color.b)
  }
  mesh.material.name = 'base'
  mesh.material.color.set('#e5eeff')
}
function cable(mounts: Group[], gap: number) {
  const knots = mounts.flatMap((m) =>
    [-1, 1].map((s) => new Vector3(s * 1.32, 0, 1.015 + gap * 7.75).applyMatrix4(m.matrix)),
  )
  return new TubeGeometry(new CatmullRomCurve3(knots), 184, 0.238, 12)
}
function interpolate(base: BufferGeometry, full: BufferGeometry, key: string) {
  const out = base.getAttribute(key)
  const start = out.array.slice(),
    other = full.getAttribute(key).array
  return (t: number) => {
    for (let i = 0; i < out.array.length; i++) out.array[i] = start[i] + (other[i] - start[i]) * t
    out.needsUpdate = true
  }
}
function release(root: Object3D) {
  const unique = new Set<BufferGeometry | MeshStandardMaterial>()
  root.traverse((o) => {
    if (o instanceof Mesh) {
      unique.add(o.material)
      unique.add(o.geometry)
    }
  })
  for (const item of unique) item.dispose()
}

export function assembly() {
  const root = illustration()
  contactLight(root)
  root.scale.y = -1
  root.updateMatrixWorld(true)
  const crowns = new Map<number, Solid>()
  root.traverse((part) => {
    if (!(part instanceof Mesh)) return
    const id = part.userData.tooth
    if (!id) {
      stand(part as Solid)
      return
    }
    const ao = part.geometry.getAttribute('contact')
    const shade = part.geometry.getAttribute('color')
    const coord = part.geometry.getAttribute('position')
    for (let i = 0; i < ao.count; i++) {
      const y = coord.getY(i) / part.userData.profile.height
      const light = (0.16 + 0.84 * ao.getX(i)) * (1 - 0.38 * Math.exp(-32 * y * y))
      const opal = 0.5 + 0.5 * shade.getX(i)
      shade.setXYZ(
        i,
        opal * light,
        (0.53 + 0.47 * shade.getY(i)) * light,
        (0.6 + 0.4 * shade.getZ(i)) * light,
      )
    }
    part.material.name = 'enamel'
    crowns.set(id, part as Solid)
  })
  const hardware = clasp(),
    loop = elastic()
  const claspMaterial = finish('chrome', '#d5e0fa')
  const anchors = positions.map((id, index) => {
    const crown = crowns.get(id)!
    crown.userData.choice = index
    const { height, depth } = crown.userData.profile
    const mount = new Group()
    const mid = 0.5 * height
    mount.position.set(0, mid, depth * 0.492).applyMatrix4(crown.matrix)
    mount.rotation.y = crown.rotation.y
    mount.updateMatrix()
    const bracket = new Mesh(hardware, claspMaterial)
    const band = new Mesh(loop, finish('band', pigments[0][1]))
    for (const element of [bracket, band]) {
      element.userData.choice = index
      mount.add(element)
    }
    root.add(mount)
    // Keep an unshaded copy for the separated view.
    const colour = crown.geometry.getAttribute('color')
    const original = colour.array.slice()
    const p = crown.geometry.getAttribute('position')
    const shade = Float32Array.from({ length: colour.count }, (_, i) => {
      const x = p.getX(i),
        y = p.getY(i) - mid
      const front = Math.max(0, (p.getZ(i) * 2) / depth)
      return (
        front *
        (0.78 * Math.exp(-0.107 * (x * x + (y - 0.45) ** 2)) + 0.14 * Math.exp(-0.83 * (y - 0.62) ** 2))
      )
    })
    function shadow(amount: number) {
      const { r, g, b } = band.material.color
      const reflect = [0.34 * r, 0.34 * g, 0.34 * b]
      for (let i = 0; i < original.length; i++)
        colour.array[i] = original[i] * (1 - amount * shade[Math.floor(i / 3)] * (1 - reflect[i % 3]))
      colour.needsUpdate = true
    }
    return { crown, mount, band, bracket, shadow }
  })
  const supports = anchors.map((a) => a.mount)
  const wire = new Mesh(cable(supports, 0), finish('chrome', '#dae3ff', false))
  const open = cable(supports, 1)
  const move = interpolate(wire.geometry, open, 'position'),
    face = interpolate(wire.geometry, open, 'normal')
  open.dispose()
  wire.frustumCulled = false
  root.add(wire)
  let current = -1
  function separate(t: number) {
    if (t === current) return
    current = t
    for (const a of anchors) {
      a.bracket.position.z = t * 4.38
      a.band.position.z = t * 11.35
      a.shadow(Math.max(0, 1 - t * 3.1))
    }
    move(t)
    face(t)
  }
  separate(0)
  return {
    root,
    anchors,
    wire,
    separate,
    paint(style: Style) {
      const metal = style.finish === 'metal'
      claspMaterial.name = metal ? 'chrome' : 'ceramic'
      claspMaterial.color.set(metal ? '#d5e0fa' : '#fffcf4')
      anchors.forEach(({ band, shadow }, i) => {
        band.material.color.set(pigments[style.bands[i]][1])
        shadow(Math.max(0, 1 - current * 3.1))
      })
    },
    highlight(which: number) {
      for (const [index, a] of anchors.entries()) {
        a.crown.material.emissive.set(index === which ? '#12386f' : '#000000')
        a.band.material.emissive.set(index === which ? '#1e2544' : '#000000')
      }
    },
    dispose() {
      release(root)
    },
  }
}
