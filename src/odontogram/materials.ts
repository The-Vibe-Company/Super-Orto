import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  ShaderMaterial,
  type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { chartArch } from '../model/arcade'
import { contactLight } from './contact'
import type { Marking } from '../../shared/clinical'
import vertexShader from './paint.vert?raw'
import fragmentShader from './paint.frag?raw'

const shade = {
  watch: '#ffad44',
  bracket: '#6dafff',
  attachment: '#bd88ff',
  ring: '#48d9b3',
  missing: '#416184',
  note: '#ff749b',
  clear: '#fffefa',
}

function paint(surface: number, ink: string) {
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    vertexColors: surface !== 2,
    uniforms: {
      ink: { value: new Color(ink) },
      surface: { value: surface },
      chosen: { value: 0 },
      highlight: { value: 0 },
      absent: { value: 0 },
    },
  })
}

type Crown = Mesh<BufferGeometry, ShaderMaterial>
export function disposeAll(group: Object3D) {
  group.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose()
      object.material.dispose()
    }
  })
}

// Follow the existing contour of the visible crown at two of its cross-sections.
function band(shape: BufferGeometry) {
  const vertices: number[] = [],
    triangles: number[] = []
  const p = shape.getAttribute('position')
  const steps = 40
  for (const [k, amount] of [0.19, 0.23, 0.74, 0.78].entries())
    for (let j = 0; j < steps; j++) {
      const a = steps * 5 + j,
        b = a + steps,
        t = k * steps + j,
        next = k * steps + ((j + 1) % steps)
      const wrap = (u: number, v: number) => (u + (v - u) * amount) * (k === 0 || k === 3 ? 1.014 : 1.04)
      vertices.push(
        wrap(p.getX(a), p.getX(b)),
        p.getY(a) + (p.getY(b) - p.getY(a)) * amount,
        wrap(p.getZ(a), p.getZ(b)),
      )
      if (k < 3) triangles.push(t, next, t + steps, t + steps, next, next + steps)
    }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geo.setIndex(triangles)
  geo.computeVertexNormals()
  return new Mesh(geo, paint(2, '#62edcc'))
}

function symbols(mesh: Crown, mark: Marking | undefined) {
  const group = new Group()
  const profile = mesh.userData.profile
  const p = mesh.geometry.getAttribute('position')
  const unit = Math.min(1, profile.width / 7, profile.height / 7.8)
  const add = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
    colour: string,
  ) => {
    const part = new Mesh(new RoundedBoxGeometry(w, h, d, 2, r), paint(2, colour))
    part.position.set(x, y, z)
    group.add(part)
    return part
  }
  if (mark === 'ring') {
    group.add(band(mesh.geometry))
  } else if (mark === 'bracket' || mark === 'attachment' || mark === 'missing') {
    let tip = 0
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) / profile.height - 0.55) < 0.02) tip = Math.max(tip, p.getZ(i))
    }
    group.scale.setScalar(unit)
    group.position.set(0, profile.height * 0.54, tip - 0.18)
    if (mark === 'bracket') {
      add(0, 0, 0, 3.98, 3.12, 0.72, 0.28, '#b9d1fd')
      add(0, 0, 0.53, 2.52, 2.09, 0.77, 0.24, '#083a6f')
      for (const side of [-1, 1])
        for (const dir of [-1, 1]) add(1.04 * side, 0.803 * dir, 0.97, 1.39, 1.19, 1.07, 0.23, '#bed6ed')
      add(0, 0, 1.09, 3.69, 0.2, 0.29, 0.08, '#2cbaff')
    } else if (mark === 'attachment') {
      add(0, 0, 0.09, 2.4, 3.35, 1.35, 0.49, '#ecd2ff').rotation.z = -0.22
    } else {
      for (const side of [1, -1])
        add(0, 0, 0.25, 4.14, 0.55, 0.49, 0.21, '#e6f4ff').rotation.z = (side * Math.PI) / 4
    }
  }
  return group
}

export function createArch(top: boolean, temporary: boolean) {
  const arch = chartArch(top, temporary)
  contactLight(arch)
  const numberToCrown = new Map<number, Crown>()
  for (const source of arch.children) {
    if (!(source instanceof Mesh)) continue
    const n = source.userData.tooth
    source.material.dispose()
    source.material = paint(n ? 0 : 1, shade.clear)
    if (n) numberToCrown.set(n, source as Crown)
  }
  if (top) arch.scale.y = -1
  const pivot = new Group()
  const back = temporary ? 7.7 : 29.8
  const radius = temporary ? (top ? 7.2 : 7.1) : top ? 10.6 : 10.1
  arch.position.set(0, top ? radius : -radius, back)
  pivot.add(arch)
  const direction = top ? 1 : -1
  const open = (angle: number) => {
    pivot.rotation.x = -angle * direction
    pivot.position.set(0, 1.05 * direction, -back * Math.cos(angle))
    pivot.updateMatrix()
  }
  const update = (map: Map<number, Marking>, on: Set<number>, hover: number | null) => {
    for (const [n, mesh] of numberToCrown) {
      const current = map.get(n)
      if (mesh.userData.mark !== current) {
        for (const extra of [...mesh.children]) {
          disposeAll(extra)
          mesh.remove(extra)
        }
        mesh.userData.mark = current
        if (current) mesh.add(symbols(mesh, current))
      }
      const uniforms = mesh.material.uniforms
      uniforms.ink.value.set(shade[current || 'clear'])
      uniforms.absent.value = Number(current === 'missing')
      uniforms.chosen.value = Number(on.has(n))
      uniforms.highlight.value = Number(hover === n)
    }
  }
  return { pivot, numberToCrown, open, update }
}
