import { compile } from '../prism/program'
import { camera, type View } from './camera'
import type { PavilionMesh } from './unpack'
import vertex from './pavilion.vert?raw'
import pixel from './pavilion.frag?raw'

import turnPixel from './turning.frag?raw'
import haloVertex from './halo.vert?raw'
import haloPixel from './halo.frag?raw'

export function pavilion(canvas: HTMLCanvasElement, mesh: PavilionMesh) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: 'low-power',
  })
  if (!gl) throw Error('WebGL 2 indisponible.')
  const program = compile(gl, vertex, pixel)
  const turning = compile(
    gl,
    vertex.replace('#version 300 es', '#version 300 es\n#define TURNING'),
    turnPixel,
  )
  const halo = compile(gl, haloVertex, haloPixel)
  const vertices = gl.createBuffer(),
    indices = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
  gl.bufferData(gl.ARRAY_BUFFER, mesh.attributes, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
  for (const [id, type, offset] of [
    [0, gl.SHORT, 0],
    [1, gl.BYTE, 6],
    [2, gl.UNSIGNED_BYTE, 9],
    [3, gl.UNSIGNED_BYTE, 12],
    [4, gl.UNSIGNED_BYTE, 15],
  ]) {
    gl.enableVertexAttribArray(id)
    gl.vertexAttribPointer(id, 3, type, id === 1, 18, offset)
  }
  function bind(pass: WebGLProgram) {
    const pointer = (name: string) => gl!.getUniformLocation(pass, name)
    const right = pointer('rightAxis'),
      up = pointer('upAxis'),
      look = pointer('look'),
      center = pointer('focus'),
      scale = pointer('scale'),
      light = pointer('timeOfDay'),
      back = pointer('cutaway')
    return (view: View, c: ReturnType<typeof camera>, w: number, h: number) => {
      gl!.useProgram(pass)
      gl!.uniform3fv(right, c.right)
      gl!.uniform3fv(up, c.up)
      gl!.uniform3fv(look, c.look)
      gl!.uniform3fv(center, view.focus)
      gl!.uniform2f(scale, (2 * c.size) / w, (2 * c.size) / h)
      gl!.uniform1f(light, view.light)
      gl!.uniform1f(back, view.back)
    }
  }
  const scene = bind(program),
    fast = bind(turning),
    bloom = bind(halo)
  gl.enable(gl.DEPTH_TEST)
  const transparent = mesh.indices.length - mesh.opaque,
    opaque = mesh.opaque
  function draw(view: View, moving = false) {
    const w = canvas.width,
      h = canvas.height
    const c = camera(view, w, h)
    gl!.viewport(0, 0, w, h)
    gl!.clearColor(0, 0, 0, 0)
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT)
    const body = moving ? fast : scene
    body(view, c, w, h)
    gl!.disable(gl!.BLEND)
    gl!.enable(gl!.CULL_FACE)
    gl!.drawElements(gl!.TRIANGLES, opaque, gl!.UNSIGNED_INT, 0)
    if (moving) scene(view, c, w, h)
    gl!.enable(gl!.BLEND)
    gl!.blendFuncSeparate(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA, gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA)
    gl!.enable(gl!.CULL_FACE)
    gl!.depthMask(false)
    gl!.drawElements(gl!.TRIANGLES, transparent, gl!.UNSIGNED_INT, opaque * 4)
    gl!.disable(gl!.CULL_FACE)
    bloom(view, c, w, h)
    gl!.blendFunc(gl!.ONE, gl!.ONE)
    gl!.drawArraysInstanced(gl!.TRIANGLE_STRIP, 0, 4, 8)
    gl!.depthMask(true)
  }
  return {
    draw,
    dispose() {
      gl.deleteBuffer(indices)
      gl.deleteBuffer(vertices)
      gl.deleteProgram(program)
      gl.deleteProgram(halo)
      gl.deleteProgram(turning)
    },
  }
}
