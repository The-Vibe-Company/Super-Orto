import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  Raycaster,
  Scene,
  Sphere,
  Vector2,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { parseStl } from '../../shared/stl'
import { illustration } from './arcade'
import { makeTray } from './tray'
import { canvasRenderer } from './canvas/renderer'
import { download } from '../lib/download'

const directions = {
  oblique: [0.48, 0.93, 1],
  front: [0, 0.035, 1],
  right: [1, 0.11, 0.08],
  top: [0, 1, 0.0001],
  bottom: [0, -1, 0.0001],
  back: [0, 0.045, -1],
}
export type Direction = keyof typeof directions
export type Finish = 'colour' | 'white' | 'mesh'
export type CameraPose = { position: [number, number, number]; zoom: number }
type ViewOptions = {
  embedded?: boolean
  panel?: 'A' | 'B'
  onPose?: (pose: CameraPose) => void
}
type Painted = Mesh<BufferGeometry, MeshStandardMaterial>
function imported(data: Uint8Array) {
  const positions = parseStl(data)
  const shape = new BufferGeometry()
  shape.setAttribute('position', new BufferAttribute(positions, 3))
  shape.computeVertexNormals()
  shape.rotateX(-Math.PI / 2)
  const group = new Group()
  group.add(
    new Mesh(shape, new MeshStandardMaterial({ color: '#e4eeff', side: DoubleSide, roughness: 0.5 })),
  )
  return group
}
function display(onError: () => void, accelerated = true) {
  if (accelerated) {
    const canvas = document.createElement('canvas')
    try {
      const context = canvas.getContext('webgl2', {
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: false,
        powerPreference: 'low-power',
      })
      if (context) {
        const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
        renderer.setClearColor(0x000000, 0)
        renderer.toneMapping = NeutralToneMapping
        renderer.toneMappingExposure = 1.03
        canvas.dataset.engine = 'webgl'
        return { canvas, renderer }
      }
    } catch {
      // The context may exist even when the graphics backend cannot initialise.
    }
  }
  const canvas = document.createElement('canvas')
  return { canvas, renderer: canvasRenderer(canvas, onError) }
}
export function createScene(
  host: HTMLDivElement,
  data: Uint8Array | undefined,
  onTooth: (tooth: number | null) => void,
  onError: () => void,
  { embedded = false, panel, onPose }: ViewOptions = {},
) {
  const model = data ? imported(data) : illustration()
  let { canvas, renderer } = display(onError)
  function attach() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    canvas.setAttribute(
      'aria-label',
      panel
        ? 'Modèle ' + panel + ' en trois dimensions. Faites glisser pour tourner.'
        : embedded
          ? 'Arcade illustrative en trois dimensions. Faites glisser pour tourner ou utilisez les vues prédéfinies.'
          : 'Vue 3D. Faites glisser pour tourner, utilisez la molette ou pincez pour agrandir.',
    )
    canvas.setAttribute('role', 'img')
    host.replaceChildren(canvas)
  }
  attach()
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.01, 1000)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  if (embedded || panel) {
    // Let visitors scroll the page when they pass over the viewer.
    controls.enableZoom = false
    canvas.style.touchAction = 'pan-y'
  }
  controls.rotateSpeed = 0.82
  controls.zoomSpeed = 1.15
  controls.minZoom = 0.42
  controls.maxZoom = 6
  controls.autoRotateSpeed = 1.1
  const bounds = new Box3().setFromObject(model)
  const sphere = bounds.getBoundingSphere(new Sphere())
  const factor = 34 / Math.max(1e-10, sphere.radius)
  model.scale.setScalar(factor)
  // Show the upper arch with the crowns down in the face view.
  if (!data) model.scale.y *= -1
  model.position.copy(sphere.center).multiply(model.scale).negate()
  scene.add(model)
  const centerY = model.position.y
  let tray: Awaited<ReturnType<typeof makeTray>> | undefined
  let expanded = false
  const meshes = model.children as Painted[]
  let triangles = 0
  for (const m of meshes)
    triangles += (m.geometry.index?.count || m.geometry.getAttribute('position').count) / 3
  const sky = new HemisphereLight('#f0f7ff', '#b3bfdc', 1.5)
  const sun = new DirectionalLight('#fff5e3', 1.79)
  sun.position.set(-5, data ? 9 : -9, 7)
  const edge = new DirectionalLight('#c2e3ff', 1.5)
  edge.position.set(6, data ? 4 : -4, -5)
  const fill = new DirectionalLight('#fff6ed', data ? 0.7 : 1.04)
  fill.position.set(5, data ? -2 : 4, 7)
  scene.add(sky, sun, edge, fill)
  let finish: Finish = 'colour',
    tooth: number | null = null,
    disposed = false,
    playing = false,
    visible = true
  function render() {
    if (!disposed) renderer.render(scene, camera)
  }
  function capture() {
    if ('capture' in renderer) renderer.capture(scene, camera)
    else render()
  }
  function update() {
    for (const m of meshes) {
      const paint = m.material
      const active = !!tooth && m.userData.tooth === tooth
      paint.vertexColors = !data && finish === 'colour' && !active
      paint.wireframe = finish === 'mesh'
      paint.color.set(
        active
          ? '#398dff'
          : finish === 'mesh'
            ? '#225cb6'
            : finish === 'white'
              ? '#ede7dd'
              : data
                ? '#e4eeff'
                : '#ffffff',
      )
      paint.emissive.copy(new Color(active ? '#022565' : '#000000'))
      paint.needsUpdate = true
    }
    render()
  }
  function size(width: number, height: number) {
    const aspect = width / height
    const frame = data
      ? 39 * Math.max(1, 1 / aspect)
      : panel
        ? Math.max(31, 40 / aspect)
        : expanded
          ? Math.max(31.5, 42.4 / aspect)
          : Math.max(27.5, 39.8 / aspect)
    camera.left = -frame * aspect
    camera.right = frame * aspect
    camera.top = frame
    camera.bottom = -frame
    camera.updateProjectionMatrix()
    renderer.setSize(width, height, false)
    render()
  }
  function resize() {
    size(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight))
  }
  function pose(): CameraPose {
    return { position: camera.position.toArray(), zoom: camera.zoom }
  }
  let synchronising = false
  function changed() {
    render()
    if (onPose && !synchronising) onPose(pose())
  }
  function commitCamera() {
    camera.updateProjectionMatrix()
    if (!controls.update()) changed()
  }
  // Keep the receiver's controls in sync without echoing the same change back.
  function align(next: CameraPose) {
    if (disposed) return
    synchronising = true
    try {
      camera.position.fromArray(next.position)
      camera.zoom = next.zoom
      commitCamera()
    } finally {
      synchronising = false
    }
  }
  function view(direction: Direction) {
    controls.target.set(0, 0, 0)
    camera.position.fromArray(directions[direction]).normalize().multiplyScalar(148)
    if (!data && direction === 'oblique') {
      camera.position.y *= -1
      if (expanded || panel) camera.position.set(0.5, -0.32, 1).normalize().multiplyScalar(148)
    }
    camera.zoom =
      panel && !data
        ? 1.17
        : data
          ? 1.02
          : expanded
            ? 0.98
            : direction === 'front' || direction === 'back'
              ? 1.14
              : 1
    commitCamera()
  }
  function zoom(multiplier: number) {
    camera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, camera.zoom * multiplier))
    commitCamera()
  }
  function place(amount: number | null) {
    if (data || !tray || disposed) return
    const active = amount !== null
    const progress = Math.min(1, Math.max(0, amount ?? 1))
    const offset = (1 - progress) * 11.8 * factor
    model.position.y = centerY + offset
    tray.object.position.y = centerY - offset
    tray.change(progress)
    tray.object.visible = active
    const reset = expanded !== active
    expanded = active
    if (reset) {
      if (active) view('oblique')
      resize()
    } else render()
  }
  async function showTray() {
    if (data || disposed) return
    if (!tray) {
      const built = await makeTray()
      if (disposed || tray) {
        built.dispose()
        return
      }
      tray = built
      tray.object.scale.copy(model.scale)
      tray.object.position.copy(model.position)
      scene.add(tray.object)
    }
    place(0)
  }
  function select(n: number | null) {
    tooth = n
    onTooth(tooth)
    update()
  }
  const pointer = new Vector2(),
    ray = new Raycaster()
  let start: Vector2 | null = null
  function down(e: PointerEvent) {
    start = new Vector2(e.clientX, e.clientY)
  }
  function release(e: PointerEvent) {
    if (data || panel || !start || start.distanceTo(new Vector2(e.clientX, e.clientY)) >= 6) return
    start = null
    const r = canvas.getBoundingClientRect()
    pointer.set(((e.clientX - r.left) * 2) / r.width - 1, 1 - ((e.clientY - r.top) * 2) / r.height)
    ray.setFromCamera(pointer, camera)
    const hit = ray.intersectObjects(meshes, false)[0]
    const n = hit?.object.userData.tooth
    select(n && n !== tooth ? n : null)
  }
  let frame = 0,
    last = 0
  function tick(time: number) {
    frame = 0
    if (disposed || !playing || !visible) return
    controls.update(Math.min(0.05, (time - last) / 1000))
    last = time
    frame = window.requestAnimationFrame(tick)
  }
  function spin(enabled: boolean) {
    playing = enabled
    controls.autoRotate = enabled
    if (enabled && !frame && visible) frame = window.requestAnimationFrame(tick)
  }
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) spin(playing)
  })
  const observer = new ResizeObserver(resize)
  function lost(event: Event) {
    event.preventDefault()
    if (disposed || canvas.dataset.engine !== 'webgl') return
    try {
      // Keep the existing camera, selection, model, layer and linked view.
      const next = display(onError, false)
      unbind()
      controls.disconnect()
      start = null
      renderer.dispose()
      canvas = next.canvas
      renderer = next.renderer
      attach()
      controls.connect(canvas)
      if (embedded || panel) canvas.style.touchAction = 'pan-y'
      bind()
      resize()
    } catch {
      onError()
    }
  }
  function bind() {
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointerup', release)
    canvas.addEventListener('webglcontextlost', lost)
  }
  function unbind() {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointerup', release)
    canvas.removeEventListener('webglcontextlost', lost)
  }
  bind()
  controls.addEventListener('change', changed)
  view('oblique')
  resize()
  viewport.observe(host)
  observer.observe(host)
  return {
    triangles,
    pose,
    align,
    bounds: () => bounds.clone(),
    fit(reference = bounds) {
      if (!data || disposed) return
      const box = reference.getBoundingSphere(new Sphere())
      model.scale.setScalar(34 / Math.max(1e-10, box.radius))
      model.position.copy(box.center).multiply(model.scale).negate()
      render()
    },
    print(ctx: CanvasRenderingContext2D, left: number, top: number, width: number, height: number) {
      const density = renderer.getPixelRatio()
      try {
        renderer.setPixelRatio(1)
        size(width, height)
        if ('capture' in renderer) renderer.capture(scene, camera)
        ctx.drawImage(canvas, left, top, width, height)
      } finally {
        renderer.setPixelRatio(density)
        resize()
      }
    },
    showTray,
    place,
    zoom,
    view,
    select,
    spin,
    material(next: Finish) {
      finish = next
      update()
    },
    sample() {
      if (data) return
      const root = new Group()
      const copy = model.clone()
      copy.position.y = centerY
      copy.scale.y = Math.abs(copy.scale.y)
      root.add(copy)
      root.rotation.x = Math.PI / 2
      root.updateMatrixWorld(true)
      const binary = new STLExporter().parse(root, { binary: true })
      download(binary, 'model/stl', 'super-orto-exemple.stl')
    },
    save() {
      const old = scene.background
      try {
        scene.background = new Color('#eaf3ff')
        capture()
        canvas.toBlob((blob) => {
          if (blob) download(blob, 'image/png', 'super-orto-vue-3d.png')
        })
      } finally {
        scene.background = old
        render()
      }
    },
    dispose() {
      disposed = true
      if (frame) cancelAnimationFrame(frame)
      observer.disconnect()
      viewport.disconnect()
      unbind()
      controls.removeEventListener('change', changed)
      controls.dispose()
      for (const m of meshes) {
        m.geometry.dispose()
        m.material.dispose()
      }
      tray?.dispose()
      renderer.dispose()
      if ('forceContextLoss' in renderer) renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
