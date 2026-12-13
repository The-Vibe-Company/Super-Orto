import { DataTexture, LinearFilter, Mesh, type MeshStandardMaterial, type Object3D } from 'three'
import { diskSize } from '../model/canvas/lighting'
import type { Surface } from './assembly'
import { lightFields } from './light'
import vertexShader from './gallery.vert?raw'
import fragmentShader from './gallery.frag?raw'

export function gallery(root: Object3D) {
  const materials = new Set<MeshStandardMaterial>()
  root.traverse((o) => {
    if (o instanceof Mesh) materials.add(o.material)
  })
  const maps = new Map<Surface, DataTexture>()
  const fields = lightFields()
  function texture(kind: Surface) {
    let t = maps.get(kind)
    if (t) return t
    t = new DataTexture(
      Uint8Array.from(fields[kind], (value) => Math.min(255, Math.round(value * 127.5))),
      diskSize,
      diskSize,
    )
    t.magFilter = t.minFilter = LinearFilter
    t.needsUpdate = true
    maps.set(kind, t)
    return t
  }
  // The cast and wire never change. Switching metal for ceramic only swaps
  // the small reflection texture and the light field in the CPU renderer.
  const update = [...materials].map((material) => {
    const finish: { value: DataTexture | null } = { value: null }
    material.onBeforeCompile = (program) => {
      program.uniforms.finish = finish
      program.vertexShader = vertexShader
      program.fragmentShader = fragmentShader
    }
    material.customProgramCacheKey = () => 'orto-gallery'
    return () => {
      const surface = material.name as Surface
      finish.value = texture(surface)
      material.userData.lightDisk = fields[surface]
    }
  })
  return {
    sync() {
      for (const set of update) set()
    },
    dispose() {
      for (const t of maps.values()) t.dispose()
    },
  }
}
