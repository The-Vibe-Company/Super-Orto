import { sparkles, type Cluster, type Frame, type Orbit } from './draw'
import { linkFor } from './link'
import { download } from '../lib/download'

const cap = (n: number, l: number, h: number) => Math.max(l, Math.min(h, n))
type Report = {
  status: (state: 'live' | 'still') => void
  playing: (on: boolean) => void
  at: (progress: number) => void
}
export type Viewer = ReturnType<typeof start>
export function start(
  canvas: HTMLCanvasElement,
  stage: HTMLElement,
  initial: Orbit,
  play: boolean,
  report: Report,
) {
  const view = { ...initial }
  const job = new Worker(new URL('./cloud.worker.ts', import.meta.url), { type: 'module' })
  let engine: Cluster | undefined
  let alive = true,
    automatic = play,
    dim = false,
    ready = false
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let last = 0,
    id = 0,
    steps = 0,
    ms = 0,
    level = 0
  let rest = 2.8,
    direction = 1
  let transition: number | null = null
  let drag: { id: number; x: number; y: number; yaw: number; pitch: number } | null = null
  let layout: Frame = { x: 0, y: 0, scale: 1 }
  let width = 0,
    height = 0
  let point = { x: 0, y: 0, weight: 0 }
  const watchdog = window.setTimeout(failed, 12000)
  const observer = new ResizeObserver(measure)
  function measure() {
    const rect = canvas.getBoundingClientRect()
    const area = stage.getBoundingClientRect()
    width = rect.width
    height = rect.height
    layout = {
      x: area.x - rect.x + area.width * 0.5,
      y: area.y - rect.y + area.height * 0.5,
      scale: Math.min(area.height * 0.313, area.width * 0.289),
    }
    schedule()
  }
  function schedule() {
    if (!alive || !engine || document.hidden || id) return
    id = requestAnimationFrame(draw)
  }
  function pause() {
    transition = null
    if (automatic) {
      automatic = false
      report.playing(false)
    }
    point.weight = view.force = 0
    schedule()
  }
  function setPlay(active: boolean) {
    pause()
    if (!active) return
    automatic = true
    rest = Number.isInteger(view.progress) ? 2.4 : 0
    if (view.progress >= 2) direction = -1
    else if (view.progress <= 0) direction = 1
    report.playing(true)
    schedule()
  }
  function update(p: number) {
    view.progress = cap(p, 0, 2)
    report.at(view.progress)
  }
  function tick(dt: number) {
    if (automatic || transition !== null) {
      const before = view.time
      view.time += dt
      view.yaw += 0.225 * (Math.sin(view.time * 0.54) - Math.sin(before * 0.54))
      view.pitch += 0.14 * (Math.sin(view.time * 0.72) - Math.sin(before * 0.72))
      view.pitch = cap(view.pitch, -1.51, 1.51)
    }
    if (automatic || transition !== null) {
      if (automatic && rest > 0) rest -= dt
      else {
        const origin = view.progress
        const destination =
          transition ?? (direction < 0 ? Math.ceil(origin) - 1 : Math.floor(origin) + 1)
        const difference = destination - origin
        const delta = dt / (automatic ? 2.45 : 1.75)
        if (Math.abs(difference) <= delta) {
          update(destination)
          if (destination === 2) direction = -1
          if (destination === 0) direction = 1
          transition = null
          rest = 2.94
        } else update(origin + Math.sign(difference) * delta)
      }
    }
    const f = 1 - Math.exp(-11 * dt)
    view.tx += (point.x - view.tx) * f
    view.ty += (point.y - view.ty) * f
    view.force += (point.weight - view.force) * f
  }
  function paint() {
    if (!engine || !height || !width) return
    const scale = automatic || transition !== null || drag ? level : 0
    const ratio = Math.min(
      Math.max(1.15, devicePixelRatio),
      2,
      Math.sqrt([2250000, 1280000, 740000, 436000][scale] / (width * height)),
      3520 / Math.max(width, height),
    )
    const x = Math.ceil(width * ratio),
      y = Math.ceil(height * ratio)
    const budget = scale > 1 || x * y < 550000 ? 49152 : 98304
    engine.resize(x, y)
    engine.draw(view, { x: layout.x * ratio, y: layout.y * ratio, scale: layout.scale * ratio }, budget)
  }
  function draw(now: number) {
    id = 0
    if (!alive || !engine || document.hidden) return
    if (engine.pending() || ((automatic || transition !== null) && !drag && last && now - last < 15.4)) {
      schedule()
      return
    }
    const time = last ? now - last : 0
    last = now
    if (automatic && !dim && time) {
      ms += Math.min(200, time)
      if (++steps === 12) {
        if (level < 3 && ms / steps > 39) level++
        else if (level === 3 && ms / steps > 138) {
          dim = true
          pause()
        }
        steps = ms = 0
      }
    }
    tick(Math.min(0.09, time / 1000))
    try {
      paint()
    } catch {
      failed()
      return
    }
    if (!ready) {
      ready = true
      report.status('live')
    }
    if (automatic || transition !== null) schedule()
    else last = 0
  }
  function pointAt(e: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    return {
      x: (e.clientX - box.x - layout.x) / layout.scale,
      y: (layout.y - (e.clientY - box.y)) / layout.scale,
    }
  }
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || drag || !engine) return
    pause()
    const at = pointAt(e)
    drag = { id: e.pointerId, x: at.x, y: at.y, yaw: view.yaw, pitch: view.pitch }
    canvas.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    const p = pointAt(e)
    if (drag?.id === e.pointerId) {
      view.yaw = drag.yaw + (p.x - drag.x) * 1.89
      view.pitch = cap(drag.pitch + (p.y - drag.y) * 1.69, -1.51, 1.51)
      schedule()
    } else if (!drag && automatic && e.pointerType === 'mouse' && !reduce.matches) {
      point = { ...p, weight: 1 }
    }
  }
  function lift() {
    drag = null
    point.weight = 0
    schedule()
  }
  function leave() {
    point.weight = 0
  }
  function motion() {
    if (reduce.matches) pause()
  }
  function visibility() {
    last = 0
    lift()
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Home') reset()
    else if (e.key === 'ArrowRight') view.yaw += Math.PI / 12
    else if (e.key === 'ArrowLeft') view.yaw -= Math.PI / 12
    else if (e.key === 'ArrowDown') view.pitch = cap(view.pitch - 0.18, -1.51, 1.51)
    else if (e.key === 'ArrowUp') view.pitch = cap(view.pitch + 0.18, -1.51, 1.51)
    else return
    e.preventDefault()
    pause()
  }
  function reset() {
    view.yaw = view.pitch = view.tx = view.ty = view.force = 0
    point.weight = 0
    schedule()
  }
  function dispose() {
    if (!alive) return
    alive = false
    job.terminate()
    clearTimeout(watchdog)
    cancelAnimationFrame(id)
    observer.disconnect()
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('blur', lift)
    reduce.removeEventListener('change', motion)
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerleave', leave)
    canvas.removeEventListener('lostpointercapture', lift)
    canvas.removeEventListener('webglcontextlost', failed)
    canvas.removeEventListener('keydown', key)
    engine?.dispose()
  }
  function failed() {
    if (!alive) return
    dispose()
    report.playing(false)
    report.status('still')
  }
  job.onmessage = (event: MessageEvent<Float32Array[]>) => {
    if (!alive) return
    clearTimeout(watchdog)
    job.terminate()
    try {
      engine = sparkles(canvas, event.data)
      observer.observe(canvas)
      observer.observe(stage)
      document.addEventListener('visibilitychange', visibility)
      window.addEventListener('blur', lift)
      reduce.addEventListener('change', motion)
      canvas.addEventListener('pointerdown', down)
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerleave', leave)
      canvas.addEventListener('lostpointercapture', lift)
      canvas.addEventListener('webglcontextlost', failed)
      canvas.addEventListener('keydown', key)
      measure()
    } catch {
      failed()
    }
  }
  job.onerror = failed
  job.onmessageerror = failed
  job.postMessage(98304)
  return {
    dispose,
    setPlay,
    reset,
    choose(target: number) {
      pause()
      if (reduce.matches || target === view.progress) update(target)
      else transition = target
    },
    scrub(value: number) {
      pause()
      update(value)
    },
    palette(index: number) {
      view.palette = index
      schedule()
    },
    snapshot() {
      pause()
      return linkFor(view)
    },
    async save() {
      pause()
      if (!engine || !alive) return
      const portrait = width < height
      const w = portrait ? 1350 : 2160,
        h = portrait ? 2160 : 1350
      let encoding: Promise<Blob | null>
      try {
        engine.resize(w, h)
        engine.draw(view, { x: w / 2, y: h / 2, scale: Math.min(w, h) * 0.25 })
        // Capture the fresh WebGL buffer before yielding to the browser. Restore
        // the page's framing immediately, even while the PNG is being encoded.
        encoding = new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      } finally {
        if (alive) paint()
      }
      const image = await encoding
      if (!image) throw new Error('Image indisponible')
      if (alive) download(image, 'image/png', 'super-orto-immersion.png')
    },
  }
}
