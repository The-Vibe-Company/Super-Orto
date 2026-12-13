import { Color, type OrthographicCamera, type Scene } from 'three'
import { coverage, projectScene } from './projection.ts'
import { frame, raster } from './raster.ts'

export function canvasRenderer(canvas: HTMLCanvasElement, onError: () => void) {
  const ctx = canvas.getContext('2d', { alpha: true })
  if (!ctx)
    throw new Error('Cet appareil ne propose pas de surface de dessin. Essayez un autre navigateur.')
  canvas.dataset.engine = 'canvas'
  canvas.setAttribute(
    'aria-description',
    'Éclairage simplifié. La rotation et le zoom restent disponibles.',
  )
  const project = projectScene()
  let density = 1,
    width = 1,
    height = 1,
    scheduled = 0,
    idle = 0
  let ready = false
  let target = frame(1, 1)
  let buffer = ctx.createImageData(1, 1)
  function draw(scene: Scene, camera: OrthographicCamera, mode: 'draft' | 'still' | 'capture') {
    const layers = project(scene, camera)
    const budget = mode === 'draft' ? 260_000 : mode === 'capture' ? 3_200_000 : 1_550_000
    const ratio = mode === 'draft' ? 1 : mode === 'capture' ? density : Math.max(density, 1.55)
    const area = Math.max(1, coverage(layers))
    const sample = Math.min(
      ratio,
      Math.sqrt(Math.min(budget, 26_000_000 / area) / (width * height)),
      4096 / width,
      4096 / height,
    )
    const w = Math.max(1, Math.round(width * sample))
    const h = Math.max(1, Math.round(height * sample))
    if (w !== target.width || h !== target.height || !ready) {
      canvas.width = w
      canvas.height = h
      target = frame(w, h)
      buffer = new ImageData(target.pixels, w, h)
    }
    const clear = scene.background instanceof Color ? scene.background.getHex() : undefined
    raster(layers, target, clear, sample)
    ctx!.putImageData(buffer, 0, 0)
    if (!ready || canvas.dataset.frame !== mode) canvas.dataset.frame = mode
    ready = true
  }
  function stop() {
    cancelAnimationFrame(scheduled)
    clearTimeout(idle)
    scheduled = idle = 0
  }
  function paint(scene: Scene, camera: OrthographicCamera, moving: boolean) {
    try {
      draw(scene, camera, moving ? 'draft' : 'still')
    } catch {
      stop()
      onError()
    }
  }
  return {
    setSize(w: number, h: number) {
      width = w
      height = h
    },
    setPixelRatio(value: number) {
      density = value
    },
    getPixelRatio() {
      return density
    },
    render(scene: Scene, camera: OrthographicCamera) {
      // Coalesce pointer events. Settle on a sharper frame after the last input.
      if (scheduled) return
      clearTimeout(idle)
      scheduled = requestAnimationFrame(() => {
        scheduled = 0
        idle = window.setTimeout(() => paint(scene, camera, false), 136)
        paint(scene, camera, true)
      })
    },
    capture(scene: Scene, camera: OrthographicCamera) {
      stop()
      draw(scene, camera, 'capture')
    },
    dispose() {
      stop()
      canvas.width = canvas.height = 1
    },
  }
}
