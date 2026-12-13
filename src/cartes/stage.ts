import Builder from '../prism/build.worker.ts?worker'
import type { Sculpture } from '../prism/sculpture'
import { illuminate, type Angles, type Framing } from './draw'
import type { Printed } from './press'

export type Phase = 'still' | 'loading' | 'live' | 'economy'
export type Control = ReturnType<typeof stage>
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const pi = Math.PI
const resting: Angles = { x: -0.115, y: -0.19, z: 0.095 }
const reverse: Angles = { x: 0, y: pi, z: 0 }
export function stage(
  canvas: HTMLCanvasElement,
  target: HTMLButtonElement,
  back: boolean,
  playing: boolean,
  setPhase: (p: Phase) => void,
  flip: () => void,
) {
  let active = true
  const worker = new Builder()
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  let engine: ReturnType<typeof illuminate> | undefined
  let binding: Printed | undefined
  let print: Printed | undefined
  let drag: { x: number; y: number; yaw: number; id: number; distance: number } | null = null
  let cursor: Angles | null = null
  const state = { ...(back ? reverse : resting) }
  let frame = 0,
    last = 0,
    clock = 0,
    quiet = 0,
    slow = 0
  let suppress = false
  let dirty = true
  let size: Framing = [166, 104, 0.5, 0.5]
  let budget = 2_350_000
  const cleanup = new AbortController()
  const opts = { signal: cleanup.signal }
  const resize = new ResizeObserver(() => {
    dirty = true
    start()
  })
  function bounds() {
    const c = canvas.getBoundingClientRect(),
      r = target.getBoundingClientRect()
    if (!c.width || !r.width || !c.height) return
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      2.4,
      Math.sqrt(budget / (c.width * c.height)),
      3620 / Math.max(c.width, c.height),
    )
    const w = Math.round(c.width * dpr),
      h = Math.round(c.height * dpr)
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    const k = 85 / r.width
    size = [
      c.width * k,
      c.height * k,
      (r.left - c.left + r.width * 0.5) / c.width,
      1 - (r.top - c.top + r.height * 0.5) / c.height,
    ]
    dirty = false
  }
  function start() {
    if (active && !document.hidden && engine && print && !frame) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (!engine || !active || !print || document.hidden) return
    const animate = playing && !back && !cursor && !drag
    if (engine.pending() && (!last || now - last < 330)) {
      start()
      return
    }
    if (animate && quiet > 10 && now - last < 31) {
      start()
      return
    }
    const diff = last ? (now - last) * 0.001 : 0.034
    const dt = clamp(diff, 0.004, 0.065)
    last = now
    if (animate) {
      clock += dt
      if (quiet > 12 && diff > 0.07 && ++slow > 5 && budget > 900_000) {
        budget *= 0.72
        slow = 0
        dirty = true
      }
    }
    if (dirty) bounds()
    const dest =
      cursor ??
      (back
        ? reverse
        : animate
          ? {
              x: resting.x + 0.063 * Math.sin(clock * 0.8),
              y: resting.y + 0.155 * Math.sin(clock * 0.82),
              z: resting.z + 0.025 * Math.sin(clock * 0.57),
            }
          : resting)
    const f = media.matches ? 1 : 1 - Math.exp(-dt * (drag ? 38 : cursor ? 14 : 9.6))
    let moving = false
    for (const axis of ['x', 'y', 'z'] as const) {
      let gap = dest[axis] - state[axis]
      if (axis === 'y' && !drag) gap -= Math.round(gap / (2 * pi)) * (2 * pi)
      if (Math.abs(gap) < 0.0012 || f === 1) state[axis] = dest[axis]
      else {
        state[axis] += gap * f
        moving = true
      }
    }
    try {
      engine.paint(print, state, clock, size)
      if (!quiet) setPhase('live')
      quiet++
      const face = Math.cos(state.y) >= 0 ? 'recto' : 'verso'
      if (face !== canvas.dataset.face) canvas.dataset.face = face
      if (animate || moving) start()
      else last = 0
    } catch {
      fail()
    }
  }
  async function load() {
    const photo = binding
    if (!engine || !photo || !active) return
    try {
      await engine.prepare(photo)
      if (!active || photo !== binding) return
      print = photo
      start()
    } catch {
      fail()
    }
  }
  function stop() {
    active = false
    worker.terminate()
    clearTimeout(timer)
    cleanup.abort()
    cancelAnimationFrame(frame)
    resize.disconnect()
    engine?.dispose()
    engine = undefined
    print = undefined
    binding = undefined
  }
  function fail() {
    if (!active) return
    stop()
    setPhase('still')
  }
  const timer = window.setTimeout(fail, 15000)
  worker.onerror = worker.onmessageerror = fail
  worker.onmessage = ({ data }: MessageEvent<Sculpture>) => {
    worker.terminate()
    if (!active) return
    clearTimeout(timer)
    try {
      engine = illuminate(canvas, data)
      void load()
    } catch {
      fail()
    }
  }
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!document.hidden) {
        last = 0
        start()
      } else {
        cancelAnimationFrame(frame)
        frame = 0
      }
    },
    opts,
  )
  canvas.addEventListener('webglcontextlost', fail, opts)
  window.addEventListener(
    'resize',
    () => {
      dirty = true
      start()
    },
    opts,
  )
  media.addEventListener(
    'change',
    () => {
      cursor = null
      start()
    },
    opts,
  )
  resize.observe(canvas)
  resize.observe(target)
  target.addEventListener(
    'pointerdown',
    (event) => {
      if (!event.isPrimary || event.button !== 0 || !engine || !print) return
      suppress = false
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        yaw: back ? pi : resting.y,
        distance: 0,
      }
      target.setPointerCapture(event.pointerId)
    },
    opts,
  )
  target.addEventListener(
    'pointermove',
    (event) => {
      if (!event.isPrimary || !engine || !print) return
      const r = target.getBoundingClientRect()
      if (drag) {
        if (event.pointerId !== drag.id) return
        const dx = event.clientX - drag.x,
          dy = event.clientY - drag.y
        drag.distance = Math.max(Math.hypot(dx, dy), drag.distance)
        if (drag.distance < 6) return
        cursor = {
          x: clamp((dy / r.height) * 1.58, -0.52, 0.52),
          y: drag.yaw + clamp((dx / r.width) * 4.75, -3.55, 3.55),
          z: 0,
        }
      } else if (!back && event.pointerType === 'mouse' && !media.matches) {
        const x = clamp(((event.clientX - r.left) / r.width) * 2 - 1, -1, 1)
        const y = clamp(((event.clientY - r.top) / r.height) * 2 - 1, -1, 1)
        cursor = { x: -0.26 * y - 0.04, y: -0.38 * x - 0.075, z: 0.052 - 0.035 * x }
      }
      start()
    },
    opts,
  )
  function finish(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return
    suppress = drag.distance >= 6
    if (suppress && event.type === 'pointerup' && cursor && Math.cos(cursor.y) < 0 !== back) flip()
    drag = null
    cursor = null
    start()
  }
  target.addEventListener('pointerup', finish, opts)
  target.addEventListener('lostpointercapture', finish, opts)
  target.addEventListener('pointercancel', finish, opts)
  target.addEventListener(
    'pointerleave',
    () => {
      if (!drag) {
        cursor = null
        start()
      }
    },
    opts,
  )
  target.addEventListener(
    'click',
    (event) => {
      if (suppress && event.detail !== 0) {
        event.stopPropagation()
        event.preventDefault()
      }
      suppress = false
    },
    opts,
  )
  return {
    update(photo: Printed | undefined, reverse: boolean, running: boolean) {
      if (!active) return
      if (back !== reverse || running !== playing) {
        cursor = null
        drag = null
      }
      playing = running
      back = reverse
      if (binding !== photo) {
        binding = photo
        void load()
      }
      start()
    },
    stop,
  }
}
