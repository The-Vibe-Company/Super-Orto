import AtlasWorker from './nebula.worker.ts?worker'
import { compile } from './program'
import type { Pose } from './draw'
import type { universe } from './nebula'
import cloud from './nebula.glsl?raw'
import orbit from './orbit.glsl?raw'
import pixel from './stellar.frag?raw'
import vertex from './stellar.vert?raw'

type Atlas = ReturnType<typeof universe>
let atlas: Promise<Atlas> | undefined

// The sculpture and the signature share the same 3.1 MiB volume. Build it
// off the main thread only on first use, then upload it once per context.
export function prepare() {
  return (atlas ??= new Promise<Atlas>((resolve, reject) => {
    const worker = new AtlasWorker()
    const timer = window.setTimeout(fail, 10000)
    function stop() {
      clearTimeout(timer)
      worker.terminate()
    }
    function fail() {
      stop()
      reject(new Error('Nébuleuse indisponible'))
    }
    worker.onerror = worker.onmessageerror = fail
    worker.onmessage = ({ data }: MessageEvent<Atlas>) => {
      stop()
      resolve(data)
    }
  }).catch((error) => {
    atlas = undefined
    throw error
  }))
}

const include = (source: string) => source.replace('// #include orbit', orbit)
export type Sky = ReturnType<typeof makeSky>
export function makeSky(gl: WebGL2RenderingContext, { gas, res, depth }: Atlas, size: number[]) {
  const dust = compile(gl, include(vertex), pixel)
  const texture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_3D, texture)
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, res, res, depth, 0, gl.RGBA, gl.UNSIGNED_BYTE, gas)
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.activeTexture(gl.TEXTURE0)
  gl.useProgram(dust)
  const uniform = (name: string) => gl.getUniformLocation(dust, name)
  gl.uniform1i(uniform('volume'), 0)
  gl.uniform3fv(uniform('extent'), size)
  const clock = uniform('clock'),
    edge = uniform('edge'),
    zoom = uniform('zoom'),
    spacing = uniform('spacing'),
    frames = uniform('frames[0]'),
    turn = uniform('turn'),
    finish = uniform('finish'),
    previous = uniform('previous'),
    reveal = uniform('reveal')
  return {
    shader: '#define NEBULA\n' + include(cloud),
    stars(pose: Pose, lightweight: boolean, matrix: number[]) {
      gl.useProgram(dust)
      gl.bindVertexArray(null)
      gl.uniform1f(clock, pose.clock)
      gl.uniform1f(edge, gl.drawingBufferWidth)
      gl.uniform1f(zoom, pose.sections?.zoom ?? pose.zoom)
      gl.uniform1f(spacing, pose.sections?.spacing ?? 0)
      if (pose.sections) gl.uniformMatrix4fv(frames, false, pose.sections.frames)
      gl.uniformMatrix3fv(turn, false, matrix)
      gl.uniform1i(finish, pose.finish)
      gl.uniform1i(previous, pose.previous)
      gl.uniform1f(reveal, pose.reveal)
      gl.disable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.drawArrays(gl.POINTS, 0, lightweight ? 10800 : 20480)
      gl.disable(gl.BLEND)
      gl.enable(gl.DEPTH_TEST)
    },
    dispose() {
      gl.deleteTexture(texture)
      gl.deleteProgram(dust)
    },
  }
}
