import { OrthographicCamera, Scene, Group, Mesh, Matrix4, Vector3, type Object3D } from 'three'
import { assembly } from '../attaches/assembly'
import { initialStyle } from '../attaches/palette'
import { gallery } from '../attaches/polish'
import { illustration } from '../model/arcade'
import { makeTray } from '../model/tray'
import { createArch, disposeAll } from '../odontogram/materials'
import { azur } from './azur'
import { constellation } from './stars'
import type { Kind } from './collection'

export type Angles = { yaw: number; pitch: number; t: number; state: number; px: number }
export type Subject = {
  scene: Scene
  camera: OrthographicCamera
  orient: (pose: Angles) => void
  dispose: () => void
}
export function stage(children: Object3D[]) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 480)
  const scene = new Scene()
  scene.add(...children)
  const layers: Mesh[] = []
  scene.traverse((m) => {
    if (m instanceof Mesh) layers.push(m)
  })
  const transform = new Matrix4()
  const p = new Vector3()
  const samples = new Float32Array(
    layers.reduce(
      (total, m) => total + Math.ceil(m.geometry.getAttribute('position').count / 13) * 2,
      0,
    ),
  )
  function frame(yaw: number, pitch: number, roll = 0) {
    const ca = Math.cos(pitch)
    camera.position.set(ca * Math.sin(yaw), Math.sin(pitch), ca * Math.cos(yaw)).multiplyScalar(180)
    camera.lookAt(0, 0, 0)
    camera.rotateZ(roll)
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    // Centre an articulated subject in a circular field of view, including
    // the tips of the opened arches and the offset elastics.
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity,
      k = 0
    for (const m of layers) {
      const attr = m.geometry.getAttribute('position')
      transform.multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld)
      for (let j = 0; j < attr.count; j += 13) {
        p.fromBufferAttribute(attr, j).applyMatrix4(transform)
        samples[k++] = p.x
        samples[k++] = p.y
        x0 = Math.min(x0, p.x)
        x1 = Math.max(x1, p.x)
        y0 = Math.min(y0, p.y)
        y1 = Math.max(y1, p.y)
      }
    }
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2
    let extent = 1
    for (let i = 0; i < k; i += 2)
      extent = Math.max(extent, (samples[i] - cx) ** 2 + (samples[i + 1] - cy) ** 2)
    const radius = Math.sqrt(extent) * 1.13
    camera.left = cx - radius
    camera.right = cx + radius
    camera.bottom = cy - radius
    camera.top = cy + radius
    camera.updateProjectionMatrix()
  }
  return { scene, camera, frame }
}
function attachments(): Subject {
  const cast = assembly()
  const finish = gallery(cast.root)
  cast.paint(initialStyle())
  finish.sync()
  const { scene, camera, frame } = stage([cast.root])
  return {
    scene,
    camera,
    orient({ state, yaw, pitch }) {
      cast.separate(state)
      frame(-0.55 + yaw * 0.83, -0.355 - 0.35 * state + pitch * 0.64, -0.182 + 0.113 * state)
    },
    dispose() {
      finish.dispose()
      cast.dispose()
    },
  }
}
async function shell(): Promise<Subject> {
  const tray = await makeTray()
  const model = illustration()
  model.scale.y = -1
  tray.object.scale.copy(model.scale)
  // Reuse the studio light fields while leaving the tray shader untouched.
  for (const tooth of model.children)
    if ('material' in tooth) {
      const material = tooth.material as { name: string; color: { set: (colour: string) => void } }
      material.name = tooth.userData.tooth ? 'enamel' : 'base'
      if (!tooth.userData.tooth) material.color.set('#efa3be')
    }
  const finish = gallery(model)
  finish.sync()
  const { scene, camera, frame } = stage([model, tray.object])
  return {
    scene,
    camera,
    orient({ state, yaw, pitch }) {
      model.position.y = 12 * (1 - state)
      tray.object.position.y = -model.position.y
      tray.change(state)
      frame(0.28 + yaw * 0.82, -0.317 + pitch * 0.73 - 0.21 * state, 0.088)
    },
    dispose() {
      tray.dispose()
      finish.dispose()
      disposeAll(model)
    },
  }
}
function arches(): Subject {
  const model = new Group()
  const top = createArch(true, false),
    bottom = createArch(false, false)
  model.add(top.pivot, bottom.pivot)
  top.update(
    new Map([
      [12, 'bracket'],
      [11, 'bracket'],
      [21, 'bracket'],
      [22, 'bracket'],
      [23, 'ring'],
    ]),
    new Set(),
    null,
  )
  bottom.update(
    new Map([
      [46, 'watch'],
      [33, 'note'],
      [43, 'attachment'],
    ]),
    new Set(),
    null,
  )
  const { scene, camera, frame } = stage([model])
  return {
    scene,
    camera,
    orient({ state, yaw, pitch }) {
      const angle = 0.066 + 0.652 * state
      top.open(angle)
      bottom.open(angle)
      frame(0.6 + yaw * 0.9 - 0.32 * state, 0.053 + pitch * 0.48, -0.044)
    },
    dispose() {
      disposeAll(model)
    },
  }
}
export async function build(kind: Kind, signal: AbortSignal): Promise<Subject> {
  switch (kind) {
    case 'cabinet':
      return azur(signal)
    case 'couleurs':
      return attachments()
    case 'aligneur':
      return shell()
    case 'schema':
      return arches()
    case 'particules':
      return constellation(signal)
  }
}
