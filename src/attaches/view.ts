import { Mesh, OrthographicCamera, Raycaster, Scene, Vector2, Vector3 } from 'three'
import { display } from '../model/display'
import { assembly } from './assembly'
import { gallery } from './polish'
import type { Style } from './palette'

const radians = Math.PI / 180
const cover = { yaw: -0.46, pitch: -0.305, roll: -0.127, zoom: 1, gap: 0 }
const open = { yaw: -0.61, pitch: -0.658, roll: -0.093, zoom: 1, gap: 1 }
const front = { yaw: 0, pitch: -0.072, roll: 0, zoom: 1, gap: 0 }
type Pose = typeof cover
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const fit = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))
const lerp = (a: number, b: number, t: number) => a + t * (b - a)
const noMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function view(
  host: HTMLDivElement,
  start: Style,
  choose: (index: number) => void,
  onError: () => void,
) {
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 320)
  const model = assembly()
  const studio = gallery(model.root)
  scene.add(model.root)
  scene.updateMatrixWorld(true)
  let { canvas, renderer } = display(onError)
  function attach() {
    canvas.setAttribute('aria-hidden', 'true')
    canvas.addEventListener('webglcontextlost', lost)
    host.replaceChildren(canvas)
  }
  attach()
  const ray = new Raycaster()
  const point = new Vector2()
  const cursor = new Vector3()
  const outline: Vector3[] = []
  // A sparse silhouette keeps the cast centred at all angles without
  // allocating a new box or walking the complete meshes every frame.
  for (const item of model.root.children) {
    if (!(item instanceof Mesh) || item === model.wire) continue
    const points = item.geometry.getAttribute('position')
    for (let i = 0; i < points.count; i += 13)
      outline.push(new Vector3().fromBufferAttribute(points, i).applyMatrix4(item.matrixWorld))
  }
  let w = 1,
    h = 1
  let pose = { ...cover },
    destination = pose
  let moving: { start: number; duration: number; from: Pose } | null = null
  let frame = 0,
    stopped = false,
    hover = -1,
    visible = true
  let marker: { node: HTMLElement; index: number } | undefined
  function mark() {
    if (!marker) return
    const { index, node } = marker
    const { mount } = model.anchors[index]
    const facing = Math.cos(pose.yaw - mount.rotation.y)
    cursor
      .set(0, 0, 1.58 + pose.gap * 11.35)
      .applyMatrix4(mount.matrixWorld)
      .project(camera)
    const x = (cursor.x * 0.5 + 0.5) * w,
      y = (0.5 - 0.5 * cursor.y) * h
    node.hidden = facing < 0.13 || x < 14 || x > w - 14 || y < 0 || y > h
    if (!node.hidden) {
      node.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
      node.dataset.down = String(y < Math.min(89, h * 0.48))
      node.style.setProperty('--pin', Math.max(14, Math.min(49, w * 0.04 * pose.zoom)) + 'px')
    }
  }
  let drag: { x: number; y: number; id: number; pose: Pose; active: boolean } | null = null
  function locate(p: Pose, width: number, height: number) {
    const c = Math.cos(p.pitch)
    camera.position.set(c * Math.sin(p.yaw), Math.sin(p.pitch), c * Math.cos(p.yaw)).multiplyScalar(145)
    camera.lookAt(0, 0, 0)
    camera.rotateZ(p.roll)
    camera.updateMatrixWorld(true)
    const v = camera.matrixWorldInverse
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity
    function include() {
      cursor.applyMatrix4(v)
      x0 = Math.min(x0, cursor.x)
      x1 = Math.max(x1, cursor.x)
      y0 = Math.min(y0, cursor.y)
      y1 = Math.max(y1, cursor.y)
    }
    for (const a of outline) {
      cursor.copy(a)
      include()
    }
    for (const { mount } of model.anchors) {
      cursor.set(0, 0, 1.58 + p.gap * 11.35).applyMatrix4(mount.matrixWorld)
      include()
    }
    const aspect = width / height
    const span = Math.max(68 + p.gap * 21, x1 - x0 + 5.25, (y1 - y0 + 4.25) * aspect)
    const half = span / (2 * p.zoom)
    cursor.set(0, -5, 25).applyMatrix4(v)
    const attention = clamp((p.zoom - 1) * 1.3, 0, 0.7)
    const cx = lerp((x0 + x1) / 2, cursor.x * 0.13, attention)
    const cy = lerp((y0 + y1) / 2, cursor.y, attention)
    camera.left = cx - half
    camera.right = cx + half
    camera.top = cy + half / aspect
    camera.bottom = cy - half / aspect
    camera.updateProjectionMatrix()
    model.separate(p.gap)
  }
  function paint(style: Style) {
    model.paint(style)
    studio.sync()
  }
  paint(start)
  function animate(now: number) {
    frame = 0
    if (stopped || !visible || document.hidden) return
    if (moving) {
      const t = clamp((now - moving.start) / moving.duration, 0, 1)
      const ease = t * t * t * (10 + t * (-15 + 6 * t))
      for (const field of Object.keys(pose) as (keyof Pose)[])
        pose[field] = lerp(moving.from[field], destination[field], ease)
      if (t >= 1) moving = null
    }
    locate(pose, w, h)
    mark()
    renderer.render(scene, camera)
    if (moving) request()
  }
  function request() {
    if (!frame && !stopped && visible && !document.hidden) frame = requestAnimationFrame(animate)
  }
  function resize() {
    w = Math.max(1, host.clientWidth)
    h = Math.max(1, host.clientHeight)
    const density = Math.min(Math.max(1.65, devicePixelRatio), 2.6, Math.sqrt(2350000 / (w * h)))
    renderer.setPixelRatio(density)
    renderer.setSize(w, h, false)
    request()
  }
  function lost(e: Event) {
    e.preventDefault()
    if (stopped || canvas.dataset.engine !== 'webgl') return
    try {
      canvas.removeEventListener('webglcontextlost', lost)
      renderer.dispose()
      const next = display(onError, false)
      renderer = next.renderer
      canvas = next.canvas
      attach()
      resize()
    } catch {
      onError()
    }
  }
  function glide(target: Pose, duration = 630) {
    destination = { ...target, yaw: pose.yaw + fit(target.yaw - pose.yaw) }
    if (noMotion() || !duration) {
      pose = { ...destination }
      moving = null
    } else moving = { from: { ...pose }, duration, start: performance.now() }
    request()
  }
  function turn(dx: number, dy: number) {
    glide(
      { ...destination, yaw: destination.yaw + dx, pitch: clamp(destination.pitch + dy, -1.37, 0.91) },
      265,
    )
  }
  function zoom(delta: number) {
    glide({ ...destination, zoom: clamp(destination.zoom + delta, 1, 2.1) }, 320)
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    switch (e.key) {
      case 'ArrowLeft':
        turn(-15 * radians, 0)
        break
      case 'ArrowRight':
        turn(15 * radians, 0)
        break
      case 'ArrowUp':
        turn(0, 12 * radians)
        break
      case 'ArrowDown':
        turn(0, -12 * radians)
        break
      case '+':
      case '=':
        zoom(0.55)
        break
      case '-':
        zoom(-0.55)
        break
      case 'Home':
        glide(destination.gap ? open : cover)
        break
      default:
        return
    }
    e.preventDefault()
    e.stopPropagation()
  }
  function target(e: PointerEvent): number {
    const rect = host.getBoundingClientRect()
    point.set(
      ((e.clientX - rect.left) * 2) / rect.width - 1,
      1 - ((e.clientY - rect.top) * 2) / rect.height,
    )
    ray.setFromCamera(point, camera)
    const hit = ray.intersectObject(model.root, true).find((h) => h.object !== model.wire)
    return hit?.object.userData.choice ?? -1
  }
  function highlight(index: number) {
    if (index === hover) return
    hover = index
    model.highlight(index)
    host.dataset.point = String(index)
    request()
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, pose: { ...pose }, active: false }
    host.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    if (!drag) {
      if (e.pointerType === 'mouse' && !moving) highlight(target(e))
      return
    }
    if (e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.active && Math.hypot(dx, dy) < 5) return
    drag.active = true
    highlight(-1)
    host.dataset.drag = 'true'
    const from = drag.pose
    glide(
      {
        ...from,
        yaw: from.yaw - dx / Math.max(145, w * 0.36),
        pitch: clamp(from.pitch + dy / Math.max(175, h * 0.66), -1.37, 0.91),
        gap: destination.gap,
        zoom: destination.zoom,
      },
      0,
    )
  }
  function up(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return
    const pick = !drag.active && e.type === 'pointerup'
    drag = null
    delete host.dataset.drag
    if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId)
    if (pick) {
      const index = target(e)
      if (index !== -1) choose(index)
    }
    highlight(-1)
  }
  function leave() {
    highlight(-1)
  }
  const size = new ResizeObserver(resize)
  const inView = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting)
    request()
  })
  inView.observe(host)
  size.observe(host)
  document.addEventListener('visibilitychange', request)
  host.addEventListener('keydown', key)
  host.addEventListener('pointerdown', down)
  host.addEventListener('pointermove', move)
  host.addEventListener('pointerleave', leave)
  host.addEventListener('pointerup', up)
  host.addEventListener('pointercancel', up)
  host.addEventListener('lostpointercapture', up)
  resize()
  if (!noMotion()) {
    pose = { ...open, yaw: 0.61, pitch: -0.53, gap: 0.86 }
    glide(cover, 1530)
  }
  return {
    paint(style: Style) {
      paint(style)
      request()
    },
    indicate(node: HTMLElement, index: number) {
      marker = index < 0 ? undefined : { node, index }
      node.hidden = !marker
      request()
    },
    reset() {
      glide(destination.gap ? open : cover)
    },
    front() {
      glide({ ...front, gap: destination.gap, pitch: destination.gap ? -0.48 : front.pitch })
    },
    profile(direction: number) {
      glide({
        ...destination,
        yaw: 1.04 * direction,
        roll: 0,
        pitch: -0.14 - destination.gap * 0.4,
        zoom: 1,
      })
    },
    focus(index: number) {
      const stone = model.anchors[index]
      if (stone)
        glide({
          ...destination,
          yaw: stone.mount.rotation.y * 0.84,
          pitch: -0.155 - 0.38 * destination.gap,
          roll: 0,
          zoom: 1.32,
        })
    },
    zoom,
    separate(active: boolean) {
      glide(active ? open : cover, 1020)
    },
    capture(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
      const density = renderer.getPixelRatio()
      try {
        model.highlight(-1)
        renderer.setPixelRatio(1)
        renderer.setSize(width, height, false)
        locate({ ...cover, yaw: -0.31, pitch: -0.295, roll: -0.062 }, width, height)
        if ('capture' in renderer) renderer.capture(scene, camera)
        else renderer.render(scene, camera)
        context.drawImage(canvas, x, y, width, height)
      } finally {
        renderer.setPixelRatio(density)
        renderer.setSize(w, h, false)
        model.highlight(hover)
        request()
      }
    },
    dispose() {
      stopped = true
      cancelAnimationFrame(frame)
      size.disconnect()
      inView.disconnect()
      document.removeEventListener('visibilitychange', request)
      host.removeEventListener('keydown', key)
      host.removeEventListener('pointerdown', down)
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerleave', leave)
      host.removeEventListener('pointerup', up)
      host.removeEventListener('pointercancel', up)
      host.removeEventListener('lostpointercapture', up)
      canvas.removeEventListener('webglcontextlost', lost)
      studio.dispose()
      model.dispose()
      renderer.dispose()
      if ('forceContextLoss' in renderer) renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
