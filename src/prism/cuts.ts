import { rotation, type Pose } from './draw'
import { compile } from './program'
import { material } from './material'
import { spacing, stride, type Sections } from './sections'
import vertex from './cuts.vert?raw'
import pixel from './surface.frag?raw'
import rims from './rims.glsl?raw'
import edgeVertex from './edges.vert?raw'
import edgePixel from './edges.frag?raw'

const smooth = (t: number) => {
  const n = Math.max(0, Math.min(1, t))
  return n * n * (3 - 2 * n)
}
// Open the ten interfaces in sequence, moving the neighbouring plates along
// their common axis. Summing the gaps first keeps the stack centred and
// ensures that no two faces cross, including during a reversal.
function orient(pose: Pose, fraction: number, gaps: Float32Array, frames: Float32Array) {
  const { angles, clock } = pose
  let height = 0
  for (let j = 1; j <= 10; j++) {
    const k = smooth(fraction * 1.65 - ((10 - j) * 0.65) / 9)
    gaps[j] = k
    height += k
  }
  const amount = height / 10
  let at = -height * 0.5
  const pitch = angles.x - 0.226 * amount
  const roll = angles.z + 0.025 * amount
  const spin = angles.y + 0.183 * amount
  const frame = rotation({ x: pitch, y: spin, z: roll })
  for (let i = 0; i < 11; i++) {
    const depth = i - 5
    const gap = Math.max(gaps[i], gaps[i + 1])
    const tilt = 0.117 * depth + 0.095 * Math.sin(0.82 * clock + 0.77 * depth)
    const m = rotation({ x: pitch, y: spin + gap * tilt, z: roll })
    const dx =
      gap *
      (0.091 * Math.sin(0.86 * depth + 0.71 * clock) +
        0.11 * Math.sin(2.36 * depth) * Math.sin(Math.PI * gap))
    const dy = at * (0.15 + 0.009 * Math.sin(clock))
    const dz = gap * 0.054 * Math.cos(0.41 * clock + depth)
    const offset = i * 16
    for (let j = 0; j < 3; j++) {
      frames[offset + j] = m[j]
      frames[offset + j + 4] = m[j + 3]
      frames[offset + j + 8] = m[j + 6]
      frames[offset + j + 12] = frame[j] * dx + frame[j + 3] * dy + frame[j + 6] * dz
    }
    frames[offset + 15] = 1
    at += gaps[i + 1]
  }
  return pose.zoom / (1 + 0.415 * amount)
}

export function lights(gl: WebGL2RenderingContext, sections: Sections, size: number[]) {
  const glass = material(
    gl,
    vertex,
    pixel
      .replace('#version 300 es', '#version 300 es\n#define LAMELLES')
      .replace('// #include rims', rims),
    size,
    spacing,
  )
  const glints = compile(gl, edgeVertex, edgePixel)
  const gaps = new Float32Array(12),
    frames = new Float32Array(11 * 16)
  const buffers: WebGLBuffer[] = []
  const mesh = gl.createVertexArray()
  gl.bindVertexArray(mesh)
  function buffer(data: Float32Array | Uint32Array, mode: number = gl.ARRAY_BUFFER) {
    const res = gl.createBuffer()!
    buffers.push(res)
    gl.bindBuffer(mode, res)
    gl.bufferData(mode, data, gl.STATIC_DRAW)
  }
  buffer(sections.attributes)
  buffer(sections.indices, gl.ELEMENT_ARRAY_BUFFER)
  for (const loc of [0, 1, 2]) {
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, loc === 2 ? 2 : 3, gl.FLOAT, false, stride * 4, loc * 12)
  }
  const edges = gl.createVertexArray()
  gl.bindVertexArray(edges)
  buffer(sections.profiles)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
  const scale = gl.getUniformLocation(glints, 'size')
  const key = (name: string) => gl.getUniformLocation(glints, name)
  const time = key('clock'),
    view = key('zoom'),
    stack = key('frames[0]'),
    opening = key('gaps[0]')
  const count = sections.indices.length,
    stars = sections.profiles.length / 4
  const sectionsView = { frames, spacing, gaps, zoom: 1 }
  const sheet = {
    amount: 0,
    draw(pose: Pose, lightweight: boolean, shader?: string) {
      const zoom = orient(pose, sheet.amount, gaps, frames)
      sectionsView.zoom = zoom
      pose.sections = sectionsView
      gl.bindVertexArray(mesh)
      glass.bind(pose, lightweight, sectionsView, shader)
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0)
      gl.bindVertexArray(edges)
      gl.useProgram(glints)
      gl.uniform1f(view, zoom)
      gl.uniform1f(time, pose.clock)
      gl.uniformMatrix4fv(stack, false, frames)
      gl.uniform1fv(opening, gaps)
      gl.uniform1f(scale, gl.drawingBufferWidth)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.depthMask(false)
      gl.drawArrays(gl.POINTS, 0, stars)
      gl.depthMask(true)
      gl.disable(gl.BLEND)
    },
    dispose() {
      gl.deleteVertexArray(mesh)
      gl.deleteVertexArray(edges)
      for (const obj of buffers) gl.deleteBuffer(obj)
      glass.dispose()
      gl.deleteProgram(glints)
    },
  }
  return sheet
}
