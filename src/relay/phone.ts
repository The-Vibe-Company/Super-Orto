import type { silver } from './silver'

const perspective = 1380
const rest = -18
const reverse = -196
const behind = (yaw: number) => Math.cos((yaw * Math.PI) / 180) < 0
const nearest = (yaw: number, angle: number) => angle + 360 * Math.round((yaw - angle) / 360)
type Grip = { id: number; x: number; yaw: number; dx: number }

export function phone(stage: HTMLDivElement, face: (back: boolean) => void) {
  const rotator = stage.querySelector<HTMLDivElement>('.hand-model')!
  const canvas = stage.querySelector('canvas')!
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const data =
    matchMedia('(prefers-reduced-data: reduce)').matches ||
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  let casing: ReturnType<typeof silver> | undefined
  let yaw = rest,
    target = rest,
    start = rest,
    since = 0,
    duration = 0
  let frame = 0,
    visible = false,
    disposed = false,
    greeted = false,
    flipped = false
  let grip: Grip | undefined
  let inviting = false
  let scale = 1

  function resize() {
    scale = Math.min(1.13, (stage.clientWidth - 4) / 342, (stage.clientHeight - 8) / 604)
    rotator.style.setProperty('--phone-scale', String(Math.max(0.68, scale)))
  }
  function draw() {
    const back = behind(yaw)
    if (back !== flipped) {
      flipped = back
      if (stage.querySelector('.hand-side:focus-within'))
        stage.querySelector<HTMLButtonElement>('.hand-turn')?.focus({ preventScroll: true })
      face(back)
    }
    const level = Math.min(1, 36 * (1 + Math.cos((yaw * Math.PI) / 180)))
    const roll = (6.8 + 4 * Math.sin(((yaw - rest) * Math.PI) / 180)) * level
    const rotation = new DOMMatrix()
      .rotate(0, 0, roll)
      .rotate(6 * level, 0, 0)
      .rotate(0, yaw, 0)
    rotator.style.setProperty(
      '--phone-rotation',
      'perspective(' + perspective + 'px) ' + rotation.toString(),
    )
    rotator.style.setProperty('--glint', (51 + Math.sin((yaw * Math.PI) / 180) * 121).toFixed(1) + '%')
    casing?.render(rotation)
  }
  function animate(now: number) {
    frame = 0
    const t = Math.max(0, Math.min(1, (now - since) / duration))
    yaw = start + (target - start) * (1 - (1 - t) ** 3 * (1 + 1.6 * t))
    draw()
    if (t < 1 && visible) frame = requestAnimationFrame(animate)
  }
  function setYaw(end: number, ms = 670) {
    cancelAnimationFrame(frame)
    frame = 0
    target = end
    if (!visible || reduce.matches || data || ms === 0 || Math.abs(target - yaw) < 0.01) {
      yaw = end
      draw()
      return
    }
    duration = ms
    start = yaw
    since = performance.now()
    frame = requestAnimationFrame(animate)
  }
  function enter() {
    if (!visible || greeted || !casing) return
    greeted = true
    if (!reduce.matches && !data) {
      yaw = -70
      draw()
      setYaw(rest, 910)
    }
  }
  function flip(front = false) {
    if (inviting) return
    greeted = true
    setYaw(nearest(yaw, front || behind(target) ? rest : reverse))
  }
  function grab(event: PointerEvent) {
    if (inviting) return
    greeted = true
    if (!event.isPrimary || event.button !== 0 || grip || (event.target as Element).closest('button,a'))
      return
    cancelAnimationFrame(frame)
    frame = 0
    stage.setPointerCapture(event.pointerId)
    grip = { id: event.pointerId, x: event.clientX, yaw, dx: 0 }
    stage.dataset.grip = 'true'
  }
  function drag(event: PointerEvent) {
    if (grip?.id !== event.pointerId) return
    grip.dx = (event.clientX - grip.x) / scale
    yaw = grip.yaw + grip.dx * 1.04
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      draw()
    })
  }
  function drop(event: PointerEvent) {
    if (grip?.id !== event.pointerId) return
    const distance = Math.abs(grip.dx)
    const turns =
      event.type === 'pointerup' && distance > 48 ? Math.max(1, Math.round((distance * 1.04) / 180)) : 0
    const back = behind(grip.yaw) !== (turns % 2 === 1)
    grip = undefined
    delete stage.dataset.grip
    if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId)
    setYaw(nearest(yaw, back ? reverse : rest), 440)
  }
  function visibility(on: boolean) {
    visible = on && !document.hidden
    if (!visible && frame && !grip) setYaw(target, 0)
    enter()
  }
  const measure = new ResizeObserver(resize)
  measure.observe(stage)
  resize()
  draw()
  const io =
    'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => visibility(entry.isIntersecting), { threshold: 0.18 })
      : null
  if (io) io.observe(stage)
  else visibility(true)
  const controller = new AbortController()
  const { signal } = controller
  stage.addEventListener('pointerdown', grab, { signal })
  stage.addEventListener('pointermove', drag, { signal })
  stage.addEventListener('pointerup', drop, { signal })
  stage.addEventListener('lostpointercapture', drop, { signal })
  stage.addEventListener('pointercancel', drop, { signal })
  document.addEventListener(
    'visibilitychange',
    () => {
      const rect = stage.getBoundingClientRect()
      visibility(rect.bottom > 0 && rect.top < innerHeight)
    },
    { signal },
  )
  reduce.addEventListener(
    'change',
    () => {
      if (reduce.matches) setYaw(target, 0)
    },
    { signal },
  )
  function fallback() {
    if (disposed) return
    casing?.stop()
    casing = undefined
    stage.dataset.shell = 'plain'
    setYaw(target, 0)
  }
  canvas.addEventListener('webglcontextlost', fallback, { signal })
  if (data || !window.WebGL2RenderingContext) fallback()
  else
    void import('./silver')
      .then(({ silver }) => {
        if (disposed) return
        casing = silver(canvas, perspective)
        draw()
        stage.dataset.shell = 'silver'
        enter()
      })
      .catch(fallback)
  return {
    flip,
    invite(on: boolean) {
      inviting = on
      greeted = true
      if (grip && stage.hasPointerCapture(grip.id)) stage.releasePointerCapture(grip.id)
      grip = undefined
      delete stage.dataset.grip
      setYaw(nearest(yaw, on ? -180 : rest))
    },
    stop() {
      disposed = true
      cancelAnimationFrame(frame)
      controller.abort()
      measure.disconnect()
      io?.disconnect()
      casing?.stop()
    },
  }
}
