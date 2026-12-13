import { compile } from './program'
import type { Pose } from './draw'

// Keep the default fragment program small. Compiling a volume integration
// loop into it hurts simpler materials even when the branch never executes.
export function material(
  gl: WebGL2RenderingContext,
  vertex: string,
  pixel: string,
  size: number[],
  spacing?: number,
) {
  function prepare(source: string, nebula = false) {
    const program = compile(gl, vertex, source)
    gl.useProgram(program)
    const key = (name: string) => gl.getUniformLocation(program, name)
    gl.uniform1i(key('room'), 1)
    gl.uniform1i(key('volume'), 0)
    gl.uniform3fv(key('extent'), size)
    if (nebula) gl.uniform1i(key('spaceCloud'), 2)
    if (spacing) gl.uniform1f(key('stepSize'), spacing)
    return {
      program,
      turn: key('turn'),
      light: key('light'),
      zoom: key('zoom'),
      finish: key('finish'),
      clock: key('clock'),
      previous: key('previous'),
      reveal: key('reveal'),
      economy: key('economy'),
      frames: key('frames[0]'),
      gaps: key('gaps[0]'),
    }
  }
  const ordinary = prepare(pixel)
  let galaxy: typeof ordinary | undefined
  return {
    bind(
      pose: Pose,
      lightweight: boolean,
      matrix: number[] | { zoom: number; frames: Float32Array; gaps: Float32Array },
      sky?: string,
    ) {
      const m = sky ? (galaxy ??= prepare(pixel.replace('// #include cosmos', sky), true)) : ordinary
      gl.useProgram(m.program)
      if (Array.isArray(matrix)) {
        gl.uniformMatrix3fv(m.turn, false, matrix)
        gl.uniform1f(m.zoom, pose.zoom)
      } else {
        gl.uniformMatrix4fv(m.frames, false, matrix.frames)
        gl.uniform1fv(m.gaps, matrix.gaps)
        gl.uniform1f(m.zoom, matrix.zoom)
      }
      gl.uniform3f(m.light, pose.lightX, pose.lightY, 0)
      gl.uniform1i(m.finish, pose.finish)
      gl.uniform1i(m.economy, lightweight ? 1 : 0)
      gl.uniform1f(m.clock, pose.clock)
      gl.uniform1i(m.previous, pose.previous)
      gl.uniform1f(m.reveal, pose.reveal)
    },
    dispose() {
      gl.deleteProgram(ordinary.program)
      if (galaxy) gl.deleteProgram(galaxy.program)
    },
  }
}
