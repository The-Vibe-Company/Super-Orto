import BuildWorker from './build.worker.ts?worker'
import { initial, prism, type Pose } from './draw'
import type { Sculpture } from './sculpture'
import type { Shell } from './sections'

const clamp = (n: number, l: number, h: number) => Math.min(h, Math.max(l, n))
const radians = Math.PI / 180
type Ready = 'interactive' | 'fallback'
export type LayerState = 'idle' | 'loading' | 'ready' | 'error'
export type SculptureView = ReturnType<typeof mountSculpture>
export function mountSculpture(
  canvas: HTMLCanvasElement,
  setState: (s: Ready) => void,
  pause: () => void,
  ready: (s: LayerState) => void,
  entrance = false,
) {
  const builder = new BuildWorker()
  let engine: ReturnType<typeof prism> = null
  let frame = 0,
    last = 0,
    elapsed = 0,
    change = -5,
    speed = 0,
    sampled = 0,
    budget = 0,
    quality = 0
  let active = true,
    moving = false,
    live = false,
    outside = false,
    slow = false
  let drag: { id: number; x: number; y: number; yaw: number; pitch: number; at: number } | null = null
  const pose: Pose = { ...initial, angles: { ...initial.angles } }
  let choice = 0,
    preparing = false,
    celestial = false
  function finish(value: number) {
    choice = value
    if (!active || pose.finish === value) return
    endEntrance()
    if (value === 3 && !celestial) {
      if (preparing || !engine) return
      preparing = true
      canvas.dataset.nebula = 'loading'
      void engine
        .cosmos()
        .then(() => {
          if (!active) return
          preparing = false
          celestial = true
          canvas.dataset.nebula = 'ready'
          if (choice === 3) finish(3)
          else wake()
        })
        .catch(() => {
          if (!active) return
          preparing = false
          delete canvas.dataset.nebula
          if (choice === 3) fail()
          else wake()
        })
      return
    }
    if (value === 3 && moving && quality < 2) {
      sampled = budget = last = 0
      calibrating = true
      quality = 2
    }
    pose.previous = pose.finish
    pose.finish = value
    change = moving && live ? elapsed : elapsed - 1
    wake()
  }
  const dest = { yaw: 0, pitch: 0, mx: 0, my: 0, scroll: 0 }
  const angle = { ...dest }
  let stream: ReturnType<typeof import('./stream').makeStream> | undefined
  let positions: Float32Array | undefined
  let requested = false
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  let welcome = entrance && !reduce.matches && !connection?.saveData && window.scrollY < 12
  // Measure on a mid-sized frame first. A full-size, four-bounce probe
  // would stall the start of the animation on software WebGL renderers.
  let calibrating = welcome
  if (calibrating) quality = 2
  let loadingLight = false
  let light: ReturnType<typeof import('./glide').glide> | undefined
  let since = 0
  const duration = 3
  function endEntrance() {
    welcome = false
    if (!light) return
    light.dispose()
    light = undefined
    delete canvas.dataset.gliding
  }
  // The surface, controls and interaction are already live before this one-shot
  // effect loads. Never start it late or resume it over a user's chosen view.
  function beginEntrance() {
    if (!welcome || loadingLight || !engine || !moving || !positions) return
    const count = positions.length / 3
    loadingLight = true
    void import('./glide')
      .then(({ glide }) => {
        if (
          !welcome ||
          !active ||
          !engine ||
          !moving ||
          outside ||
          document.hidden ||
          reduce.matches ||
          connection?.saveData ||
          elapsed > 0.9
        )
          return
        light = glide(engine.gl, count)
        since = elapsed
        canvas.dataset.gliding = 'true'
        wake()
      })
      .catch(endEntrance)
  }
  let adjusting = false,
    finishAdjustment = 0
  function adjust() {
    if (moving) return
    adjusting = true
    clearTimeout(finishAdjustment)
    finishAdjustment = window.setTimeout(() => {
      adjusting = false
      wake()
    }, 160)
  }
  const controller = new AbortController()
  let original: (Shell & { size: number[] }) | undefined
  let sheets: ReturnType<typeof import('./cuts').lights> | undefined
  let loading = false,
    requestedGap = 0,
    animateGap = false
  function lift(fraction: number, direct = false) {
    endEntrance()
    requestedGap = fraction
    animateGap = !direct
    if (direct) adjust()
    if (sheets) {
      wake()
      return
    }
    if (!original || !engine || !active || loading || !fraction) return
    loading = true
    ready('loading')
    const { gl } = engine
    const shell = original
    void import('./split')
      .then(({ makeLayers }) => makeLayers(gl, shell, shell.size, controller.signal))
      .then((next) => {
        if (!active) return next.dispose()
        sheets = next
        original = undefined
        ready('ready')
        wake()
      })
      .catch(() => {
        if (!active) return
        requestedGap = 0
        ready('error')
        wake()
      })
      .finally(() => {
        loading = false
      })
  }

  function follow() {
    const enabled = moving && !reduce.matches && !slow
    if (stream) {
      stream.update(enabled)
      return
    }
    if (!enabled || requested || !positions || window.scrollY < 12 || window.scrollY > 1900) return
    requested = true
    if (connection?.saveData) {
      positions = undefined
      return
    }
    void import('./stream')
      .then(({ makeStream }) => {
        if (!active || !positions) return
        stream = makeStream(canvas, positions, pose, () => quality)
        positions = undefined
        stream?.update(moving && !reduce.matches && !slow)
      })
      .catch(() => {
        // This layer is optional. Leave the sculpture and the planning fully interactive.
        positions = undefined
      })
  }

  function wake() {
    if (!active || !engine || frame || outside || document.hidden) return
    frame = requestAnimationFrame(draw)
  }
  function visibility() {
    last = 0
    if (document.hidden) {
      endEntrance()
      release()
    } else wake()
  }
  function stop() {
    if (!active) return
    active = false
    builder.terminate()
    cancelAnimationFrame(frame)
    clearTimeout(finishAdjustment)
    resize.disconnect()
    observe.disconnect()
    canvas.removeEventListener('webglcontextlost', fail)
    canvas.removeEventListener('pointerdown', press)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('lostpointercapture', endDrag)
    canvas.removeEventListener('keydown', key)
    window.removeEventListener('pointermove', look)
    window.removeEventListener('blur', release)
    window.removeEventListener('scroll', scroll)
    document.removeEventListener('visibilitychange', visibility)
    stream?.stop()
    stream = undefined
    positions = undefined
    controller.abort()
    delete canvas.dataset.nebula
    delete canvas.dataset.finish
    original = undefined
    endEntrance()
    sheets?.dispose()
    engine?.dispose()
  }
  function fail() {
    if (!active) return
    stop()
    setState('fallback')
  }
  let width = canvas.clientWidth
  function dimensions() {
    width = canvas.clientWidth
    wake()
  }
  function resolution() {
    // When the user pauses, restore the full-resolution multi-bounce render.
    const level = moving || (!live && welcome) ? quality : adjusting || drag ? 3 : 0
    const cap = [1220, 860, 635, pose.finish === 3 ? (pose.sections ? 388 : 432) : 475][level]
    const target = Math.min(
      cap,
      Math.max(256, Math.round(width * Math.min(Math.max(1.55, devicePixelRatio), 2))),
    )
    if (canvas.width !== target || canvas.height !== target) canvas.width = canvas.height = target
    return level >= 2
  }
  function sample(delta: number) {
    if (slow || !moving || drag || !delta) return
    if (++sampled === 1) return
    if (calibrating) {
      budget += Math.min(delta, 125)
      if (sampled < 4) return
      const mean = budget / (sampled - 1)
      if (mean <= 37) quality--
      else if (mean > 45) quality++
      calibrating = mean <= 37 && quality > 0
      sampled = budget = 0
      return
    }
    if (!quality && delta > 110 && sampled > 2) {
      quality = 2
      sampled = budget = 0
      return
    }
    budget += Math.min(190, delta)
    if (sampled < (quality === 0 ? 5 : 10)) return
    const mean = budget / (sampled - 1)
    sampled = budget = 0
    if (quality === 0 && mean >= 61) quality = 2
    else if (quality < 3 && mean > 44) quality++
    else if (quality === 3 && mean > 105) {
      slow = true
      freeze()
      pause()
    }
  }
  const resize = new ResizeObserver(dimensions)
  const observe = new IntersectionObserver(([entry]) => {
    outside = !entry.isIntersecting
    if (!outside) {
      scroll()
      last = 0
      wake()
    } else {
      endEntrance()
      release()
    }
  })
  function draw(now: number) {
    frame = 0
    if (!engine || !active || outside || document.hidden) return
    if (!live && preparing && choice === 3) return
    const dt = last ? clamp((now - last) / 1000, 0.002, 0.083) : 0
    // Don't queue more work if the last frame is still running on the GPU.
    if (engine.pending() || (moving && !drag && last && now - last < 23)) {
      wake()
      return
    }
    sample(last ? now - last : 0)
    last = now
    if (moving) elapsed += dt
    if (!drag && moving && Math.abs(speed) > 0.025) {
      dest.yaw += speed * dt
      speed *= Math.exp(-5.4 * dt)
    }
    const ease = moving ? 1 - Math.exp(-dt * (drag ? 28 : 10)) : 1
    let dirty = false
    for (const k of Object.keys(dest) as (keyof typeof dest)[]) {
      const dist = dest[k] - angle[k]
      angle[k] += ease * dist
      if (Math.abs(dist) > 0.001 && ease < 1) dirty = true
    }
    const { mx, my, yaw, pitch, scroll } = angle
    const wave = elapsed * 0.71
    pose.angles.x = initial.angles.x + pitch + 0.06 * Math.sin(wave) + 0.14 * my - 0.26 * scroll
    pose.angles.y = initial.angles.y + yaw + 0.184 * Math.sin(wave * 0.81) + 0.23 * mx + 1.23 * scroll
    pose.angles.z = initial.angles.z + 0.045 * Math.sin(wave * 0.62) - 0.042 * mx + 0.27 * scroll
    pose.lightX = -0.044 * Math.sin(wave * 1.1) - mx * 0.081
    pose.lightY = 0.034 * Math.sin(wave * 0.9) + my * 0.057
    pose.zoom = 1 - 0.195 * scroll + 0.015 * Math.sin(wave)
    pose.clock = elapsed
    pose.reveal = moving ? clamp((elapsed - change) * 1.25, 0, 1) : 1
    if (sheets) {
      const goal = requestedGap
      const delta = goal - sheets.amount
      if (!moving || reduce.matches || !animateGap || Math.abs(delta) < 0.0002) sheets.amount = goal
      else sheets.amount += clamp(delta, -dt * 0.88, dt * 0.88)
      if (Math.abs(sheets.amount - goal) > 0.0001) dirty = true
      const value = String(Math.round(sheets.amount * 100))
      if (canvas.dataset.opening !== value) canvas.dataset.opening = value
    }
    if (!sheets?.amount) pose.sections = undefined
    if (light && (elapsed - since >= duration || !moving || reduce.matches)) endEntrance()
    try {
      engine.render(
        pose,
        resolution(),
        light
          ? (turn) => light?.paint(turn, pose.zoom, (elapsed - since) / duration, quality === 3)
          : undefined,
        sheets?.amount ? sheets.draw : undefined,
      )
    } catch {
      return fail()
    }
    if (canvas.dataset.finish !== String(pose.finish)) canvas.dataset.finish = String(pose.finish)
    if (moving && (dirty || drag)) stream?.orient()
    if (!live) {
      live = true
      setState('interactive')
    }
    const degrees = String(((Math.round(yaw / radians) % 360) + 360) % 360)
    if (canvas.getAttribute('aria-valuenow') !== degrees) canvas.setAttribute('aria-valuenow', degrees)
    if (moving || dirty) wake()
    else last = 0
  }
  function scroll() {
    if (window.scrollY >= 12) endEntrance()
    follow()
    if (!moving || outside) return
    dest.scroll = clamp(window.scrollY / innerHeight, 0, 1)
  }
  function look(e: PointerEvent) {
    if (!moving || drag || outside || e.pointerType !== 'mouse') return
    dest.mx = clamp((e.clientX / innerWidth) * 2 - 1, -1, 1)
    dest.my = clamp((e.clientY / innerHeight) * 2 - 1, -1, 1)
  }
  function press(e: PointerEvent) {
    if (e.button !== 0 || !e.isPrimary || drag) return
    endEntrance()
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      yaw: angle.yaw,
      pitch: angle.pitch,
      at: e.timeStamp,
    }
    canvas.setPointerCapture(e.pointerId)
    speed = 0
    wake()
  }
  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return
    const scale = 5.8 / canvas.clientWidth
    const yaw = drag.yaw + (e.clientX - drag.x) * scale
    const dt = e.timeStamp - drag.at
    if (dt >= 5) speed = clamp(((yaw - dest.yaw) * 1000) / dt, -4.2, 4.2)
    drag.at = e.timeStamp
    dest.yaw = yaw
    if (e.pointerType !== 'touch')
      dest.pitch = clamp(drag.pitch + (e.clientY - drag.y) * scale, -1.47, 1.08)
    wake()
  }
  function endDrag(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return
    if (e.timeStamp - drag.at > 68) speed = 0
    drag = null
    wake()
  }
  function release() {
    if (moving) dest.mx = dest.my = 0
    speed = 0
    drag = null
  }
  function freeze() {
    endEntrance()
    moving = false
    stream?.update(false)
    release()
    Object.assign(dest, angle)
    change = -5
  }
  function reset() {
    endEntrance()
    release()
    dest.mx = dest.my = 0
    if (!moving) dest.scroll = 0
    dest.yaw = dest.pitch = 0
    angle.yaw %= Math.PI * 2
    if (angle.yaw > Math.PI) angle.yaw -= Math.PI * 2
    if (angle.yaw < -Math.PI) angle.yaw += Math.PI * 2
    wake()
  }
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Home') reset()
    else if (e.key === 'End') dest.yaw = 359 * radians
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') dest.yaw += 15 * radians
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') dest.yaw -= 15 * radians
    else return
    endEntrance()
    speed = 0
    e.preventDefault()
    wake()
  }
  builder.onerror = fail
  builder.onmessage = (event: MessageEvent<Sculpture>) => {
    builder.terminate()
    if (!active) return
    try {
      engine = prism(canvas, event.data)
      if (!engine) return fail()
      finish(choice)
      positions = event.data.positions
      const { faces, normals, size } = event.data
      original = { faces, normals, size, positions: event.data.positions }
      resize.observe(canvas)
      observe.observe(canvas)
      canvas.addEventListener('webglcontextlost', fail)
      canvas.addEventListener('pointerdown', press)
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('lostpointercapture', endDrag)
      canvas.addEventListener('keydown', key)
      window.addEventListener('pointermove', look, { passive: true })
      window.addEventListener('scroll', scroll, { passive: true })
      window.addEventListener('blur', release)
      document.addEventListener('visibilitychange', visibility)
      scroll()
      dimensions()
      beginEntrance()
    } catch {
      fail()
    }
  }
  return {
    stop,
    reset,
    lift,
    orient(yaw: number, pitch: number) {
      endEntrance()
      dest.yaw = angle.yaw = yaw * radians
      dest.pitch = angle.pitch = pitch * radians
      wake()
    },
    angle() {
      return {
        yaw: ((Math.round(angle.yaw / radians) % 360) + 360) % 360,
        pitch: clamp(Math.round(angle.pitch / radians), -84, 61),
      }
    },
    play(animate: boolean) {
      if (moving === animate) return
      if (animate) {
        moving = true
        scroll()
        beginEntrance()
      } else freeze()
      last = 0
      wake()
    },
    finish,
  }
}
