import {
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  type BufferGeometry,
  type OrthographicCamera,
  type Scene,
} from 'three'
import { displayChannel, lightAt, studio } from './lighting.ts'

export const stride = 8
export type Part = {
  // Normalized screen position, depth, display RGB, opacity, rim distance.
  vertices: Float32Array
  indices: ArrayLike<number> | undefined
  wire: boolean
  glass: boolean
}
type Solid = Mesh<BufferGeometry, MeshStandardMaterial | ShaderMaterial>

function transform(mesh: Solid, camera: OrthographicCamera, vertices: Float32Array): Part {
  const { geometry, material } = mesh
  const positions = geometry.getAttribute('position').array
  const normals = geometry.getAttribute('normal').array
  const colors = geometry.getAttribute('color')?.array
  const trim = geometry.getAttribute('rim')?.array
  const view = new Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
  const p = new Matrix4().multiplyMatrices(camera.projectionMatrix, view).elements
  const n = new Matrix3().getNormalMatrix(view).elements
  const isGlass = material instanceof ShaderMaterial
  // Decorative finishes can supply a disk of reflected studio lights at
  // the same resolution as the reference enamel.
  const sheet: Float32Array = isGlass ? studio().glass : (material.userData.lightDisk ?? studio().enamel)
  const color = isGlass ? null : material.color
  const emission = isGlass ? null : material.emissive
  const tinted = !isGlass && material.vertexColors && colors
  const position = isGlass ? (material.uniforms.proximity.value as number) : 0
  for (let i = 0, k = 0; i < positions.length; i += 3, k += stride) {
    const x = positions[i],
      y = positions[i + 1],
      z = positions[i + 2]
    vertices[k] = (p[0] * x + p[4] * y + p[8] * z + p[12] + 1) * 0.5
    vertices[k + 1] = (1 - p[1] * x - p[5] * y - p[9] * z - p[13]) * 0.5
    vertices[k + 2] = p[2] * x + p[6] * y + p[10] * z + p[14]
    const a = normals[i],
      b = normals[i + 1],
      c = normals[i + 2]
    const light = lightAt(
      n[0] * a + n[3] * b + n[6] * c,
      n[1] * a + n[4] * b + n[7] * c,
      n[2] * a + n[5] * b + n[8] * c,
    )
    if (isGlass) {
      const distance = trim![i / 3]
      const bevel = Math.min(1, Math.max(0, (0.48 - distance) * 2.6))
      const streak = Math.exp(-90 * (distance - 0.16) ** 2)
      vertices[k + 3] = sheet[light] * (1 - bevel) + bevel * (26 + 172 * streak)
      vertices[k + 4] = sheet[light + 1] * (1 - bevel) + bevel * (105 + 129 * streak)
      vertices[k + 5] = sheet[light + 2] * (1 - bevel) + bevel * (223 + 32 * streak)
      vertices[k + 6] = Math.min(0.97, sheet[light + 3] - 0.145 * position + 0.35 * bevel)
      vertices[k + 7] = distance
    } else {
      const spec = sheet[light + 3]
      vertices[k + 3] = displayChannel(
        sheet[light] * color!.r * (tinted ? colors[i] : 1) + spec + emission!.r,
      )
      vertices[k + 4] = displayChannel(
        sheet[light + 1] * color!.g * (tinted ? colors[i + 1] : 1) + spec + emission!.g,
      )
      vertices[k + 5] = displayChannel(
        sheet[light + 2] * color!.b * (tinted ? colors[i + 2] : 1) + spec + emission!.b,
      )
    }
  }
  return {
    vertices,
    indices: geometry.index?.array,
    wire: !isGlass && material.wireframe,
    glass: isGlass,
  }
}

export function projectScene() {
  const cache = new WeakMap<Mesh, Float32Array>()
  return (scene: Scene, camera: OrthographicCamera) => {
    const parts: Part[] = []
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.traverseVisible((mesh) => {
      if (!(mesh instanceof Mesh)) return
      const geometry = mesh.geometry as BufferGeometry
      let buffer = cache.get(mesh)
      const length = geometry.getAttribute('position').count * stride
      if (buffer?.length !== length) {
        buffer = new Float32Array(length)
        cache.set(mesh, buffer)
      }
      parts.push(transform(mesh as Solid, camera, buffer))
    })
    return parts.sort((a, b) => Number(a.glass) - Number(b.glass))
  }
}

// An imported STL is unindexed. Estimate overlap before rasterizing it,
// so a very dense view reduces sampling instead of dropping triangles.
export function coverage(parts: Part[]) {
  let area = 0
  for (const { vertices: v, indices } of parts) {
    if (indices) continue
    for (let i = 0; i < v.length; i += stride * 3) {
      const x =
        Math.min(1, Math.max(v[i], v[i + stride], v[i + 2 * stride])) -
        Math.max(0, Math.min(v[i], v[i + stride], v[i + 2 * stride]))
      if (x <= 0) continue
      const y =
        Math.min(1, Math.max(v[i + 1], v[i + stride + 1], v[i + 2 * stride + 1])) -
        Math.max(0, Math.min(v[i + 1], v[i + stride + 1], v[i + 2 * stride + 1]))
      if (y > 0) area += x * y
    }
  }
  return area
}
