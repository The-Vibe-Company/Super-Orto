import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
} from 'three'
import { projectScene, coverage, type Part } from '../src/model/canvas/projection.ts'
import { raster, frame } from '../src/model/canvas/raster.ts'
import { illustration } from '../src/model/arcade.ts'

const solid = (z: number, rgb: number[], glass = false, rim = 1): Part => ({
  vertices: Float32Array.from(
    [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ].flatMap(([x, y]) => [x, y, z, ...rgb, 0.5, rim]),
  ),
  indices: [0, 1, 2, 2, 1, 3],
  glass,
  wire: false,
})
const sample = (pixels: Uint8ClampedArray, offset = 0) =>
  Array.from(pixels.slice(offset * 4, offset * 4 + 4))
test('Le tampon de profondeur conserve la dent au premier plan et ne mélange le plastique qu’une fois', () => {
  const front = solid(-0.25, [255, 175, 125]),
    far = solid(0.3, [18, 112, 192]),
    coat = solid(-0.5, [15, 125, 225], true)
  const target = frame(16, 16)
  const render = (parts: Part[]) => raster(parts, target).pixels
  const orange = [255, 175, 125, 255]
  for (const list of [
    [front, far],
    [far, front],
    [front, solid(0.7, [110, 90, 120], true)],
    [front, solid(-0.5, [255, 255, 255], true, -1)],
  ]) {
    const p = render(list)
    assert.deepEqual(sample(p, 1), orange)
    assert.deepEqual(sample(p, 255), orange)
  }
  for (const list of [
    [front, coat],
    [front, coat, coat],
    [front, solid(-0.32, [0, 0, 0], true), coat],
  ]) {
    const p = render(list)
    for (let i = 0; i < 256; i++) assert.deepEqual(sample(p, i), [135, 150, 175, 255])
  }
  assert.deepEqual(sample(render([coat])), [15, 125, 225, 128])
  assert.deepEqual(sample(render([front])), orange)
  assert.deepEqual(sample(render([])), [0, 0, 0, 0])
  assert.deepEqual(sample(raster([], target, 0xdafbff).pixels), [218, 251, 255, 255])
})

test('Un triangle se dessine dans les deux sens, avec des bords nets et des couleurs interpolées', () => {
  const value = solid(0, [0, 0, 0])
  value.vertices[3] = 255
  value.vertices[8 + 4] = 255
  value.vertices[16 + 5] = 255
  const first = frame(64, 64),
    second = frame(64, 64)
  raster([{ ...value, indices: [0, 1, 2] }], first)
  raster([{ ...value, indices: [2, 1, 0] }], second)
  assert.deepEqual(first.pixels, second.pixels)
  assert.deepEqual(sample(first.pixels, 16 * 64 + 16), [124, 66, 66, 255])
  assert.equal(sample(first.pixels, 0)[3], 255)
  assert.equal(sample(first.pixels, 4095)[3], 0)
  raster([{ ...value, wire: true, indices: [0, 1, 2] }], second)
  assert.equal(sample(second.pixels, 16 * 64 + 16)[3], 0)
  assert.equal(sample(second.pixels, 3)[3], 255)
})
test('Le dessin suit la caméra, le changement de dent et les modèles non indexés', () => {
  const project = projectScene()
  const scene = new Scene()
  const camera = new OrthographicCamera(-37, 37, 37, -37, 0.01, 1000)
  camera.position.set(0, 0, 125)
  const arch = illustration()
  arch.scale.y = -1
  scene.add(arch)
  const target = frame(390, 300)
  function shot() {
    raster(project(scene, camera), target)
    return target.pixels.slice()
  }
  const starter = shot()
  assert.ok(starter.filter((v, i) => i % 4 === 3 && v > 0).length > 6000)
  const central = arch.children.find((x) => x.userData.tooth === 11) as Mesh<
    BufferGeometry,
    MeshStandardMaterial
  >
  central.material.color = new Color('#0050cb')
  central.material.vertexColors = false
  const changed = shot()
  assert.notDeepEqual(starter, changed)
  camera.position.set(90, -45, 60)
  camera.lookAt(0, 0, 0)
  assert.notDeepEqual(shot(), changed)
  scene.clear()
  scene.add(new Mesh(new BoxGeometry(29, 29, 29).toNonIndexed(), new MeshStandardMaterial()))
  const plain = project(scene, camera)
  assert.ok(coverage(plain) > 0.1)
  assert.equal(plain[0].indices, undefined)
  assert.ok(shot().some((v) => v > 0))
  const triangle = new BufferGeometry()
  triangle.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3))
  triangle.computeVertexNormals()
  scene.clear()
  scene.add(new Mesh(triangle, new MeshStandardMaterial()))
  assert.ok(coverage(project(scene, camera)) < 0.01)
})

test('Deux objets partageant une géométrie conservent leurs positions distinctes', () => {
  const scene = new Scene()
  const camera = new OrthographicCamera(-4, 4, 4, -4, 0.01, 100)
  camera.position.z = 10
  const left = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
  const right = left.clone()
  left.position.x = -2
  right.position.x = 2
  scene.add(left, right)
  const project = projectScene()
  const parts = project(scene, camera)
  assert.notEqual(parts[0].vertices, parts[1].vertices)
  assert.equal(parts[1].vertices[0] - parts[0].vertices[0], 0.5)
  const { pixels } = raster(parts, frame(120, 120))
  for (const x of [30, 90]) assert.equal(sample(pixels, 60 * 120 + x)[3], 255)
  assert.equal(sample(pixels, 60 * 120 + 60)[3], 0)
})
