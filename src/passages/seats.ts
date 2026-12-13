import { bindMesh } from '../maquette/buffers'
import { camera } from '../maquette/camera'
import { unpack, type PavilionMesh } from '../maquette/unpack'
import { compile } from '../prism/program'
import vertex from '../maquette/pavilion.vert?raw'
import finish from './seat.frag?raw'
import floorVertex from './disc.vert?raw'
import floorColour from './disc.frag?raw'
import file from './seat.pack?url'

const blue = [0.058, 0.48, 1]
const shades = [
  blue,
  [0.04, 0.94, 0.87],
  [0.73, 0.45, 1],
  [1, 0.51, 0.19],
  [1, 0.32, 0.66],
  [0.67, 0.88, 0.14],
]
type Box = { x: number; y: number; size: number }
export function displaySeats(canvas: HTMLCanvasElement, mesh: PavilionMesh) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: 'low-power',
  })
  if (!gl) throw Error('WebGL 2 indisponible')
  const model = compile(gl, vertex, finish),
    disc = compile(gl, floorVertex, floorColour)
  const release = bindMesh(gl, mesh)
  const uniforms = (program: WebGLProgram, keys: string[]) =>
    Object.fromEntries(keys.map((k) => [k, gl.getUniformLocation(program, k)]))
  const seat = uniforms(model, [
    'rightAxis',
    'upAxis',
    'look',
    'focus',
    'scale',
    'timeOfDay',
    'activeLight',
    'tint',
  ])
  const floor = uniforms(disc, ['slope', 'turn', 'origin', 'extent', 'energy', 'tint'])
  const draw = (boxes: Box[], angles: number[], lights: number[]) => {
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    for (let i = 0; i < boxes.length; i++) {
      const { x, y, size } = boxes[i]
      if (size < 2) continue
      const light = lights[i],
        yaw = angles[i]
      const altitude = 0.338 + light * 0.044
      const focus: [number, number, number] = [0.046, 1.02, -0.028]
      const view = { yaw, altitude, focus, span: 3.76 - 0.41 * light, light: 0, back: 0 }
      const frame = camera(view, size, size)
      const center = frame.project([0, 0, 0])
      gl.viewport(x, y, size, size)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.useProgram(disc)
      gl.uniform2f(
        floor.origin,
        (center.x - 0.5 * size) / frame.size,
        (0.5 * size - center.y) / frame.size,
      )
      gl.uniform2f(floor.extent, (0.5 * size) / frame.size, (0.5 * size) / frame.size)
      gl.uniform1f(floor.turn, yaw)
      gl.uniform1f(floor.slope, Math.sin(altitude))
      gl.uniform1f(floor.energy, light)
      gl.uniform3fv(floor.tint, shades[i] ?? blue)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.disable(gl.BLEND)
      gl.enable(gl.CULL_FACE)
      gl.enable(gl.DEPTH_TEST)
      gl.useProgram(model)
      gl.uniform3fv(seat.rightAxis, frame.right)
      gl.uniform3fv(seat.upAxis, frame.up)
      gl.uniform3fv(seat.look, frame.look)
      gl.uniform3fv(seat.focus, focus)
      gl.uniform2f(seat.scale, (frame.size * 2) / size, (frame.size * 2) / size)
      gl.uniform1f(seat.timeOfDay, 0.45 * (1 - light))
      gl.uniform1f(seat.activeLight, light)
      gl.uniform3fv(seat.tint, shades[i] ?? blue)
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_INT, 0)
    }
  }
  return {
    draw,
    dispose: () => {
      release()
      gl.deleteProgram(model)
      gl.deleteProgram(disc)
      if (!canvas.isConnected && !gl.isContextLost())
        gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
export async function readSeats(signal?: AbortSignal) {
  const response = await fetch(file, { signal })
  if (!response.ok) throw Error('Maquette indisponible')
  return unpack(new Uint8Array(await response.arrayBuffer()))
}
// A single transparent canvas contains all the chairs. Markers stay in HTML so
// the same controls work with the keyboard, the stills or the WebGL rendering.
export function animateSeats(
  canvas: HTMLCanvasElement,
  mesh: PavilionMesh,
  nodes: HTMLElement[],
  lost: () => void,
) {
  const { draw, dispose } = displaySeats(canvas, mesh)
  const controller = new AbortController()
  const opts = { signal: controller.signal }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let visible = false,
    dirty = true,
    raf = 0,
    previous = 0,
    hot = -1
  let boxes: Box[] = []
  let from: Box[] = []
  let targets: Box[] = []
  let began = 0
  const angles = nodes.map(() => -1.22),
    strength = nodes.map(() => 0.14)
  const tickets = nodes.map((_, i) => i)
  let stopped = false
  function request() {
    if (!raf && visible && !document.hidden && !stopped) raf = requestAnimationFrame(frame)
  }
  function measure(stamp: number) {
    const rect = canvas.getBoundingClientRect()
    const ratio = Math.min(
      2.2,
      devicePixelRatio || 1,
      Math.sqrt(1000000 / Math.max(1, rect.width * rect.height)),
    )
    const w = Math.round(rect.width * ratio),
      h = Math.round(rect.height * ratio)
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = Math.max(1, w)
      canvas.height = Math.max(1, h)
    }
    const positions = nodes.map((node) => {
      const box = node.getBoundingClientRect(),
        size = Math.round(Math.min(box.width, box.height) * ratio)
      if (!size) return { size: 0, x: Math.round(w * 0.88), y: Math.round(h * 0.31) }
      return {
        size,
        x: Math.round((box.x - rect.x + box.width * 0.5) * ratio - 0.5 * size),
        y: Math.round((rect.bottom - box.y - box.height * 0.5) * ratio - 0.5 * size),
      }
    })
    // The comparison keeps both stations on one canvas. Only interpolate
    // a change in chair count. On resize the model must track its label.
    const changing = targets.length && targets.some((b, i) => !!b.size !== !!positions[i].size)
    if (changing && !reduce.matches && boxes.length) {
      began = stamp
      from = boxes
    } else if (
      positions.some((p, i) => {
        const current = targets[i]
        return !current || p.size !== current.size || p.x !== current.x || p.y !== current.y
      })
    ) {
      from = []
    }
    targets = positions
    dirty = false
  }
  function frame(stamp: number) {
    raf = 0
    if (!visible || document.hidden || stopped) return
    if (dirty) measure(stamp)
    let moving = false
    if (from.length && !reduce.matches && stamp - began < 420) {
      const t = (stamp - began) / 420
      const alpha = t * t * (3 - 2 * t)
      const mix = (a: number, b: number) => Math.round(a + (b - a) * alpha)
      boxes = targets.map((p, i) => ({
        x: mix(from[i].x, p.x),
        y: mix(from[i].y, p.y),
        size: mix(from[i].size, p.size),
      }))
      moving = true
    } else {
      from = []
      boxes = targets
    }
    const factor = reduce.matches ? 1 : 1 - Math.exp(-Math.min(stamp - previous || 17, 75) / 102)
    previous = stamp
    for (const i of tickets) {
      const focus = nodes[i].dataset.lamp
      const target = focus === 'active' ? 1 : focus === 'busy' ? 0.44 : 0.106
      const yaw = !targets[i].size ? 0.41 : hot === i ? -0.34 : focus === 'active' ? -0.823 : -1.22
      const angleDelta = yaw - angles[i],
        lightDelta = target - strength[i]
      angles[i] += angleDelta * (Math.abs(angleDelta) < 0.003 ? 1 : factor)
      strength[i] += lightDelta * (Math.abs(lightDelta) < 0.004 ? 1 : factor)
      moving ||= !reduce.matches && (Math.abs(angleDelta) >= 0.003 || Math.abs(lightDelta) >= 0.004)
    }
    draw(boxes, angles, strength)
    canvas.dataset.pose = moving ? 'moving' : 'still'
    if (moving) request()
  }
  const reset = () => {
    dirty = true
    request()
  }
  const pointer = (i: number) => {
    hot = i
    request()
  }
  const resize = new ResizeObserver(reset)
  resize.observe(canvas)
  const monitor = new MutationObserver(request)
  for (const [i, node] of nodes.entries()) {
    resize.observe(node)
    monitor.observe(node, { attributes: true, attributeFilter: ['data-lamp'] })
    const control = node.parentElement!
    control.addEventListener(
      'pointerenter',
      (e) => {
        if (e.pointerType === 'mouse') pointer(i)
      },
      opts,
    )
    control.addEventListener(
      'focusin',
      () => {
        if (control.matches(':focus-visible')) pointer(i)
      },
      opts,
    )
    control.addEventListener('focusout', () => pointer(-1), opts)
    control.addEventListener('pointerleave', () => pointer(-1), opts)
  }
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) reset()
  })
  visibility.observe(canvas)
  document.addEventListener('visibilitychange', request, opts)
  reduce.addEventListener('change', request, opts)
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      release()
      lost()
    },
    opts,
  )
  function release() {
    if (stopped) return
    stopped = true
    controller.abort()
    resize.disconnect()
    monitor.disconnect()
    visibility.disconnect()
    cancelAnimationFrame(raf)
    delete canvas.dataset.pose
    dispose()
  }
  return release
}
