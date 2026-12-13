export function compile(gl: WebGL2RenderingContext, vertex: string, pixel: string) {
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
