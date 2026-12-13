import { compile } from '../prism/program'
import cloudVertex from './grains.vert?raw'
import cloudFragment from './grains.frag?raw'
import dustVertex from './orbit.vert?raw'
import skyVertex from './sky.vert?raw'
import skyFragment from './sky.frag?raw'
export type Orbit = {
  yaw: number
  pitch: number
  time: number
  progress: number
  palette: number
  tx: number
  ty: number
  force: number
}
export const still: Orbit = {
  yaw: 0,
  pitch: 0,
  time: 0,
  progress: 0,
  palette: 0,
  tx: 0,
  ty: 0,
  force: 0,
}
const colors = [
  [1, 0, 0, 0, 1, 0, 0, 0, 1],
  [0.14, 0, 0.92, 0, 0.4, 0.63, 0.03, 0.77, 0.13],
  [0, 0.38, 0.53, 0.2, 0.76, 0.14, 0.95, 0.16, 0.12],
]
export type Cluster = ReturnType<typeof sparkles>
export type Frame = { x: number; y: number; scale: number }
export function sparkles(canvas: HTMLCanvasElement, models: Float32Array[]) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
  })
  if (!context) throw new Error('WebGL 2 indisponible')
  const gl = context
  const cloud = compile(gl, cloudVertex, cloudFragment)
  const orbit = compile(gl, dustVertex, cloudFragment)
  const sky = compile(gl, skyVertex, skyFragment)
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  const buffers = models.map((model, i) => {
    const data = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, data)
    gl.bufferData(gl.ARRAY_BUFFER, model, gl.STATIC_DRAW)
    for (let k = 0; k < 2; k++) {
      const index = i * 2 + k
      gl.enableVertexAttribArray(index)
      gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 24, k * 12)
    }
    return data
  })
  gl.bindVertexArray(null)
  const fb = gl.createFramebuffer()
  const map = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, map)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  const locations = (program: WebGLProgram) => ({
    program,
    size: gl.getUniformLocation(program, 'size'),
    focus: gl.getUniformLocation(program, 'focus'),
    clock: gl.getUniformLocation(program, 'clock'),
    angle: gl.getUniformLocation(program, 'angle'),
  })
  const grain = locations(cloud),
    dust = locations(orbit),
    back = locations(sky)
  const cursor = gl.getUniformLocation(cloud, 'cursor'),
    touch = gl.getUniformLocation(cloud, 'touch'),
    density = gl.getUniformLocation(cloud, 'density')
  const tint = gl.getUniformLocation(sky, 'tint')
  gl.useProgram(sky)
  gl.uniform1i(gl.getUniformLocation(sky, 'galaxy'), 0)
  let width = 0,
    height = 0
  let submitted: WebGLSync | null = null
  function resize(w: number, h: number) {
    if (w === width && h === height) return
    width = canvas.width = w
    height = canvas.height = h
    gl.viewport(0, 0, width, height)
    gl.bindTexture(gl.TEXTURE_2D, map)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Rendu incomplet')
  }
  const count = models[0].length / 6
  function draw(view: Orbit, frame: Frame, limit = count) {
    const amount = Math.max(1, Math.min(count, limit))
    gl.deleteSync(submitted)
    function activate(state: typeof grain) {
      gl.useProgram(state.program)
      gl.uniform2f(state.size, width, height)
      gl.uniform3f(state.focus, frame.x, height - frame.y, frame.scale)
      gl.uniform1f(state.clock, view.time)
      gl.uniform2f(state.angle, view.yaw, view.pitch)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.bindVertexArray(vao)
    activate(grain)
    gl.uniform1f(cursor, view.progress >= 3 ? 0 : view.progress)
    gl.uniform1f(density, Math.pow(98304 / amount, 0.79))
    gl.uniform3f(touch, view.tx, view.ty, view.force)
    gl.drawArrays(gl.POINTS, 0, amount)
    gl.bindVertexArray(null)
    activate(dust)
    gl.drawArrays(gl.POINTS, 0, 21200)
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, map)
    gl.generateMipmap(gl.TEXTURE_2D)
    activate(back)
    gl.uniformMatrix3fv(tint, false, colors[view.palette] ?? colors[0])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    submitted = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  }
  function dispose() {
    gl.deleteSync(submitted)
    gl.deleteVertexArray(vao)
    for (const b of buffers) gl.deleteBuffer(b)
    for (const p of [cloud, orbit, sky]) gl.deleteProgram(p)
    gl.deleteTexture(map)
    gl.deleteFramebuffer(fb)
  }
  return {
    resize,
    draw,
    dispose,
    pending: () => submitted !== null && gl.clientWaitSync(submitted, 0, 0) === gl.TIMEOUT_EXPIRED,
  }
}
