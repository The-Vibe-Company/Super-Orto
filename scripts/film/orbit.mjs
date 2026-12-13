// « En mouvement » · 16 s, 30 fps. Six shots from five different 3D engines.
// Coordinates below are in the final 1080p frame, with separate art direction
// for a portrait screen. Every pose is a function of time for resumable shots.
import { studio } from './studio.mjs'
import { iris } from './iris.mjs'
import { building, dentalCamera, nebula, prismCamera } from './models.mjs'
import { cameraKit } from './hardware.mjs'
const { cos, sin, PI } = Math
const clip = (v) => Math.max(0, Math.min(1, v))
const fit = (v, a, b) => clip((v - a) / (b - a))
const lerp = (a, b, t) => a + (b - a) * t
const glide = (t) => t * t * t * (t * (t * 6 - 15) + 10)
const shift = (t, a, b) => glide(fit(t, a, b))
const settle = (t, a, b) => 1 - (1 - fit(t, a, b)) ** 4
const leave = (t, a = 2.06, b = 2.56) => fit(t, a, b) ** 3
export async function create({ portrait, ratio }) {
  const scene = await studio({ portrait, ratio }, [
    'visite/agenda',
    'visite/journee-mobile',
    'visite/dossier-mobile',
    'visite/dossier',
  ])
  const {
    P,
    W,
    H,
    c,
    film,
    blue,
    ink,
    white,
    images,
    layer,
    fill,
    blend,
    glow,
    label,
    brand,
    sky,
    orbits,
    badge,
  } = scene
  const tooth = prismCamera(ratio)
  const mark = prismCamera(ratio, true)
  const flight = await building(scene, ratio)
  const skyStars = nebula(scene, ratio)
  const turn = await dentalCamera(ratio)
  const kit = cameraKit(W, H, ratio, images)
  const cx = P ? 540 : 1309,
    cy = P ? 1145 : 539

  function logo(dark = true) {
    if (P) brand(dark, 418, 174)
    else brand(dark, 93, 82)
  }
  function heading(t, small, word, options = {}) {
    const { dark = true, width = 730, x = P ? 540 : 98, y = P ? 377 : 496, large = 196 } = options
    const align = P ? 'center' : 'left'
    const first = settle(t, 0.16, 0.61)
    const second = settle(t, 0.255, 0.9)
    const alpha = 1 - shift(t, 1.99, 2.295)
    const size = P ? Math.min(large * 1.16, 218) : large
    const colour = dark ? white : ink
    const gradient = dark ? ['#a8feff', '#89c3ff', '#e1b5ff'] : ['#0454fd', '#313df5', '#7639ca']
    const span = P ? Math.min(896, width * 1.1) : width
    const ramp = blend(x - (P ? span / 2 : 0), y, x + span * (P ? 0.5 : 1), y + size * 0.7, gradient)
    const name = word
    const tracking = -0.036
    c.font = 'italic ' + size + 'px book'
    c.letterSpacing = size * tracking + 'px'
    const dim = Math.min(size, (size * span) / c.measureText(name).width)
    layer(first * alpha, () =>
      label(small, x, y + (1 - first) * 36, P ? 76 : 65, 610, colour, align, 'display', -0.055),
    )
    layer(second * alpha, () =>
      label(
        name,
        x,
        y + (P ? 1 : 0.95) * dim + (1 - second) * 44,
        dim,
        400,
        ramp,
        align,
        'book',
        tracking,
      ),
    )
  }
  function glint(x, y, r, colour, t) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.translate(x, y)
    c.rotate(t)
    glow(0, 0, r, r, colour, 0.38)
    glow(0, 0, r * 0.31, r * 0.31, colour, 0.65)
    glow(0, 0, r * 0.12, r * 0.12, '#dcfff6', 0.81)
    glow(0, 0, r * 1.21, 2.64, '#cbf0ff', 0.63)
    glow(0, 0, 2.76, r * 0.78, '#b3eaff', 0.58)
    c.restore()
  }
  // Deep blue field with moving highlights. Anchor their projection to the model.
  function floating(t, x, y, size, light = false) {
    sky(t, !light, '#d7c5ff', x, y)
    if (!light) {
      glow(x + 0.23 * size, y - 0.16 * size, 0.77 * size, 0.77 * size, '#302db6', 0.68)
      glow(x - 0.25 * size, y + 0.21 * size, 0.61 * size, 0.49 * size, '#007bef', 0.47)
    }
    layer(light ? 0.48 : 0.89, () => orbits(t, x, y, size))
  }
  function crystal(t) {
    const wide = 1 - settle(t, -0.12, 1.05)
    const away = leave(t, 2.11, 2.54)
    const seal = shift(t, 1.08, 1.87)
    const gap = 1 - seal
    const x = cx + (W / 2 - cx) * wide - 219 * away,
      y = cy + (P ? 148 : 34) * wide + 74 * away
    const width = (P ? 1106 : 1132) * (1 + 0.004 * gap + 1.02 * wide + 1.68 * away)
    floating(t, x, y, width * 0.91)
    tooth(c, {
      x,
      y,
      width,
      gap,
      ray: fit(t, 1.85, 2.69),
      zoom: 0.978,
      clock: t + 0.7,
      angles: {
        x: 0.111 + 0.282 * seal + 0.28 * wide,
        y: -1.39 + 1.31 * settle(t, -0.22, 2.26) + 1.85 * away,
        z: -0.46 + 0.33 * wide + 0.116 * seal,
      },
      lightX: -0.062 * cos(t * 2.568),
      lightY: 0.069 * sin(t * 2.64),
    })
    layer(0.71, () => orbits(t, x, y, width * 0.94, true))
    layer(shift(t, 0, 0.26), () => logo())
    heading(t, 'L’orthodontie', 'en mouvement.', { width: 778, large: 165, y: P ? 377 : 478 })
  }
  function cabinet(t) {
    const start = 1 - settle(t, -0.08, 1)
    const zoom = shift(t, 1.906, 2.656)
    const light = 1 - shift(t, 0.11, 1.84)
    sky(t + 3, true, '#dbedff', cx, cy)
    layer(light * 0.65, () => fill(blend(0, 0, W, H, ['#050b26', '#102778', '#382382'])))
    const day = 1 - light
    glow(cx, cy + 215, 1070, 663, '#3596f7', day * 0.95)
    glow(cx + 256, cy - 172, 925, 764, '#fdacb2', day * 0.68)
    glow(cx + 223, cy + 144, 764, 586, '#ffecdb', day * 0.73)
    layer(0.75, () => orbits(t * 0.55, cx, cy, 1470))
    const points = flight(c, {
      heading: 1.04 - 0.716 * settle(t, -0.16, 2.24),
      height: 0.51 + 0.29 * sin(t * 1.21),
      span: (P ? 15.6 : 17.68) + 3 * start,
      light,
      zoom,
      offset: (P ? 176 : 341) * (1 - zoom),
    })
    for (let i = 0; i < points.length; i++) {
      const { x, y } = points[i]
      const a = fit(t, 0.13 + 0.18 * i, 0.81 + 0.18 * i)
      layer(sin(a * PI) ** 2, () => glint(x, y, 131, '#8bd5ff', 0.15))
    }
    layer(1 - shift(t, 1.98, 2.4), () => logo())
    heading(t, 'Explorer', 'le cabinet.', { large: 178, width: 564 })
  }
  function schedule(t) {
    const fly = 1 - settle(t, -0.09, 0.92),
      out = leave(t)
    const shiftScreen = shift(t, 0.91, 1.52)
    const x = P ? 540 : 1312,
      y = P ? 1091 : 534
    floating(5.1 + t, x, y, 1190)
    kit.start()
    const w = (P ? 943 : 1026) * (1 + 0.5 * fly + 0.76 * out),
      tx = x + 184 * fly - 172 * out
    const ty = y + (P ? -18 : 0) + 124 * fly + 23 * cos(t * 1.4)
    glow(tx - 58, ty + 342, 607, 164, '#011847', 0.72)
    kit.device({
      x: tx,
      y: ty,
      w,
      ax: 0.073 + 0.24 * fly,
      ay: -0.254 + 0.191 * shiftScreen + 0.311 * fly,
      az: 0.099 - 0.131 * shiftScreen,
      id: 'agenda',
      other: 'dossier',
      swap: shiftScreen,
      shine: lerp(-0.36, 1.57, fit(t, 0.13, 2.11)),
    })
    const phone = 1 - settle(t, 0.08, 0.966)
    kit.device({
      id: 'journee-mobile',
      other: 'dossier-mobile',
      swap: shift(t, 0.84, 1.36),
      mobile: true,
      x: P ? 782 + 242 * phone : 948 + 105 * phone,
      y: (P ? 1313 : 671) + 520 * phone - 67 * out + 24 * sin(1.81 * t),
      w: (P ? 288 : 274) * (1 + 0.55 * out),
      ax: 0.079,
      ay: 0.19 - 0.253 * shiftScreen,
      az: -0.104 - 0.23 * phone,
      z: 346,
      shine: lerp(2, -0.44, fit(t, 0.14, 1.9)),
    })
    kit.paint(c)
    logo()
    heading(t, 'Organiser', 'la journée.', { width: 628, large: 167 })
  }
  function shell(t) {
    const start = 1 - settle(t, -0.04, 0.94),
      out = leave(t)
    const x = P ? 540 : 1271,
      y = P ? 1134 : 565
    const pose = shift(t, 0.74, 2.08)
    floating(t + 4, x, y, 1220, true)
    glow(x - 78, y + 364, 538, 122, '#96ade9', 0.61)
    turn(c, {
      x: x + 197 * start - 65 * out,
      y: y + (P ? 209 : -97) * start - 77 * out,
      width: (P ? 1048 : 1165) * (1 + 0.92 * start + 0.55 * out),
      yaw: -1.31 + 1.92 * settle(t, -0.32, 2.48),
      pitch: -0.272 + 0.128 * pose,
      gap: 1 - pose,
    })
    logo(false)
    heading(t, 'Montrer', 'l’aligneur.', { dark: false, large: 172, width: 609 })
  }
  function colours(t) {
    const start = 1 - settle(t, -0.12, 0.97)
    const gap = shift(t, 0.03, 0.87) * (1 - shift(t, 1.48, 2.32))
    const out = leave(t, 2.03, 2.57)
    const x = P ? 540 : 1291,
      y = P ? 1125 : 541
    floating(t + 8, x, y, 1171)
    glow(x + 414, y - 284, 670, 626, '#da22ca', 0.33)
    glow(x - 307, y + 335, 716, 415, '#004bbb', 0.75)
    turn(c, {
      x: x - 63 * start - 298 * out,
      y: y + 127 * start + 42 * out,
      width: (P ? 1065 : 1220) * (1 + 1.235 * start + 0.83 * out),
      yaw: -1.005 + 1.36 * settle(t, -0.19, 3.54) + 0.73 * out,
      pitch: -0.39 - 0.35 * gap,
      roll: -0.16 + 0.14 * shift(t, 0.55, 2.1),
      gap,
      palette: { amount: fit(t, 0.38, 1.815), from: 1, to: 0 },
    })
    logo()
    heading(t, 'Choisir', 'ses couleurs.', { width: 635, large: 163 })
  }
  function ending(t) {
    const logoIn = shift(t, 1.11, 1.78)
    const stop = settle(t, 0.65, 2.56)
    const x = W / 2,
      y = (P ? 846 : 402) + 154 * (1 - stop)
    if (t < 1.78)
      skyStars(c, {
        x,
        y,
        scale: lerp(385, 221, stop),
        progress: 1 + shift(t, -0.32, 1.79),
        time: t + 8.9,
        yaw: -0.7 * (1 - stop),
        pitch: 0.18 * (1 - stop),
      })
    layer(logoIn, () => {
      const size = (P ? 813 : 714) * (1 + 0.14 * (1 - stop))
      floating(t + 4, x, y, size)
      mark(c, {
        x,
        y,
        width: size,
        zoom: 1.335,
        angles: { x: 0.025, y: -0.88 * (1 - stop), z: -0.076 * (1 - stop) },
        clock: t,
        lightX: -0.055 * cos(t * 3),
        lightY: 0.077 * sin(t * 2),
      })
      layer(0.792, () => orbits(t + 4, x, y, size * 1.084, true))
    })
    const a = settle(t, 1.32, 2.07)
    layer(a, () =>
      label(
        'Super Orto',
        x,
        (P ? 1340 : 822) + (1 - a) * 55,
        P ? 152 : 143,
        793,
        white,
        'center',
        'display',
        -0.076,
      ),
    )
    const b = settle(t, 1.56, 2.25)
    layer(b, () =>
      label(
        'super-orto-production.up.railway.app',
        x,
        (P ? 1442 : 908) + (1 - b) * 46,
        P ? 38 : 34,
        490,
        '#d1e5ff',
        'center',
        'sans',
        -0.015,
      ),
    )
  }
  const reveal = iris(scene)
  const episodes = [crystal, cabinet, schedule, shell, colours, ending]
  return (seconds) => {
    const i = Math.min(5, Math.floor(seconds / 2.5))
    const cut = Math.round(seconds / 2.5)
    const offset = seconds - cut * 2.5
    if (cut >= 1 && cut <= 5 && Math.abs(offset) < 0.22) {
      episodes[cut - 1](2.5 + offset)
      reveal.negative()
      episodes[cut](offset)
      reveal.print(cut, fit(offset, -0.22, 0.22))
    } else episodes[i](seconds - i * 2.5)
    return film.toDataURL('image/jpeg', 0.98).split(',')[1]
  }
}
