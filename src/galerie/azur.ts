import {
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  Mesh,
  OrthographicCamera,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
} from 'three'
import { camera as cameraAt, overview } from '../maquette/camera'
import Worker from '../maquette/loader.worker.ts?worker'
import type { PavilionMesh } from '../maquette/unpack'
import vertex from '../maquette/pavilion.vert?raw'
import pixel from '../maquette/pavilion.frag?raw'
import type { Subject } from './subjects'
import { receive } from './worker'

export async function azur(signal: AbortSignal): Promise<Subject> {
  const { attributes, indices, opaque } = await receive<PavilionMesh>(new Worker(), signal)
  const geometry = new BufferGeometry()
  const data = new DataView(attributes.buffer)
  const position = new Int16Array(attributes.length / 6)
  const n = new Int8Array(position.length)
  const tags = new Uint8Array(position.length),
    day = tags.slice(),
    night = tags.slice()
  for (let i = 0, k = 0; i < attributes.length; i += 18, k += 3)
    for (let j = 0; j < 3; j++) {
      position[k + j] = data.getInt16(i + 2 * j, true)
      n[k + j] = data.getInt8(i + 6 + j)
      tags[k + j] = attributes[i + 9 + j]
      day[k + j] = attributes[i + 12 + j]
      night[k + j] = attributes[i + 15 + j]
    }
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('norm', new BufferAttribute(n, 3, true))
  geometry.setAttribute('properties', new BufferAttribute(tags, 3))
  geometry.setAttribute('day', new BufferAttribute(day, 3))
  geometry.setAttribute('night', new BufferAttribute(night, 3))
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.addGroup(0, opaque, 0)
  geometry.addGroup(opaque, indices.length - opaque, 1)
  const uniforms = {
    rightAxis: { value: new Vector3() },
    upAxis: { value: new Vector3() },
    look: { value: new Vector3() },
    focus: { value: new Vector3(0, 1.31, 0) },
    scale: { value: new Vector2(2 / 17.2, 2 / 17.2) },
    timeOfDay: { value: 0 },
    cutaway: { value: 0 },
  }
  const parameters = {
    uniforms,
    glslVersion: GLSL3,
    vertexShader: vertex.replace('#version 300 es', ''),
    fragmentShader: pixel.replace('#version 300 es', ''),
  }
  const pieces = [
    new RawShaderMaterial(parameters),
    new RawShaderMaterial({ ...parameters, transparent: true, depthWrite: false }),
  ]
  const model = new Mesh(geometry, pieces)
  model.frustumCulled = false
  const scene = new Scene()
  scene.add(model)
  return {
    scene,
    camera: new OrthographicCamera(),
    orient({ state, yaw, pitch }) {
      const o = cameraAt({ ...overview, yaw: 0.504 + yaw, altitude: 0.711 + pitch * 0.85 }, 1, 1)
      uniforms.rightAxis.value.fromArray(o.right)
      uniforms.upAxis.value.fromArray(o.up)
      uniforms.look.value.fromArray(o.look)
      uniforms.timeOfDay.value = state
    },
    dispose() {
      geometry.dispose()
      pieces.forEach((m) => m.dispose())
    },
  }
}
