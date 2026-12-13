import { WebGLRenderer } from 'three'
import { initial, prism } from '../../src/prism/draw.ts'
import { sculpture } from '../../src/prism/sculpture.ts'
import { smile, signatureVolume } from '../../src/prism/smile.ts'
import { lights } from '../../src/prism/cuts.ts'
import { sectionMesh } from '../../src/prism/sections.ts'
import { glide } from '../../src/prism/glide.ts'
import { overview, approach, camera } from '../../src/maquette/camera.ts'
import { frame, rooms } from '../../src/maquette/places.ts'
import { pavilion } from '../../src/maquette/draw.ts'
import { unpack } from '../../src/maquette/unpack.ts'
import { assembly } from '../../src/attaches/assembly.ts'
import { gallery } from '../../src/attaches/polish.ts'
import { collections } from '../../src/attaches/palette.ts'
import { build, stage } from '../../src/galerie/subjects.ts'
import { collection } from '../../src/immersion/shapes.ts'
import { sparkles, still } from '../../src/immersion/draw.ts'

// All artwork is built from the site's original volumes in a new, empty film
// scene. No app, browser session, uploads or patient records are involved.
function buffer(w, h = w) {
  const surface = document.createElement('canvas')
  surface.width = Math.round(w)
  surface.height = Math.round(h)
  return surface
}
function checked(ctx, surface, x, y, w, h = w) {
  const error = surface.getContext('webgl2').getError()
  if (error) throw Error('Rendu incomplet · ' + error)
  ctx.drawImage(surface, x - w / 2, y - h / 2, w, h)
}

export function prismCamera(ratio, emblem = false) {
  const canvas = buffer((emblem ? 922 : 1312) * ratio)
  const model = emblem ? sculpture(smile, signatureVolume) : sculpture()
  const engine = prism(canvas, model, !emblem)
  if (!engine) throw Error('WebGL 2 requis')
  const plates = emblem ? null : lights(engine.gl, sectionMesh(model), model.size)
  const trace = emblem ? null : glide(engine.gl, model.positions.length / 3)
  return function shoot(ctx, { x, y, width, gap = 0, ray = 1, ...pose }) {
    const view = { ...initial, ...pose }
    if (plates) plates.amount = gap
    engine.render(
      view,
      false,
      trace && ray > 0 && ray < 1 ? (turn) => trace.paint(turn, view.zoom, ray) : undefined,
      plates && gap > 0 ? plates.draw : undefined,
    )
    checked(ctx, canvas, x, y, width)
  }
}

export async function building({ P, W, H }, ratio) {
  const image = buffer(W * ratio, H * ratio)
  const bytes = new Uint8Array(await (await fetch('/azur.pack')).arrayBuffer())
  const room = pavilion(image, unpack(bytes))
  if (!room) throw Error('WebGL 2 requis')
  const target = frame({ place: 'reception', evening: false })
  return function fly(ctx, { heading, height, span, light, zoom, offset }) {
    const base = { ...overview, yaw: heading, altitude: height, span, light }
    const view = approach(base, target, zoom)
    // Keep an unobstructed area for lettering. The building is filmed in
    // both aspect ratios with a dedicated camera path, never cropped later.
    const { right, up, size } = camera(view, W, H)
    view.focus = view.focus.map((v, i) => v + ((P ? up[i] : -right[i]) * offset) / size)
    room.draw(view)
    checked(ctx, image, W / 2, H / 2, W, H)
    const { project } = camera(view, W, H)
    return rooms.map(({ pin }) => project(pin))
  }
}

export async function dentalCamera(ratio) {
  const controller = new AbortController()
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setClearColor(0, 0)
  const px = Math.round(1392 * ratio)
  renderer.setSize(px, px, false)
  const shell = await build('aligneur', controller.signal)
  const cast = assembly()
  const finish = gallery(cast.root)
  const braces = stage([cast.root])
  return function turn(ctx, { x, y, width, yaw, pitch, roll = 0, gap, palette = null }) {
    const rig = palette ? braces : shell
    if (palette) {
      // The colour wave is timed per actual ring, including on the far side.
      const { amount, from, to } = palette
      const bands = collections[from].bands.map((old, j) =>
        amount * 12 > j ? collections[to].bands[j] : old,
      )
      cast.paint({ finish: 'metal', bands })
      finish.sync()
      cast.separate(gap)
      braces.frame(yaw, pitch, roll)
    } else shell.orient({ state: 1 - gap, yaw, pitch, t: 0, px })
    renderer.render(rig.scene, rig.camera)
    checked(ctx, renderer.domElement, x, y, width)
  }
}

export function nebula({ W, H }, ratio) {
  const image = buffer(W * ratio, H * ratio)
  const sky = sparkles(image, collection())
  sky.resize(image.width, image.height)
  return function reveal(ctx, { x, y, scale, ...path }) {
    sky.draw({ ...still, ...path }, { x: x * ratio, y: y * ratio, scale: scale * ratio })
    checked(ctx, image, W / 2, H / 2, W, H)
  }
}
