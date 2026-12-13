import { compile } from '../prism/program'
import { phoneMesh } from './casing'
import vertex from './silver.vert?raw'
import finish from './silver.frag?raw'

export function silver(canvas: HTMLCanvasElement, perspective: number) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  })
  if (!gl) throw Error('WebGL 2 indisponible')
  const program = compile(gl, vertex, finish)
  const { points, indices } = phoneMesh()
  const vertices = gl.createBuffer(),
    triangles = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices)
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12)
  }
  gl.useProgram(program)
  const model = gl.getUniformLocation(program, 'model')
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  const ratio = Math.min(2, Math.max(1.45, devicePixelRatio))
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.uniform3f(gl.getUniformLocation(program, 'camera'), width, height, perspective)
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)
  return {
    render(rotation: DOMMatrix) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix4fv(model, false, rotation.toFloat32Array())
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0)
    },
    stop() {
      gl.deleteBuffer(vertices)
      gl.deleteBuffer(triangles)
      gl.deleteProgram(program)
      if (!canvas.isConnected && !gl.isContextLost())
        gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
