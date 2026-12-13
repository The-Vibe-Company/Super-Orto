import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
} from 'three'
import { receive } from './worker'
import type { Subject } from './subjects'
import vertexShader from './grains.vert?raw'
import fragmentShader from './grains.frag?raw'

export async function constellation(signal: AbortSignal): Promise<Subject> {
  const count = 32768
  const job = new Worker(new URL('../immersion/cloud.worker.ts', import.meta.url), { type: 'module' })
  const shapes = await receive<Float32Array[]>(job, signal, count)
  const geometry = new BufferGeometry()
  for (const [index, name] of [
    [0, 'position'],
    [2, 'smile'],
  ] as const) {
    const data = new Float32Array(count * 3)
    const n = new Float32Array(count * 3)
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 3; j++) {
        data[i * 3 + j] = shapes[index][i * 6 + j]
        n[i * 3 + j] = shapes[index][i * 6 + j + 3]
      }
    geometry.setAttribute(name, new BufferAttribute(data, 3))
    geometry.setAttribute(index ? 'ns' : 'normal', new BufferAttribute(n, 3))
  }
  const uniforms = { px: { value: 1 }, phase: { value: 0 }, seconds: { value: 0 } }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  })
  const grains = new Points(geometry, material)
  grains.frustumCulled = false
  const scene = new Scene()
  scene.add(grains)
  const camera = new OrthographicCamera(-1.81, 1.81, 1.81, -1.81, 0.1, 10)
  camera.position.set(0, 0, 5)
  return {
    scene,
    camera,
    orient({ yaw, pitch, state, t, px }) {
      grains.rotation.set(pitch, -yaw, 0)
      uniforms.px.value = px
      uniforms.phase.value = state
      uniforms.seconds.value = t
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
