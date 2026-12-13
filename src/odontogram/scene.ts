import {
  Box3,
  Group,
  Mesh,
  Matrix4,
  OrthographicCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { createArch, disposeAll } from './materials'
import type { Marking } from '../../shared/clinical'

const presets = {
  perspective: { yaw: -0.51, pitch: -0.059, angle: 0.128, focus: 0 },
  front: { yaw: 0, pitch: 0, angle: 0.016, focus: 0 },
  spread: { yaw: 0, pitch: 0, angle: Math.PI * 0.5, focus: 0 },
  upper: { yaw: 0.1, pitch: 0, angle: 1.302, focus: 1 },
  lower: { yaw: -0.1, pitch: 0, angle: 1.302, focus: -1 },
}
export type Angle = keyof typeof presets
export type TeethScene = ReturnType<typeof startChart>
type State = { selected: number[]; map: Map<number, Marking>; highlight: number | null }
type Callbacks = {
  toggle: (n: number) => void
  hover: (n: number | null) => void
  manual: () => void
  lost: () => void
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const keys = Object.keys(presets.front) as (keyof typeof presets.front)[]

// A sparse envelope of the static meshes in hinge coordinates keeps the
// projection fitted without traversing all triangles on each rotation.
function outline(root: Group) {
  const vertices: Vector3[] = []
  root.updateMatrixWorld(true)
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    const points = obj.geometry.getAttribute('position')
    for (let i = 0; i < points.count; i += 7)
      vertices.push(new Vector3().fromBufferAttribute(points, i).applyMatrix4(obj.matrixWorld))
  })
  const box = new Box3(),
    tmp = new Vector3()
  return (pose: Matrix4) => {
    box.makeEmpty()
    for (const v of vertices) box.expandByPoint(tmp.copy(v).applyMatrix4(pose))
    return box
  }
}

export function startChart(host: HTMLElement, temporary: boolean, first: Angle, callbacks: Callbacks) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!context) throw new Error('WebGL 2')
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  canvas.setAttribute('role', 'img')
  canvas.setAttribute(
    'aria-label',
    'Schéma illustratif en trois dimensions. Utilisez aussi les boutons numérotés sous la vue.',
  )
  host.replaceChildren(canvas)
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 600)
  const body = new Group()
  const upper = createArch(true, temporary),
    lower = createArch(false, temporary)
  const topOutline = outline(upper.pivot),
    bottomOutline = outline(lower.pivot)
  body.add(upper.pivot, lower.pivot)
  scene.add(body)
  const raycaster = new Raycaster()
  const pointer = new Vector2()
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const current = { ...presets[first] }
  let width = 0,
    height = 0,
    stopped = false,
    frame = 0
  let drag: { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null =
    null
  let lastHover: number | null = null
  let tween: { start: number; duration: number; from: typeof current; to: typeof current } | null = null
  let layout = true
  function pose() {
    const { yaw, pitch, angle, focus } = current
    body.rotation.set(pitch, yaw, 0, 'XYZ')
    upper.open(angle)
    lower.open(angle)
    body.updateMatrixWorld(true)
    const a = topOutline(upper.pivot.matrixWorld),
      b = bottomOutline(lower.pivot.matrixWorld)
    const union = a.clone().union(b)
    const one = focus > 0 ? a : b
    const u = Math.abs(focus)
    const l = union.min.lerp(one.min, u),
      r = union.max.lerp(one.max, u)
    const aspect = width / height
    const span = 0.542 * Math.max(r.y - l.y, (r.x - l.x) / aspect)
    camera.position.set((l.x + r.x) * 0.5, (l.y + r.y) * 0.5, 210)
    camera.left = -span * aspect
    camera.right = -camera.left
    camera.top = span
    camera.bottom = -span
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    upper.pivot.visible = focus > -0.999
    lower.pivot.visible = focus < 0.999
    if (focus < 0) upper.pivot.position.y -= focus * 80
    if (focus > 0) lower.pivot.position.y -= focus * 80
    layout = false
  }

  function paint(now: number) {
    frame = 0
    if (stopped || width <= 0 || height <= 0 || document.hidden) return
    if (tween) {
      const t = reduce.matches ? 1 : clamp((now - tween.start) / tween.duration, 0, 1)
      const ease = t * t * (3 - 2 * t)
      for (const k of keys) current[k] = tween.from[k] + (tween.to[k] - tween.from[k]) * ease
      layout = true
      if (t < 1) wake()
      else tween = null
    }
    if (layout) pose()
    renderer.render(scene, camera)
  }
  function wake() {
    if (!frame && !stopped && !document.hidden) frame = requestAnimationFrame(paint)
  }
  function dimensions() {
    if (stopped) return
    width = host.clientWidth
    height = host.clientHeight
    if (width < 1 || height < 1) return
    const ratio = Math.min(Math.max(1.45, devicePixelRatio), 2, Math.sqrt(2350000 / (width * height)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    layout = true
    wake()
  }
  const resize = new ResizeObserver(dimensions)
  resize.observe(host)
  dimensions()
  const hit = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    pointer.x = (2 * (event.clientX - rect.left)) / rect.width - 1
    pointer.y = 1 - (2 * (event.clientY - rect.top)) / rect.height
    raycaster.setFromCamera(pointer, camera)
    const chosen = raycaster.intersectObjects(
      body.children.filter((m) => m.visible),
      true,
    )[0]
    for (let item = chosen?.object; item; item = item.parent!) {
      if (item.userData.tooth) return Number(item.userData.tooth)
    }
    return null
  }
  const hover = (n: number | null) => {
    if (n === lastHover) return
    lastHover = n
    canvas.classList.toggle('over-crown', n !== null)
    callbacks.hover(n)
  }
  function press(event: PointerEvent) {
    if (drag || !event.isPrimary || event.button !== 0) return
    canvas.setPointerCapture(event.pointerId)
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      yaw: current.yaw,
      pitch: current.pitch,
      moved: false,
    }
  }
  function move(event: PointerEvent) {
    if (!drag) {
      if (!tween && event.pointerType === 'mouse') hover(hit(event))
      return
    }
    if (drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 6) return
      drag.moved = true
      tween = null
      // Complete a pending arch change when a gesture takes over.
      current.focus = Math.round(current.focus)
      hover(null)
      callbacks.manual()
    }
    current.yaw = clamp(drag.yaw + (dx * 3.4) / width, -1.47, 1.47)
    if (event.pointerType !== 'touch') current.pitch = clamp(drag.pitch + (dy * 2) / height, -0.54, 0.54)
    layout = true
    wake()
  }
  function end(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return
    const click =
      !drag.moved &&
      event.type === 'pointerup' &&
      Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6
    drag = null
    if (click) {
      const n = hit(event)
      if (n !== null) callbacks.toggle(n)
    }
  }
  function leave() {
    hover(null)
  }
  function show(next: Angle) {
    hover(null)
    tween = { start: performance.now(), from: { ...current }, to: presets[next], duration: 610 }
    wake()
  }
  function hiddenArch(tooth: number): Angle | null {
    const isolated = tween?.to.focus ?? current.focus
    if (isolated > 0 && lower.numberToCrown.has(tooth)) return 'lower'
    if (isolated < 0 && upper.numberToCrown.has(tooth)) return 'upper'
    return null
  }
  function update({ map, selected, highlight }: State) {
    const on = new Set(selected)
    upper.update(map, on, highlight)
    lower.update(map, on, highlight)
    wake()
  }
  canvas.addEventListener('pointerdown', press)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', leave)
  canvas.addEventListener('pointerup', end)
  canvas.addEventListener('lostpointercapture', end)
  canvas.addEventListener('webglcontextlost', callbacks.lost)
  document.addEventListener('visibilitychange', wake)
  function stop() {
    if (stopped) return
    stopped = true
    resize.disconnect()
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', wake)
    canvas.removeEventListener('webglcontextlost', callbacks.lost)
    canvas.removeEventListener('pointerdown', press)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerleave', leave)
    canvas.removeEventListener('pointerup', end)
    canvas.removeEventListener('lostpointercapture', end)
    disposeAll(body)
    renderer.dispose()
    if (!context?.isContextLost()) renderer.forceContextLoss()
    canvas.remove()
  }
  return { update, show, hiddenArch, stop }
}
