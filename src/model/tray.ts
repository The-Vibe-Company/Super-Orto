import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three'
import { decorativeRelief } from './arcade'
import type { trayMesh } from './trayMesh'
import vertexShader from './tray.vert?raw'
import fragmentShader from './tray.frag?raw'

type Surface = ReturnType<typeof trayMesh>
let template: Promise<Surface> | undefined
// Cache only the fixed artwork. No document can be passed to the worker.
function load() {
  if (!template) {
    template = new Promise<Surface>((resolve, reject) => {
      const job = new Worker(new URL('./tray.worker.ts', import.meta.url), { type: 'module' })
      const stop = () => {
        clearTimeout(timer)
        job.terminate()
      }
      const abort = () => {
        stop()
        reject(new Error('Illustration indisponible. Réessayez.'))
      }
      const timer = window.setTimeout(abort, 12000)
      job.onmessage = (event: MessageEvent<Surface>) => {
        stop()
        resolve(event.data)
      }
      job.onerror = abort
      job.onmessageerror = abort
      const pattern = decorativeRelief()
      job.postMessage(pattern, [
        pattern.indices.buffer,
        ...pattern.shells.map((shell) => shell.points.buffer),
      ])
    }).catch((error) => {
      template = undefined
      throw error
    })
  }
  return template
}
export async function makeTray() {
  const { positions, normals, faces, edge } = await load()
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(positions, 3))
  geo.setAttribute('normal', new BufferAttribute(normals, 3))
  geo.setAttribute('rim', new BufferAttribute(edge, 1))
  geo.setIndex(new BufferAttribute(faces, 1))
  const glass = new ShaderMaterial({
    uniforms: { proximity: { value: 0 } },
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    transparent: true,
    depthWrite: true,
  })
  const object = new Mesh(geo, glass)
  object.name = 'Illustration · Aligneur'
  return {
    object,
    change: (position: number) => {
      glass.uniforms.proximity.value = position
    },
    dispose: () => {
      geo.dispose()
      glass.dispose()
    },
  }
}
