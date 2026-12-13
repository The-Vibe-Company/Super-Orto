import { approach, camera, degrees, orbit, type View } from './camera'
import { frame, rooms, type Choice } from './places'
import { pavilion } from './draw'
import type { PavilionMesh } from './unpack'

export type Phase = 'still' | 'live' | 'loading' | 'economy'
export type Controller = {
  select: (choice: Choice) => void
  reset: () => void
  dispose: () => void
}

// Use the very same orthographic projection for the HTML controls, the shadow
// beneath the slab and the geometry. The frame always occupies a 100 × 74.2 box.
export function position(host: HTMLElement, view: View) {
  const { project, size } = camera(view, 100, 74.2)
  const shadow = host.querySelector<HTMLElement>('.pv-shadow')
  if (shadow) {
    const { x, y } = project([-0.135, -0.837, 0.01])
    const c = Math.cos(view.yaw),
      s = Math.sin(view.yaw),
      t = Math.sin(view.altitude)
    Object.assign(shadow.style, {
      left: x + '%',
      top: y / 0.742 + '%',
      width: 11.42 * size + '%',
      height: (8.382 * size) / 0.742 + '%',
      transform: 'matrix(' + [c, s * t, -s, c * t, 0, 0].join(',') + ') translate(-50%,-50%)',
    })
  }
  host.querySelectorAll<HTMLElement>('[data-pv-pin]').forEach((pin, i) => {
    const { x, y } = project(rooms[i].pin)
    pin.style.left = x + '%'
    pin.style.top = y / 0.742 + '%'
  })
}

// A frame is scheduled only in response to a gesture, a camera move or a resize.
// No continuous animation loop runs on a stationary model, even in the foreground.
export function operate(
  canvas: HTMLCanvasElement,
  model: PavilionMesh,
  first: Choice,
  paint: (view: View) => void,
  failed: () => void,
): Controller {
  const renderer = pavilion(canvas, model)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let choice = first,
    view = frame(first),
    target = view
  let travel: { time: number; from: View; duration: number } | null = null
  let pointer: { id: number; x: number; y: number } | null = null
  let visible = true,
    finished = false,
    next = 0
  const gl = canvas.getContext('webgl2')!
  let gate: WebGLSync | null = null
  function dirty() {
    if (!finished && visible && !document.hidden && !next) next = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    next = 0
    if (finished || document.hidden || !visible) return
    if (gate) {
      const result = gl.clientWaitSync(gate, 0, 0)
      if (result === gl.TIMEOUT_EXPIRED) {
        dirty()
        return
      }
      gl.deleteSync(gate)
      gate = null
    }
    if (travel) {
      const t = motion.matches ? 1 : (now - travel.time) / travel.duration
      view = approach(travel.from, target, t)
      if (t >= 1) travel = null
    }
    const size = Math.max(
      1,
      Math.min(1920, Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2.4))),
    )
    const height = Math.round(size * 0.742)
    if (canvas.width !== size || canvas.height !== height) {
      canvas.width = size
      canvas.height = height
    }
    try {
      const moving = !!travel || !!pointer
      renderer.draw(view, moving)
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) {
        failed()
        return
      }
      gate = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      canvas.setAttribute('aria-valuenow', String(degrees(view.yaw)))
      paint(view)
    } catch {
      failed()
      return
    }
    if (travel) dirty()
  }
  function animate(goal: View, duration: number) {
    target = goal
    if (motion.matches || !duration) {
      travel = null
      view = target
    } else travel = { time: performance.now(), from: view, duration }
    dirty()
  }
  function select(next: Choice) {
    const same = choice.place === next.place
    if (same && choice.evening === next.evening) return
    pointer = null
    choice = next
    const goal = frame(choice)
    animate(same ? { ...target, light: goal.light } : goal, same ? 700 : 995)
  }
  function reset() {
    animate(frame(choice), 566)
  }
  function turn(dx: number, dy: number) {
    // A drag that starts mid-flight first arrives at the chosen room.
    if (travel) {
      if (view.focus.some((v, i) => Math.abs(v - target.focus[i]) > 0.001)) view = target
      else view = { ...view, light: target.light }
    }
    travel = null
    target = view = orbit(view, dx, dy, choice.place === 'plan')
    dirty()
  }
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const step = e.shiftKey ? 0.377 : 0.119
    if (e.key === 'Home') reset()
    else if (e.key === 'End') turn(2, 0)
    else if (e.key === 'ArrowRight') turn(step, 0)
    else if (e.key === 'ArrowLeft') turn(-step, 0)
    else if (e.key === 'ArrowUp') turn(0, step)
    else if (e.key === 'ArrowDown') turn(0, -step)
    else return
    e.preventDefault()
  }
  function down(e: PointerEvent) {
    if (pointer || e.button !== 0 || !e.isPrimary) return
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY }
    canvas.setPointerCapture(e.pointerId)
  }
  function drag(e: PointerEvent) {
    if (pointer?.id !== e.pointerId) return
    const scale = 1.98 / Math.max(260, canvas.clientWidth)
    const dx = (pointer.x - e.clientX) * scale
    const dy = (e.clientY - pointer.y) * scale
    pointer.x = e.clientX
    pointer.y = e.clientY
    if (dx || dy) turn(dx, dy)
  }
  function release(e: PointerEvent) {
    if (pointer?.id === e.pointerId) {
      pointer = null
      dirty()
    }
  }
  const resize = new ResizeObserver(dirty)
  resize.observe(canvas)
  const intersection =
    'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => {
          visible = entries.some((e) => e.isIntersecting)
          if (visible) dirty()
        })
      : null
  intersection?.observe(canvas)
  const controller = new AbortController()
  const options = { signal: controller.signal }
  canvas.addEventListener('keydown', key, options)
  canvas.addEventListener('pointerdown', down, options)
  canvas.addEventListener('pointermove', drag, options)
  canvas.addEventListener('pointerup', release, options)
  canvas.addEventListener('pointercancel', release, options)
  canvas.addEventListener('lostpointercapture', release, options)
  canvas.addEventListener('dblclick', reset, options)
  document.addEventListener('visibilitychange', dirty, options)
  dirty()
  return {
    select,
    reset,
    dispose() {
      if (finished) return
      finished = true
      controller.abort()
      cancelAnimationFrame(next)
      resize.disconnect()
      intersection?.disconnect()
      if (gate) gl.deleteSync(gate)
      renderer.dispose()
    },
  }
}

export function start(
  canvas: HTMLCanvasElement,
  initial: Choice,
  show: (phase: Phase) => void,
  paint: (view: View) => void,
): Controller {
  let current = initial,
    loop: Controller | undefined,
    loader: Worker | undefined
  let stopped = false,
    live = false
  const timer = window.setTimeout(fallback, 16000)
  function dispose() {
    if (stopped) return
    stopped = true
    clearTimeout(timer)
    loader?.terminate()
    loop?.dispose()
    canvas.removeEventListener('webglcontextlost', fallback)
  }
  function fallback() {
    if (stopped) return
    dispose()
    show('still')
  }
  canvas.addEventListener('webglcontextlost', fallback)
  try {
    if (
      !canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: 'low-power',
      })
    )
      throw Error()
    loader = new Worker(new URL('./loader.worker.ts', import.meta.url), { type: 'module' })
    loader.onerror = fallback
    loader.onmessage = (event: MessageEvent<PavilionMesh | null>) => {
      if (stopped) return
      loader?.terminate()
      loader = undefined
      if (!event.data) {
        fallback()
        return
      }
      try {
        loop = operate(
          canvas,
          event.data,
          current,
          (view) => {
            if (!live) {
              live = true
              clearTimeout(timer)
              show('live')
            }
            paint(view)
          },
          fallback,
        )
      } catch {
        fallback()
      }
    }
  } catch {
    fallback()
  }
  return {
    select(choice) {
      current = choice
      loop?.select(choice)
    },
    reset() {
      loop?.reset()
    },
    dispose,
  }
}
