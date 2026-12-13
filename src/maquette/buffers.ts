import type { PavilionMesh } from './unpack'

export function bindMesh(gl: WebGL2RenderingContext, mesh: PavilionMesh) {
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
  return () => {
    gl.deleteBuffer(indices)
    gl.deleteBuffer(vertices)
  }
}
