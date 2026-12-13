import { compile } from '../../src/prism/program.ts'
import shader from './iris.frag?raw'

// Sample the two moving scenes at the same instant, on separate focal planes.
// The transparent rim catches the studio lights as it travels past the lens.
export function iris({ c, film, W, H }) {
  const scene = document.createElement('canvas')
  scene.width = film.width
  scene.height = film.height
  const gl = scene.getContext('webgl2', { alpha: false, antialias: false, depth: false })
  if (!gl) throw Error('WebGL 2 requis')
  const program = compile(
    gl,
    `#version 300 es
 out vec2 uv;
 void main() {
   uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
   gl_Position=vec4(uv*2.-1.,0.,1.);
 }`,
    shader,
  )
  gl.useProgram(program)
  const uniform = (name) => gl.getUniformLocation(program, name)
  const phase = uniform('phase'),
    cut = uniform('cut')
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.uniform2f(uniform('frame'), film.width, film.height)
  gl.viewport(0, 0, scene.width, scene.height)
  const slides = [0, 1].map((i) => {
    const tex = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE)
    gl.uniform1i(uniform(i ? 'nextShot' : 'previousShot'), i)
    return () => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, film)
    }
  })
  return {
    negative: slides[0],
    print(n, t) {
      slides[1]()
      gl.uniform1i(cut, n)
      gl.uniform1f(phase, t)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const error = gl.getError()
      if (error) throw Error('Lentille · ' + error)
      c.drawImage(scene, 0, 0, W, H)
    },
  }
}
