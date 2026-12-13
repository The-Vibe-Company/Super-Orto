import { initial, prism, rotation } from '../prism/draw'
import { compile } from '../prism/program'
import type { Sculpture } from '../prism/sculpture'
import { profile } from './profile'
import { lens, type Printed } from './press'
import vertex from './plaque.vert?raw'
import pixel from './plaque.frag?raw'
import roomVertex from './water.vert?raw'
import pool from './water.frag?raw'

export type Angles = { x: number; y: number; z: number }
export type Framing = [number, number, number, number]
export function illuminate(canvas: HTMLCanvasElement, model: Sculpture) {
  const edge = canvas.clientWidth < 600 ? 404 : 616
  const crystal = prism(canvas, model, false, edge)
  if (!crystal) throw new Error('WebGL 2')
  const gl = crystal.gl
  const card = compile(gl, vertex, pixel)
  const room = compile(gl, roomVertex, pool)
  const roomKey = (key: string) => gl.getUniformLocation(room, key)
  gl.useProgram(room)
  gl.uniform1i(roomKey('faceInk'), 3)
  gl.uniform1i(roomKey('verso'), 4)
  gl.uniform1i(roomKey('jewel'), 6)
  const clockKey = roomKey('time'),
    roomTint = roomKey('tint'),
    direction = roomKey('turn'),
    lensView = roomKey('view')
  const key = (name: string) => gl.getUniformLocation(card, name)
  gl.useProgram(card)
  const frame = key('view'),
    orientation = key('turn'),
    tint = key('dye'),
    light = key('pearl')
  gl.uniform3f(key('box'), lens.x, lens.y, lens.size)
  const mesh = gl.createVertexArray()
  gl.bindVertexArray(mesh)
  const { vertices, indices } = profile()
  const buffers = [gl.createBuffer(), gl.createBuffer()]
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0])
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1])
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  for (const i of [0, 1, 2]) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12)
  }
  // Texture units 0..2 belong to the crystal and its volume field.
  const layers = ['faceInk', 'verso', 'stamp', 'jewel'].map((name, i) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE3 + i)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i === 3 ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR)
    gl.uniform1i(key(name), 3 + i)
    return t
  })
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, edge, edge)
  const stage = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, stage)
  const depth = gl.createRenderbuffer()
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, edge, edge)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layers[3], 0)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw new Error('Rendu en relief indisponible')
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.activeTexture(gl.TEXTURE0)
  let sheet: Printed | undefined
  let submitted: WebGLSync | null = null
  return {
    async prepare(print: Printed) {
      if (print.info.index === 3) await crystal.cosmos()
    },
    pending: () => submitted !== null && gl.clientWaitSync(submitted, 0, 0) === gl.TIMEOUT_EXPIRED,
    paint(print: Printed, angles: Angles, clock: number, view: Framing) {
      gl.deleteSync(submitted)
      if (sheet !== print) {
        gl.useProgram(card)
        const { paper, index } = print.info
        const colour = Number.parseInt(paper.glow.slice(1), 16)
        gl.uniform3f(tint, (colour >> 16) / 255, ((colour >> 8) & 255) / 255, (colour & 255) / 255)
        gl.uniform1i(light, index === 1 ? 1 : 0)
        const lamp = Number.parseInt(paper.room.slice(1), 16)
        gl.useProgram(room)
        gl.uniform3f(roomTint, (lamp >> 16) / 255, ((lamp >> 8) & 255) / 255, (lamp & 255) / 255)
        for (const [i, source] of [print.front, print.back, print.relief].entries()) {
          gl.activeTexture(gl.TEXTURE3 + i)
          gl.bindTexture(gl.TEXTURE_2D, layers[i])
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
          gl.generateMipmap(gl.TEXTURE_2D)
        }
        gl.activeTexture(gl.TEXTURE0)
        sheet = print
      }
      const turn = rotation(angles)
      if (turn[8] > -0.04) {
        // A real second camera, rendered into a square window on the stock.
        // Its refraction follows the line of sight relative to the card.
        const yaw = Math.sin(angles.y),
          pitch = Math.sin(angles.x)
        gl.bindFramebuffer(gl.FRAMEBUFFER, stage)
        crystal.render(
          {
            ...initial,
            clock,
            angles: {
              x: initial.angles.x + pitch * 0.96,
              y: initial.angles.y + yaw * 1.27,
              z: initial.angles.z,
            },
            lightX: yaw,
            lightY: pitch,
            finish: print.info.index,
            previous: print.info.index,
          },
          true,
        )
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(room)
      gl.uniform1f(clockKey, clock)
      gl.uniform4fv(lensView, view)
      gl.uniformMatrix3fv(direction, false, turn)
      gl.bindVertexArray(null)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.enable(gl.DEPTH_TEST)
      gl.useProgram(card)
      gl.uniform4fv(frame, view)
      gl.uniformMatrix3fv(orientation, false, turn)
      gl.bindVertexArray(mesh)
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0)
      submitted = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    },
    dispose() {
      crystal.dispose()
      gl.deleteSync(submitted)
      gl.bindVertexArray(null)
      gl.deleteVertexArray(mesh)
      gl.deleteProgram(card)
      gl.deleteProgram(room)
      gl.deleteRenderbuffer(depth)
      gl.deleteFramebuffer(stage)
      for (const item of buffers) gl.deleteBuffer(item)
      for (const t of layers) gl.deleteTexture(t)
      sheet = undefined
    },
  }
}
