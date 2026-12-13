import {
  Color,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { collection, distance, layout, orbit, type Kind } from './collection'
import { build, type Subject } from './subjects'
import { ribbons } from './ribbons'
import vertexShader from './lens.vert?raw'
import fragmentShader from './lens.frag?raw'

type Glass = ReturnType<typeof vessel>
function vessel(index: number, subject: Subject) {
  const show = collection[index]
  const tone = new Color(...show.tints[0]),
    second = new Color(...show.tints[1])
  const surface = new WebGLRenderTarget(1, 1, { depthBuffer: true, stencilBuffer: false })
  const uniforms = {
    centre: { value: new Vector2() },
    radius: { value: new Vector2() },
    miniature: { value: surface.texture },
    parallax: { value: new Vector2() },
    opacity: { value: 1 },
    kind: { value: index },
    time: { value: 0 },
    tint: { value: tone.clone() },
  }
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  })
  const plane = new Mesh(new PlaneGeometry(2, 2), material)
  plane.frustumCulled = false
  const scene = new Scene()
  scene.add(plane)
  const camera = new OrthographicCamera()
  let previousState = -1,
    previousAngle = -1000
  function draw(
    renderer: WebGLRenderer,
    box: { x: number; y: number; r: number; opacity: number },
    pose: {
      t: number
      yaw: number
      pitch: number
      state: number
      px: number
      fresh: boolean
      mix: number
    },
    w: number,
    h: number,
  ) {
    const { state, px, yaw, pitch, t, mix } = pose
    const resize = px !== surface.width
    if (resize) surface.setSize(px, px)
    if (resize || pose.fresh || previousState !== state || Math.abs(yaw - previousAngle) > 0.006) {
      subject.orient(pose)
      renderer.setRenderTarget(surface)
      renderer.clear()
      renderer.render(subject.scene, subject.camera)
      renderer.setRenderTarget(null)
      previousState = state
      previousAngle = yaw
    }
    uniforms.radius.value.set((2 * box.r) / w, (2 * box.r) / h)
    uniforms.centre.value.set((2 * box.x) / w - 1, 1 - (2 * box.y) / h)
    uniforms.parallax.value.set(yaw * 2, pitch * 2)
    uniforms.opacity.value = box.opacity * mix
    uniforms.time.value = t
    uniforms.tint.value.copy(tone).lerp(second, state)
    renderer.render(scene, camera)
  }
  return {
    key: show.key,
    draw,
    dispose() {
      subject.dispose()
      surface.dispose()
      material.dispose()
      plane.geometry.dispose()
    },
  }
}

export type Motion = {
  seconds: number
  cursor: number
  phases: number[]
  yaw: number
  pitch: number
}
export function theatre(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) throw new Error('WebGL 2 indisponible.')
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: false })
  renderer.autoClear = false
  renderer.setClearColor(0, 0)
  const trails = ribbons()
  const models = new Map<Kind, Glass>()
  const jobs = new Map<Kind, Promise<void>>()
  const controller = new AbortController()
  let width = 1,
    height = 1
  let broken = false
  renderer.debug.onShaderError = () => {
    broken = true
  }
  function prepare(index: number) {
    const key = collection[index].key
    const pending = jobs.get(key)
    if (pending) return pending
    const job = build(key, controller.signal).then((subject) => {
      if (controller.signal.aborted) {
        subject.dispose()
        return
      }
      models.set(key, vessel(index, subject))
    })
    jobs.set(key, job)
    return job
  }
  function resize(w: number, h: number) {
    if (w === width && h === height) return
    width = w
    height = h
    renderer.setSize(w, h, false)
  }
  function clear() {
    renderer.setRenderTarget(null)
    renderer.clear()
    if (broken) throw new Error('Réflexion indisponible.')
  }
  function draw(motion: Motion, still: boolean, pixelRatio: number) {
    clear()
    const { cursor, seconds: t, yaw, pitch, phases } = motion
    const frame = layout(width, height, pixelRatio)
    trails.draw(renderer, width, height, frame.r, motion)
    const group = collection
      .map(({ key }, i) => {
        const offset = distance(cursor, i)
        const box = orbit(frame, offset)
        return { box, key, i, offset }
      })
      .filter(({ box }) => box.opacity > 0.001)
      .sort((a, b) => a.box.r - b.box.r)
    for (const { box, key, i, offset } of group) {
      const shape = models.get(key)
      if (!shape) continue
      const active = Math.abs(offset) < 0.66
      const size = active ? (still ? 1088 : 640) : 288
      const px = active ? Math.min(size, Math.ceil((frame.r * (still ? 3 : 2.55)) / 32) * 32) : size
      const shift = Math.min(1, Math.abs(offset) * 1.5)
      const light = t * 0.53 + i * 0.78
      const viewYaw = (yaw + 0.143 * Math.sin(t * 0.482)) * Math.max(0, 1 - shift) + offset * 0.127
      const viewPitch = (pitch + 0.043 * Math.sin(t * 0.66)) * (1 - shift)
      const y = box.y + box.r * 0.017 * Math.sin(light)
      shape.draw(
        renderer,
        { ...box, y },
        {
          t,
          yaw: viewYaw,
          pitch: viewPitch,
          state: phases[i],
          px,
          fresh: active,
          mix: 1 - shift * 0.18,
        },
        width,
        height,
      )
    }
  }
  async function poster(index: number, other: boolean, size: number) {
    await prepare(index)
    resize(size, size)
    clear()
    const shape = models.get(collection[index].key)!
    shape.draw(
      renderer,
      { x: size / 2, y: size / 2, r: size / 2.44, opacity: 1 },
      { t: 0, yaw: 0, pitch: 0, state: +other, px: Math.min(size, 1280), fresh: true, mix: 1 },
      size,
      size,
    )
    if (broken || gl!.getError() !== gl!.NO_ERROR) throw new Error('Échec du rendu.')
    return canvas.toDataURL('image/png')
  }
  return {
    draw,
    resize,
    prepare,
    poster,
    lost: () => broken || gl.isContextLost(),
    dispose() {
      controller.abort()
      trails.dispose()
      for (const model of models.values()) model.dispose()
      models.clear()
      jobs.clear()
      renderer.dispose()
      if (!gl.isContextLost()) renderer.forceContextLoss()
    },
  }
}
