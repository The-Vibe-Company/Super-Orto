import { NeutralToneMapping, WebGLRenderer } from 'three'
import { canvasRenderer } from './canvas/renderer'

export function display(onError: () => void, accelerated = true) {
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
