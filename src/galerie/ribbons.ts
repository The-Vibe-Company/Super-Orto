import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  OrthographicCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
} from 'three'
import { collection } from './collection'
import type { Motion } from './theatre'
import vertexShader from './silk.vert?raw'
import fragmentShader from './silk.frag?raw'

function threads() {
  const data: number[] = []
  const index: number[] = []
  const steps = 228
  for (const band of [0, 4])
    for (let i = -6; i <= 6; i++) {
      for (let j = 0; j <= steps; j++) {
        const n = data.length / 3,
          t = 2.66 * (j / steps - 0.5)
        data.push(t, -1, band + i / 6, t, 1, band + i / 6)
        if (j < steps) index.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
      }
    }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(data, 3))
  geo.setIndex(index)
  return geo
}

function flecks() {
  const data: number[] = []
  for (let i = 0; i < 2380; i++) {
    const t = (((i * 0.61803398875) % 1) - 0.5) * 2.62
    const lane = ((i * 0.73205080757) % 1) * 2 - 1
    data.push(t, 0, lane + (i % 2) * 4)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(data, 3))
  return geo
}

export function ribbons() {
  const uniforms = {
    viewport: { value: new Vector2() },
    tilt: { value: new Vector2() },
    radius: { value: 1 },
    time: { value: 0 },
    turn: { value: 0 },
  }
  function material(dust: boolean) {
    return new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      defines: dust ? { STARDUST: 1 } : {},
      transparent: true,
      premultipliedAlpha: true,
      blending: AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    })
  }
  const scene = new Scene()
  const camera = new OrthographicCamera()
  const lines = new Mesh(threads(), material(false))
  const cloud = new Points(flecks(), material(true))
  lines.frustumCulled = cloud.frustumCulled = false
  scene.add(lines, cloud)
  return {
    draw(renderer: WebGLRenderer, width: number, height: number, radius: number, motion: Motion) {
      uniforms.viewport.value.set(width, height)
      uniforms.radius.value = radius
      uniforms.time.value = motion.seconds
      uniforms.turn.value = (2 * Math.PI * motion.cursor) / collection.length
      uniforms.tilt.value.set(motion.yaw, motion.pitch)
      renderer.render(scene, camera)
    },
    dispose() {
      for (const obj of [lines, cloud]) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    },
  }
}
