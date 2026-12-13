import { collection, distance, orbit, layout, stillFor, wrap, type Choice } from './collection'
import type { Motion, theatre } from './theatre'

export type Phase = 'loading' | 'economy' | 'live' | 'still'
type Screen = ReturnType<typeof theatre>
type Spin = { start: number; from: number; to: number; duration: number }
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const glide = (t: number) => t * t * t * (10 + t * (-15 + 6 * t))
const cycle = (job: Spin, t: number) =>
  job.from + (job.to - job.from) * glide(clamp((t - job.start) / job.duration, 0, 1))
export function carousel(
  host: HTMLDivElement,
  first: Choice,
  choose: (index: number, toggle: boolean) => void,
  status: (s: Phase) => void,
  asset: (url: string) => string = (url) => url,
) {
  const canvas = host.querySelector('canvas')!
  const figures = [...host.querySelectorAll<HTMLImageElement>('[data-orb]')]
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const save = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  const motion: Motion = {
    seconds: 0,
    cursor: first.at,
    phases: collection.map((_, i) => Number(i === first.at && first.other)),
    yaw: 0,
    pitch: 0,
  }
  let phase: Phase = save ? 'economy' : 'loading',
    gallery: Screen | undefined
  let choice = first,
    ticket = 0,
    previous = 0,
    w = 1,
    h = 1,
    visible = true,
    active = true
  let autoplay = !reduce.matches && !save,
    spin: Spin | undefined,
    turn: Spin | undefined,
    fx = 0,
    fy = 0,
    frozen = false
  let quality = 1,
    history = 0,
    budget = 0
  const ready = new Set<number>()
  let drag: { id: number; x: number; y: number; cursor: number; moved: boolean } | undefined
  const unavailable = new Set<number>()
  function request() {
    if (active && !ticket && visible && !document.hidden) ticket = requestAnimationFrame(run)
  }
  function update(value: Phase) {
    phase = value
    status(value)
    request()
  }
  function still() {
    if (!active || phase === 'still') return
    canvas.removeEventListener('webglcontextlost', lost)
    gallery?.dispose()
    gallery = undefined
    ready.clear()
    delete host.dataset.live
    update('still')
  }
  function lost(event: Event) {
    event.preventDefault()
    still()
  }
  function size() {
    w = Math.max(host.clientWidth, 1)
    h = Math.max(host.clientHeight, 1)
    const { shift } = layout(w, h)
    host.style.setProperty('--shift', shift + 'px')
    request()
  }
  async function start() {
    if (gallery || !active || phase === 'still') return
    update('loading')
    try {
      if (
        !canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' })
      ) {
        still()
        return
      }
      const module = await import('./theatre')
      if (!active || phase !== 'loading') return
      gallery = module.theatre(canvas)
      const current = gallery
      canvas.addEventListener('webglcontextlost', lost)
      // Let the selected subject draw first. Keep each fallback independent,
      // e.g. a missing cabinet asset does not affect the other four spheres.
      async function one(i: number) {
        try {
          await current.prepare(i)
          if (!active || gallery !== current) return
          ready.add(i)
          host.dataset.live = collection
            .filter((_, k) => ready.has(k))
            .map((m) => m.key)
            .join(' ')
        } catch {
          if (!active || gallery !== current) return
          unavailable.add(i)
        }
        request()
      }
      const index = choice.at
      await one(index)
      if (!active || gallery !== current) return
      update('live')
      await Promise.all([one(wrap(index - 1)), one(wrap(index + 1))])
      if (!active || gallery !== current) return
      await Promise.all([one(wrap(index - 2)), one(wrap(index + 2))])
      if (!ready.size) still()
    } catch {
      still()
    }
  }
  function posters() {
    const data = layout(w, h)
    for (let i = 0; i < figures.length; i++) {
      const item = figures[i]
      const box = orbit(data, distance(motion.cursor, i))
      const show = !ready.has(i) && box.opacity > 0
      if (show) {
        // Draw the lightweight thumbnails from the first frame. Only the
        // active fallback needs the full-size image if a model cannot load.
        const mini = box.size < 0.72 || (phase !== 'still' && !unavailable.has(i))
        const url = asset(stillFor(collection[i].key, motion.phases[i] > 0.5, mini))
        if (item.getAttribute('src') !== url) item.setAttribute('src', url)
        const extent = 2.44 * box.r
        item.style.width = extent + 'px'
        item.style.transform =
          'translate3d(' + (box.x - extent / 2) + 'px,' + (box.y - extent / 2) + 'px,0)'
        item.style.opacity = String(box.opacity * (0.7 + box.size * 0.3))
        if (item.hidden) item.hidden = false
      } else if (!item.hidden) item.hidden = true
    }
  }
  function run(now: number) {
    ticket = 0
    if (!active || !visible || document.hidden) return
    const passive = autoplay && phase === 'live'
    const delta = previous ? now - previous : 0
    if (
      passive &&
      delta < 27 &&
      previous &&
      !spin &&
      !turn &&
      !drag &&
      Math.abs(motion.yaw - fx) < 0.005 &&
      Math.abs(motion.pitch - fy) < 0.005
    ) {
      request()
      return
    }
    const dt = clamp(delta, 0, 60)
    previous = now
    if (passive) motion.seconds += dt * 0.001
    if (spin) {
      if (now > spin.start + spin.duration || reduce.matches) {
        motion.cursor = wrap(spin.to)
        spin = undefined
      } else motion.cursor = cycle(spin, now)
    }
    if (turn) {
      if (now > turn.start + turn.duration || reduce.matches) {
        motion.phases[choice.at] = turn.to
        turn = undefined
      } else motion.phases[choice.at] = cycle(turn, now)
    }
    const drift = reduce.matches ? 1 : 1 - Math.exp(-Math.max(1, dt) / 120)
    motion.yaw += (fx - motion.yaw) * drift
    motion.pitch += (fy - motion.pitch) * drift
    const tilt = Math.abs(motion.yaw - fx) + Math.abs(motion.pitch - fy) > 0.0009
    const moving = !!(spin || turn || tilt || drag)
    try {
      if (gallery && ready.size) {
        const snap = !moving && !passive
        if (!snap && delta > 0 && delta < 140) {
          history += delta
          budget++
          if (budget >= 12) {
            if (history / budget > 46 && quality > 0.59) quality -= 0.13
            else if (history / budget < 24 && quality < 0.93) quality = Math.min(1, quality + 0.08)
            history = budget = 0
          }
        }
        const ratio =
          Math.min(
            2.35,
            Math.max(snap ? 1.58 : 1.28, devicePixelRatio),
            Math.sqrt((snap ? 2450000 : 1390000) / (w * h)),
            3920 / w,
            3920 / h,
          ) * (snap ? 1 : quality)
        gallery.resize(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)))
        gallery.draw(motion, snap, ratio)
        if (gallery.lost()) throw new Error('Dessin interrompu.')
      }
      posters()
    } catch {
      still()
      return
    }
    if (spin || turn || tilt || passive) request()
    else previous = 0
  }
  function moveTo(target: number) {
    const jump = distance(motion.cursor, target)
    if (Math.abs(jump) > 0.0001 && !reduce.matches) {
      spin = {
        start: performance.now(),
        from: motion.cursor,
        to: motion.cursor + jump,
        duration: Math.min(1120, 420 + Math.abs(jump) * 452),
      }
    } else {
      spin = undefined
      motion.cursor = target
    }
    request()
  }
  function show(next: Choice) {
    if (next.at !== choice.at) {
      motion.phases[choice.at] = choice.other ? 1 : 0
      turn = undefined
      motion.phases[next.at] = Number(next.other)
      moveTo(next.at)
    } else if (next.other !== choice.other) {
      const target = Number(next.other)
      if (reduce.matches || !ready.has(choice.at)) {
        motion.phases[choice.at] = target
        turn = undefined
      } else
        turn = {
          start: performance.now(),
          from: motion.phases[choice.at],
          to: target,
          duration: choice.at === 4 ? 1690 : 1030,
        }
    }
    choice = next
    request()
  }
  function locate(x: number, y: number) {
    const rect = host.getBoundingClientRect()
    const frame = layout(rect.width, rect.height)
    const hit = collection
      .map((_, i) => ({ i, b: orbit(frame, distance(motion.cursor, i)) }))
      .filter(
        ({ b }) => b.opacity > 0.4 && Math.hypot(x - rect.left - b.x, y - rect.top - b.y) < b.r * 1.04,
      )
      .sort((a, b) => b.b.r - a.b.r)
    return hit[0]?.i
  }
  function down(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary || (e.target as HTMLElement).closest('button,a')) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cursor: motion.cursor, moved: false }
    host.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    if (drag) {
      if (e.pointerId !== drag.id) return
      const dx = e.clientX - drag.x
      if (!drag.moved && Math.abs(dx) < 6) return
      drag.moved = true
      host.dataset.drag = 'true'
      spin = undefined
      fx = fy = 0
      const gap = layout(w, h).gap
      motion.cursor = drag.cursor - clamp(dx / (gap * 1.18), -1.6, 1.6)
      request()
    } else if (e.pointerType === 'mouse') {
      const rect = host.getBoundingClientRect()
      const over = locate(e.clientX, e.clientY)
      const target = over === undefined ? '' : String(over)
      if (host.dataset.at !== target) host.dataset.at = target
      if (!reduce.matches && !frozen) {
        const { r, cx, cy } = layout(rect.width, rect.height)
        fx = clamp((e.clientX - rect.left - cx) / r, -1, 1) * 0.32
        fy = clamp((cy - e.clientY + rect.top) / r, -1, 1) * 0.24
        request()
      }
    }
  }
  function up(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return
    const from = drag
    drag = undefined
    delete host.dataset.drag
    if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId)
    if (e.type === 'pointerup') {
      if (!from.moved) {
        const index = locate(e.clientX, e.clientY)
        if (index !== undefined) choose(index, index === choice.at)
        return
      }
      const dx = e.clientX - from.x
      if (Math.abs(dx) > Math.min(59, w * 0.12)) {
        const goal = wrap(Math.round(from.cursor) + (dx > 0 ? -1 : 1))
        if (goal === choice.at) moveTo(goal)
        else choose(goal, false)
        return
      }
    }
    moveTo(choice.at)
  }
  function release() {
    fx = fy = 0
    host.dataset.at = ''
    request()
  }
  function wake() {
    previous = 0
    request()
  }
  const sizeWatch = new ResizeObserver(size)
  const inView = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting)
    wake()
  })
  sizeWatch.observe(host)
  inView.observe(host)
  host.addEventListener('pointerdown', down)
  host.addEventListener('pointermove', move)
  host.addEventListener('pointerup', up)
  host.addEventListener('pointercancel', up)
  host.addEventListener('lostpointercapture', up)
  host.addEventListener('pointerleave', release)
  document.addEventListener('visibilitychange', wake)
  size()
  if (save) update('economy')
  else void start()
  posters()
  return {
    show,
    play(want: boolean) {
      frozen = !want
      autoplay = want
      if (!want) fx = fy = 0
      if (want && phase === 'economy') void start()
      request()
    },
    stop() {
      active = false
      cancelAnimationFrame(ticket)
      sizeWatch.disconnect()
      inView.disconnect()
      host.removeEventListener('pointerdown', down)
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerup', up)
      host.removeEventListener('pointercancel', up)
      host.removeEventListener('lostpointercapture', up)
      host.removeEventListener('pointerleave', release)
      document.removeEventListener('visibilitychange', wake)
      canvas.removeEventListener('webglcontextlost', lost)
      gallery?.dispose()
    },
  }
}
