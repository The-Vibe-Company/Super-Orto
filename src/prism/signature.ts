import { initial, prism } from './draw'
import { signaturePose } from './smile'
import { compile } from './program'
import type { Sculpture } from './sculpture'
import vertex from './signature.vert?raw'
import pixel from './signature.frag?raw'

// Match the fallback framing while leaving some transparent space around
// the mark for the path of the light at its outermost point.
const margin = 1.32
const clamp = (x: number) => Math.max(-1, Math.min(1, x))
const duration = 2660
function illumination(gl: WebGL2RenderingContext) {
  const program = compile(gl, vertex, pixel)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const matrix = uniform('turn'),
    diameter = uniform('edge'),
    at = uniform('phase'),
    magnification = uniform('zoom'),
    kind = uniform('layer')
  return {
    paint(turn: number[], zoom: number, progress: number) {
      gl.useProgram(program)
      gl.uniformMatrix3fv(matrix, false, turn)
      gl.uniform1f(diameter, gl.drawingBufferWidth)
      gl.uniform1f(at, progress)
      gl.uniform1f(magnification, zoom)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.depthMask(false)
      gl.disable(gl.CULL_FACE)
      gl.uniform1i(kind, 0)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 386, 10)
      gl.uniform1i(kind, 1)
      gl.drawArraysInstanced(gl.POINTS, 0, 3100, 2)
      gl.disable(gl.DEPTH_TEST)
      gl.uniform1i(kind, 2)
      gl.drawArraysInstanced(gl.POINTS, 0, 1, 4)
      gl.enable(gl.DEPTH_TEST)
      gl.depthMask(true)
      gl.enable(gl.CULL_FACE)
      gl.disable(gl.BLEND)
    },
    dispose() {
      gl.deleteProgram(program)
    },
  }
}

export function signature(canvas: HTMLCanvasElement, pad: HTMLButtonElement, finish: number) {
  const worker = new Worker(new URL('./emblem.worker.ts', import.meta.url), { type: 'module' })
  let model: ReturnType<typeof prism> = null
  let trace: ReturnType<typeof illumination> | undefined
  let stopped = false,
    visible = false,
    ran = false
  let frame = 0,
    last = 0,
    elapsed = 0
  let mx = 0,
    my = 0,
    angleX = 0,
    angleY = 0
  let budget = 0,
    observations = 0,
    quality = 0
  const pose = { ...initial, angles: { ...signaturePose.angles }, finish, previous: finish }
  function wake() {
    if (stopped || !model || !visible || frame || document.hidden) return
    frame = requestAnimationFrame(draw)
  }
  function replay() {
    if (!model || stopped || !visible) return
    elapsed = 0
    last = 0
    ran = true
    wake()
  }
  function pointer(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !visible) return
    const box = pad.getBoundingClientRect()
    mx = clamp((2 * (event.clientX - box.left)) / box.width - 1)
    my = clamp((2 * (event.clientY - box.top)) / box.height - 1)
    wake()
  }
  function leave() {
    mx = my = 0
    wake()
  }
  function suspend() {
    last = 0
    if (document.hidden) {
      cancelAnimationFrame(frame)
      frame = 0
    } else wake()
  }
  function draw(now: number) {
    frame = 0
    if (stopped || !visible || !model || document.hidden) return
    if (model.pending() || (last && now - last < 15)) {
      wake()
      return
    }
    const dt = last ? Math.min(95, now - last) : 16
    if (last && elapsed < duration) {
      observations++
      budget += dt
      if (observations >= 6) {
        if (budget / observations > 42 && quality < 2) quality++
        if (budget / observations > 84 && quality === 2) elapsed = duration
        budget = observations = 0
      }
    }
    last = now
    if (ran) elapsed = Math.min(duration, elapsed + dt)
    const phase = ran ? elapsed / duration : 1
    const amount = 1 - Math.exp(-dt / 106)
    angleX += (mx - angleX) * amount
    angleY += (my - angleY) * amount
    const inMotion = phase < 1 || Math.abs(mx - angleX) + Math.abs(my - angleY) > 0.002
    const turn = Math.sin(phase * Math.PI)
    const spin = turn * Math.sin(phase * 5.61)
    const base = signaturePose.angles
    pose.angles.x = base.x - 0.23 * spin + 0.18 * angleY
    pose.angles.y = base.y + 0.63 * turn + 0.37 * spin + 0.39 * angleX
    pose.angles.z = base.z + 0.22 * turn - 0.05 * angleX
    pose.lightX = -0.15 * angleX + 0.091 * spin
    pose.lightY = 0.097 * angleY + 0.033 * turn
    pose.zoom = (signaturePose.zoom - 0.08 * turn) / margin
    pose.clock = turn * 1.17
    const cap = inMotion ? [1000, 730, 512][quality] : 1420
    const px = Math.min(
      cap,
      Math.max(300, Math.round(width * Math.min(2, Math.max(1.7, devicePixelRatio)))),
    )
    if (canvas.width !== px || canvas.height !== px) canvas.width = canvas.height = px
    try {
      model.render(
        pose,
        inMotion && quality >= 2,
        phase === 1 ? undefined : (matrix) => trace?.paint(matrix, pose.zoom, phase),
      )
    } catch {
      return stop()
    }
    const state = inMotion ? 'playing' : 'still'
    if (canvas.dataset.state !== state) canvas.dataset.state = state
    if (pad.hidden) pad.hidden = false
    if (inMotion) wake()
    else last = 0
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting
      if (!visible) {
        cancelAnimationFrame(frame)
        frame = last = 0
        mx = my = angleX = angleY = 0
        if (ran) elapsed = duration
        if (canvas.width > 1) canvas.width = canvas.height = 1
        delete canvas.dataset.state
        return
      }
      if (!ran && (entry.intersectionRatio > 0.31 || entry.intersectionRect.height > innerHeight * 0.47))
        ran = true
      wake()
    },
    { threshold: [0, 0.16, 0.32, 0.5] },
  )
  let width = canvas.clientWidth
  const resize = new ResizeObserver(() => {
    width = canvas.clientWidth
    wake()
  })
  function stop() {
    if (stopped) return
    stopped = true
    worker.terminate()
    cancelAnimationFrame(frame)
    resize.disconnect()
    observer.disconnect()
    pad.removeEventListener('click', replay)
    pad.removeEventListener('pointermove', pointer)
    pad.removeEventListener('pointerleave', leave)
    pad.removeEventListener('blur', leave)
    document.removeEventListener('visibilitychange', suspend)
    canvas.removeEventListener('webglcontextlost', stop)
    trace?.dispose()
    model?.dispose()
    model = null
    trace = undefined
    pad.hidden = true
    delete canvas.dataset.state
    canvas.width = canvas.height = 1
  }
  worker.onerror = stop
  worker.onmessage = async (event: MessageEvent<Sculpture>) => {
    worker.terminate()
    if (stopped) return
    try {
      model = prism(canvas, event.data, false)
      const gl = canvas.getContext('webgl2')
      if (!model || !gl) return stop()
      if (finish === 3) {
        await model.cosmos()
        if (stopped) return
      }
      trace = illumination(gl)
      observer.observe(pad.parentElement!)
      resize.observe(canvas)
      pad.addEventListener('click', replay)
      pad.addEventListener('pointermove', pointer, { passive: true })
      pad.addEventListener('pointerleave', leave)
      pad.addEventListener('blur', leave)
      document.addEventListener('visibilitychange', suspend)
      canvas.addEventListener('webglcontextlost', stop)
      wake()
    } catch {
      stop()
    }
  }
  return stop
}
