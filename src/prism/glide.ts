import { compile } from './program'
import vertex from './glide.vert?raw'
import pixel from './glide.frag?raw'

// Called inside the crystal render pass. Its VAO and depth buffer are still
// bound, so the crown masks the light when the path moves behind the glass.
export function glide(gl: WebGL2RenderingContext, count: number) {
  const program = compile(gl, vertex, pixel)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const matrix = uniform('turn'),
    diameter = uniform('edge'),
    at = uniform('phase'),
    magnification = uniform('zoom'),
    kind = uniform('layer')
  return {
    paint(turn: number[], zoom: number, progress: number, light = false) {
      gl.useProgram(program)
      gl.uniformMatrix3fv(matrix, false, turn)
      gl.uniform1f(diameter, gl.drawingBufferWidth)
      gl.uniform1f(at, progress)
      gl.uniform1f(magnification, zoom)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.depthMask(false)
      gl.disable(gl.CULL_FACE)
      if (!light) {
        gl.uniform1i(kind, 3)
        gl.drawArrays(gl.POINTS, 0, count)
      }
      gl.uniform1i(kind, 0)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 322, 14)
      gl.uniform1i(kind, 1)
      gl.drawArrays(gl.POINTS, 0, light ? 2150 : 4300)
      gl.uniform1i(kind, 2)
      gl.drawArrays(gl.POINTS, 0, 1)
      gl.depthMask(true)
      gl.enable(gl.CULL_FACE)
      gl.disable(gl.BLEND)
    },
    dispose() {
      gl.deleteProgram(program)
    },
  }
}
