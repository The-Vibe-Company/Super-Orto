import { rotation, type Pose } from './draw'
import { compile } from './program'
import { launchPoints, rootEnds } from './anchors'
import vertex from './stream.vert?raw'
import pixel from './stream.frag?raw'

// This surface straddles the two sections. All path coordinates refer to the
// join between them, in CSS pixels. No animated element sets the scroll position.
export function makeStream(
  source: HTMLCanvasElement,
  points: Float32Array,
  pose: Pose,
  quality: () => number,
) {
  const scene = source.closest('.landing')
  const canvas = scene?.querySelector<HTMLCanvasElement>('.prism-stream')
  const stage = canvas?.parentElement
  const desk = stage?.querySelector<HTMLElement>('.window-wrap')
  const title = stage?.querySelector<HTMLElement>('.window-title')
  const hero = source.closest<HTMLElement>('.nightfall')
  const controls = hero?.querySelector<HTMLElement>('.prism-tools')
  if (!canvas || !desk || !stage || !title || !hero || !controls) return
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  })
  if (!gl) return
  const program = compile(gl, vertex, pixel)
  const buffer = gl.createBuffer()
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  gl.disable(gl.DEPTH_TEST)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  const param = (name: string) => gl.getUniformLocation(program, name)
  const protectedAreas = [
    { target: hero.querySelector('.prism-hint'), uniform: param('hint'), height: 10 },
    { target: hero.querySelector('.discover'), uniform: param('explore'), height: 19 },
  ]
  const turn = param('turn'),
    pitch = param('pitch'),
    frames = param('frames[0]'),
    roots = param('roots'),
    stride = param('stride'),
    size = param('size'),
    origin = param('origin'),
    screen = param('screen'),
    mask = param('mask'),
    cursor = param('cursor'),
    mode = param('mode')
  const count = points.length / 3
  const ends = rootEnds(points)

  let tick = 0
  let settle = 0
  let crisp = false
  let level = -1
  let enabled = true
  let stopped = false
  let drawn = false
  let attached = false
  let busy: WebGLSync | null = null
  let needLayout = true
  let above = 0,
    width = 0,
    height = 0,
    ratio = 1
  const clear = () => {
    clearTimeout(settle)
    if (!drawn) return
    drawn = false
    canvas.dataset.flow = 'idle'
    // The full-size transparent backing store is only needed near the join.
    canvas.width = canvas.height = 1
    canvas.style.height = canvas.style.top = ''
    needLayout = true
  }
  const draw = () => {
    tick = 0
    if (stopped || !enabled || document.hidden) return
    const seam = stage.getBoundingClientRect()
    const before = Math.min(hero.offsetHeight, innerHeight)
    const panel = desk.getBoundingClientRect()
    const after = panel.top - seam.top
    const progress = 1 - seam.top / (seam.top > 0 ? before : (after + 38) / 0.36)
    attached = progress < 0.78
    if (progress < 0.044 || progress >= 1.36 || before < 1 || seam.width <= 0) {
      clear()
      return
    }
    if (busy && gl.clientWaitSync(busy, 0, 0) === gl.TIMEOUT_EXPIRED) {
      tick = requestAnimationFrame(draw)
      return
    }
    gl.deleteSync(busy)
    busy = null
    const body = source.getBoundingClientRect()
    const tier = crisp ? 0 : quality()
    if (level !== tier) {
      level = tier
      needLayout = true
    }
    const tray = controls.getBoundingClientRect()
    for (const { target, uniform, height } of protectedAreas) {
      const box = target?.getBoundingClientRect()
      if (box?.width)
        gl.uniform4f(
          uniform,
          box.left + box.width * 0.5 - seam.left,
          box.top + box.height * 0.5 - seam.top,
          box.width * 0.5,
          height,
        )
      else gl.uniform4f(uniform, -100, -100, 0, 0)
    }
    if (needLayout) {
      needLayout = false
      width = seam.width
      above = Math.ceil(Math.min(seam.top - body.top - body.width * 0.28, Math.max(1, before)) + 6)
      height = Math.max(1, Math.ceil(above + desk.offsetTop + Math.min(width * 0.17, 143)))
      const pixels = [2100000, 1220000, 765000, 505000][tier]
      ratio = Math.min(
        2,
        Math.max(tier > 1 ? 1 : 1.15, devicePixelRatio),
        1840 / width,
        Math.sqrt(pixels / (width * height)),
      )
      canvas.style.height = height + 'px'
      canvas.style.top = -above + 'px'
      canvas.width = Math.max(1, Math.round(width * ratio))
      canvas.height = Math.max(1, Math.round(height * ratio))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform4f(size, width, height, above, ratio)
      gl.uniform1i(stride, tier + 1)
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12 * (tier + 1), 0)
    }
    gl.clear(gl.COLOR_BUFFER_BIT)
    const zoom = pose.sections?.zoom ?? pose.zoom
    gl.uniform4f(
      origin,
      body.left + body.width / 2 - seam.left,
      body.top + body.height / 2 - seam.top,
      body.width,
      zoom,
    )
    gl.uniform3f(screen, Math.max(9, panel.left - seam.left), after, panel.width)
    gl.uniform4f(
      mask,
      tray.left - seam.left,
      tray.right - seam.left,
      tray.top + tray.height / 2 - seam.top,
      tray.height,
    )
    const matrix = rotation(pose.angles)
    const [left, right] = launchPoints(ends, matrix, body.width, zoom, pose.sections)
    gl.uniform1f(pitch, pose.sections?.spacing ?? 0)
    if (pose.sections) gl.uniformMatrix4fv(frames, false, pose.sections.frames)
    gl.uniform4f(roots, left[0], left[1], right[0], right[1])
    gl.uniformMatrix3fv(turn, false, matrix)
    gl.uniform1f(cursor, progress)
    gl.uniform1i(mode, 0)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 386, 16)
    gl.uniform1i(mode, 1)
    gl.drawArrays(gl.POINTS, 0, Math.floor(count / (tier + 1)))
    gl.uniform1i(mode, 2)
    gl.drawArrays(gl.POINTS, 0, 2)
    busy = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!drawn) {
      canvas.dataset.flow = 'active'
      drawn = true
    }
    if (level && !crisp) {
      clearTimeout(settle)
      settle = window.setTimeout(() => {
        if (!enabled || stopped || !drawn || document.hidden || tick) return
        crisp = true
        tick = requestAnimationFrame(draw)
      }, 165)
    }
  }
  const update = (active: boolean) => {
    if (stopped) return
    enabled = active
    crisp = false
    clearTimeout(settle)
    if (!active || document.hidden || window.scrollY > 2100) {
      cancelAnimationFrame(tick)
      tick = 0
      clear()
      return
    }
    if (!tick) tick = requestAnimationFrame(draw)
  }
  const resize = () => {
    needLayout = true
    update(enabled)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(hero)
  observer.observe(title)
  observer.observe(source)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', resize)
  const stop = () => {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(tick)
    observer.disconnect()
    window.removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', resize)
    canvas.removeEventListener('webglcontextlost', stop)
    clear()
    gl.deleteSync(busy)
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
  }
  canvas.addEventListener('webglcontextlost', stop)
  function orient() {
    if (enabled && attached && drawn) update(true)
  }
  return { update, stop, orient }
}
