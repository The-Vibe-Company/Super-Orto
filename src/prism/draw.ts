import envVertex from './studio.vert?raw'
import envPixel from './studio.frag?raw'
import sparkVertex from './sparks.vert?raw'
import sparkPixel from './sparks.frag?raw'
import vertex from './surface.vert?raw'
import pixel from './surface.frag?raw'
import type { Sculpture } from './sculpture'

type Angle = { x: number; y: number; z: number }
export type Pose = {
  angles: Angle
  lightX: number
  lightY: number
  zoom: number
  finish: number
  clock: number
  previous: number
  reveal: number
}
export const initial = {
  angles: { x: 0.324, y: -0.345, z: -0.306 },
  lightX: 0,
  lightY: 0,
  zoom: 1,
  finish: 0,
  clock: 0,
  previous: 0,
  reveal: 1,
}
function rotation({ x, y, z }: Angle) {
  const a = Math.cos(x),
    b = Math.sin(x),
    c = Math.cos(y),
    d = Math.sin(y),
    e = Math.cos(z),
    f = Math.sin(z)
  return [
    c * e - b * d * f,
    c * f + b * d * e,
    -a * d,
    -a * f,
    a * e,
    b,
    d * e + b * c * f,
    d * f - b * c * e,
    a * c,
  ]
}

export function prism(canvas: HTMLCanvasElement, model: Sculpture, sparkle = true) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true,
    powerPreference: 'low-power',
  })
  if (!gl) return null
  const buffers: WebGLBuffer[] = []
  // Keep the mesh bindings out of the default vertex array. The studio
  // pass uses only gl_VertexID, including on the next mount on this canvas.
  const mesh = gl.createVertexArray()
  gl.bindVertexArray(mesh)
  const program = compile(gl, vertex, pixel)
  const lights = compile(gl, sparkVertex, sparkPixel)
  const matLight = gl.getUniformLocation(lights, 'turn'),
    diameter = gl.getUniformLocation(lights, 'edge'),
    time = gl.getUniformLocation(lights, 'clock'),
    magnification = gl.getUniformLocation(lights, 'zoom')
  const room = environment(gl)
  gl.useProgram(program)
  gl.uniform1i(gl.getUniformLocation(program, 'room'), 1)
  for (const [index, data] of [model.positions, model.normals].entries()) {
    const buf = gl.createBuffer()!
    buffers.push(buf)
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index, 3, gl.FLOAT, false, 0, 0)
  }
  const indices = gl.createBuffer()!
  buffers.push(indices)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.faces, gl.STATIC_DRAW)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D, texture)
  const [w, h, d] = model.volume
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, w, h, d, 0, gl.RED, gl.FLOAT, model.field)
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.enable(gl.CULL_FACE)
  gl.enable(gl.DEPTH_TEST)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  gl.uniform3fv(uniform('extent'), model.size)
  gl.uniform1i(uniform('volume'), 0)
  const economy = uniform('economy')
  const turn = uniform('turn'),
    light = uniform('light'),
    zoom = uniform('zoom'),
    finish = uniform('finish'),
    clock = uniform('clock'),
    previous = uniform('previous'),
    reveal = uniform('reveal')
  const count = model.faces.length
  let submitted: WebGLSync | null = null
  return {
    pending() {
      return submitted !== null && gl.clientWaitSync(submitted, 0, 0) === gl.TIMEOUT_EXPIRED
    },
    render(pose: Pose, lightweight = false) {
      gl.deleteSync(submitted)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      const matrix = rotation(pose.angles)
      gl.useProgram(program)
      gl.uniformMatrix3fv(turn, false, matrix)
      gl.uniform3f(light, pose.lightX, pose.lightY, 0)
      gl.uniform1i(finish, pose.finish)
      gl.uniform1i(economy, lightweight ? 1 : 0)
      gl.uniform1f(zoom, pose.zoom)
      gl.uniform1f(clock, pose.clock)
      gl.uniform1i(previous, pose.previous)
      gl.uniform1f(reveal, pose.reveal)
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0)
      if (sparkle && pose.finish !== 2) {
        gl.useProgram(lights)
        gl.uniformMatrix3fv(matLight, false, matrix)
        gl.uniform1f(diameter, canvas.width)
        gl.uniform1f(time, pose.clock)
        gl.uniform1f(magnification, pose.zoom)
        gl.disable(gl.DEPTH_TEST)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE)
        gl.drawArrays(gl.POINTS, 0, 4)
        gl.disable(gl.BLEND)
        gl.enable(gl.DEPTH_TEST)
      }
      submitted = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    },
    dispose() {
      gl.deleteSync(submitted)
      gl.bindVertexArray(null)
      gl.deleteVertexArray(mesh)
      gl.deleteTexture(room)
      gl.deleteTexture(texture)
      for (const buf of buffers) gl.deleteBuffer(buf)
      gl.deleteProgram(program)
      gl.deleteProgram(lights)
    },
  }
}

function compile(gl: WebGL2RenderingContext, vertex: string, pixel: string) {
  const program = gl.createProgram()!
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, pixel],
  ] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl
      .getAttachedShaders(program)
      ?.map((s) => gl.getShaderInfoLog(s))
      .join(' ')
    throw new Error(error || gl.getProgramInfoLog(program) || 'WebGL')
  }
  return program
}

// Bake the studio just once. The glass may sample it many times per ray.
// Square-root encoding preserves the soft, dim gradients and very bright
// highlights in a universally renderable eight-bit texture.
function environment(gl: WebGL2RenderingContext) {
  const size = 384
  const scene = compile(gl, envVertex, envPixel)
  gl.useProgram(scene)
  const face = gl.getUniformLocation(scene, 'face')
  const target = gl.createFramebuffer()
  const room = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, room)
  gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.RGBA8, size, size)
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.viewport(0, 0, size, size)
  for (let i = 0; i < 6; i++) {
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_CUBE_MAP_POSITIVE_X + i,
      room,
      0,
    )
    gl.uniform1i(face, i)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(target)
  gl.deleteProgram(scene)
  gl.activeTexture(gl.TEXTURE0)
  return room
}
