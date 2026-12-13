import { studio } from './studio.mjs'
import { prism, initial } from '../../src/prism/draw.ts'
import { sculpture } from '../../src/prism/sculpture.ts'
import { smile } from '../../src/prism/smile.ts'
import { cameraKit } from './hardware.mjs'
const { min, max, sin, cos, PI } = Math
const clip = (t) => Math.max(0, Math.min(1, t))
const fit = (v, a, b) => clip((v - a) / (b - a))
const lerp = (a, b, t) => a + (b - a) * t
const glide = (t) => t * t * (3 - 2 * t)
const between = (t, a, b) => glide(fit(t, a, b))
const settle = (t, a, b) => 1 - (1 - fit(t, a, b)) ** 4
const leave = (t, a = 3.54, b = 4) => fit(t, a, b) ** 3
const surfaces = [
  'journee',
  'agenda',
  'accueil',
  'dossier',
  'parcours',
  'finances',
  'bilan',
  'familles',
  'consultation',
]
function glass(ratio, isMark) {
  const element = document.createElement('canvas')
  element.width = element.height = Math.round((isMark ? 875 : 1210) * ratio)
  const engine = prism(element, sculpture(isMark ? smile : undefined), !isMark)
  if (!engine) throw Error('WebGL 2 requis')
  return (ctx, pose, x, y, size) => {
    engine.render({ ...initial, ...pose })
    if (element.getContext('webgl2').getError()) throw Error('Rendu incomplet de la sculpture')
    ctx.drawImage(element, x - size / 2, y - size / 2, size, size)
  }
}
export async function create({ portrait, ratio }) {
  const {
    P,
    W,
    H,
    c,
    film,
    blue,
    ink,
    white,
    silver,
    images,
    layer,
    fill,
    blend,
    glow,
    label,
    brand,
    sky,
    orbits,
    highlight,
  } = await studio({ portrait, ratio }, [
    'famille-avant',
    'famille-apres',
    'famille-appel',
    ...surfaces.map((n) => 'visite/' + n),
  ])
  const kit = cameraKit(W, H, ratio, images)
  const tooth = glass(ratio, false)
  const mark = glass(ratio, true)
  function words(
    t,
    title,
    script,
    { dark = false, right = false, large = false, x = null, y = null, tag = null, size = null } = {},
  ) {
    const align = P ? 'center' : 'left'
    const ox = x ?? (P ? 540 : right ? 1183 : 109)
    const oy = y ?? (P ? 351 : 540)
    const scale = size ?? (P ? 126 : large ? 126 : 99)
    const colour = dark ? white : ink
    const gradient = dark
      ? blend(P ? 125 : ox, oy, P ? 965 : ox + scale * 5.7, oy + scale, [
          '#a7ffff',
          '#88dcff',
          '#94b9ff',
          '#ddbcff',
        ])
      : blend(P ? 125 : ox, oy, P ? 965 : ox + scale * 5.7, oy + scale, [
          '#085de6',
          '#1655ed',
          '#4945dc',
        ])
    if (tag) {
      const a = settle(t, 0.01, 0.9)
      layer(a, () =>
        label(
          tag,
          ox,
          oy - 1.3 * scale + 22 * (1 - a),
          P ? 25 : 22,
          690,
          dark ? silver : '#2759a7',
          align,
          'sans',
          0.15,
        ),
      )
    }
    const a = settle(t, 0.08, 0.91),
      b = settle(t, 0.2, 1.15)
    layer(a, () => label(title, ox, oy + 68 * (1 - a), scale, 565, colour, align, 'display', -0.071))
    layer(b, () =>
      label(
        script,
        ox,
        oy + 1.12 * scale + 78 * (1 - b),
        scale * 1.26,
        400,
        gradient,
        align,
        'book',
        -0.036,
      ),
    )
  }
  function image(scene, time) {
    const t = time
    kit.start()
    if (scene === 0) {
      const away = leave(t)
      const intro = settle(t, -0.06, 1.8)
      const x = lerp(W / 2, P ? 540 : 1410, intro) - away * 95,
        y = lerp(H / 2, P ? 1198 : 544, intro)
      const size = (P ? 1060 : 954) * (1 + 0.85 * (1 - intro) + away * 0.48)
      sky(t, true, null, x, y)
      layer(0.22 + 0.78 * intro, () => orbits(t, x, y, size))
      tooth(
        c,
        {
          angles: {
            x: 0.49 - 0.16 * intro + 0.034 * sin(t * 2),
            y: -1.85 + 1.1 * intro + 0.126 * t + away * 0.64,
            z: 0.29 - 0.62 * intro + 0.04 * cos(t),
          },
          zoom: 1,
          finish: 0,
          previous: 2,
          reveal: between(t, -0.1, 1.25),
          lightX: -0.094 * cos(t * 1.6),
          lightY: 0.076 * sin(t * 1.27),
          clock: t,
        },
        x,
        y,
        size,
      )
      layer(intro, () => {
        orbits(t, x, y, size, true)
        highlight(t, x, y, size)
      })
      layer((1 - away) * settle(t, 0.25, 0.96), () => {
        brand(true, P ? 414 : 112, P ? 169 : 222)
        words(t - 0.32, 'Votre cabinet,', 'bien aligné.', {
          large: true,
          dark: true,
          y: P ? 414 : 545,
          size: P ? 136 : 122,
        })
      })
      return
    }
    if (scene === 7) {
      const zoom = settle(t, 0, 1.52)
      const x = W / 2,
        y = lerp(H / 2, P ? 706 : 382, zoom)
      const size = (P ? 793 : 608) * (1 + 0.75 * (1 - zoom))
      sky(t, true, null, x, y)
      orbits(t, x, y, size * 1.32)
      mark(
        c,
        {
          angles: { x: 0.32 * (1 - zoom), y: -1.85 * (1 - zoom), z: -0.45 * (1 - zoom) },
          zoom: 1.415,
          lightX: -0.056 * cos(t * 1.94),
          lightY: 0.094 * sin(t * 1.58),
          clock: t,
        },
        x,
        y,
        size,
      )
      layer(0.8 * zoom, () => {
        orbits(t, x, y, size * 1.32, true)
        highlight(t, x, y, size * 1.32)
      })
      const a = settle(t, 0.31, 1.46)
      layer(a, () =>
        label(
          'Super Orto',
          W / 2,
          (P ? 1250 : 817) + 65 * (1 - a),
          P ? 136 : 148,
          785,
          white,
          'center',
          'display',
          -0.073,
        ),
      )
      const b = settle(t, 0.78, 1.63)
      layer(b, () =>
        label(
          'super-orto-production.up.railway.app',
          W / 2,
          (P ? 1364 : 918) + 33 * (1 - b),
          P ? 38 : 34,
          480,
          silver,
          'center',
          'sans',
          -0.01,
        ),
      )
      return
    }
    chapter(scene, t)
  }
  function progress(t, away) {
    const pop = settle(t, 2.04, 2.75)
    const arc = between(t, 2.24, 3.41)
    layer(pop * (1 - away), () => {
      const x = P ? 540 : 1127,
        y = (P ? 1490 : 817) + 78 * (1 - pop)
      c.translate(x, y)
      const zoom = (P ? 1.27 : 1) * (0.89 + 0.11 * pop)
      c.scale(zoom, zoom)
      c.shadowColor = '#1227624d'
      c.shadowBlur = 58 * ratio
      c.shadowOffsetY = 19 * ratio
      c.fillStyle = blend(-212, 0, 292, 91, ['#ffffff', '#eef7ff'])
      c.beginPath()
      c.roundRect(-280, -91, 560, 182, 41)
      c.fill()
      c.shadowColor = 'transparent'
      c.strokeStyle = '#ffffff'
      c.lineWidth = 2
      c.stroke()
      c.lineCap = 'round'
      c.lineWidth = 10
      c.strokeStyle = '#deebfc'
      c.beginPath()
      c.arc(-183, 0, 55, 0, PI * 2)
      c.stroke()
      c.beginPath()
      c.arc(-183, 0, 55, -PI / 2, -PI / 2 + PI * 2 * (8 / 14) * arc)
      c.strokeStyle = blue
      c.stroke()
      label('57 %', -183, 10, 29, 730, blue, 'center', 'display', -0.06)
      label('Suivi de Louise', -92, -28, 24, 540, '#34516f')
      label('Aligneur 8 sur 14', -92, 12, 35, 720, ink, 'left', 'display', -0.046)
      for (let i = 0; i < 14; i++) {
        c.fillStyle = i < Math.round(8 * arc) ? blue : '#d9e7fa'
        c.beginPath()
        c.roundRect(-92 + 23 * i, 38, 18, 8, 4)
        c.fill()
      }
    })
  }
  function chapter(n, t) {
    const enter = settle(t, -0.1, 1.06)
    const exit = leave(t, 3.54, 4)
    const [tag, a, b, otherSide, hue, shot, other] = [
      [],
      ['LE PLANNING', 'Un agenda,', 'toute l’équipe.', false, '#92c6ff', 'journee', 'agenda'],
      [
        'LA SALLE D’ATTENTE',
        'De l’accueil',
        'au fauteuil.',
        true,
        '#ffd3c5',
        'accueil',
        'famille-appel',
      ],
      ['LE DOSSIER PATIENT', 'Le fil', 'du traitement.', false, '#acb7ff', 'dossier', 'parcours'],
      ['LES MODÈLES 3D', 'Voir et', 'expliquer.', true, '#118ee5'],
      ['LES RENDEZ-VOUS', 'Un lien pour', 'la famille.', false, '#93dcd7', 'familles'],
      ['LA GESTION', 'Du devis', 'au bilan.', true, '#abd4ff', 'finances', 'bilan'],
    ][n]
    const side = otherSide ? -1 : 1
    const dark = n === 4
    const cx = P ? 540 : otherSide ? 559 : 1360
    const cy = P ? 1125 : 534
    sky(t, dark, hue, cx, cy)
    if (dark) orbits(t, cx, cy, P ? 1240 : 1260)
    if (!dark) {
      glow(cx, cy + 400, 700, 110, '#142d68', 0.09)
      c.lineWidth = 1.5
      c.strokeStyle = '#ffffff94'
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.ellipse(cx, cy, 880 + 17 * i, 407 + 19 * i, -0.41 + 0.06 * t * side, 0, PI * 2)
        c.stroke()
      }
    }
    if (dark) {
      const x = cx + side * (1 - enter) * 250
      const degree = t * 0.48 - 1.1
      const size = (P ? 896 : 874) * (1 + (1 - enter) * 0.35 + exit * 0.51)
      const scan = between(t, 0.25, 2.1)
      kit.arch({
        w: size,
        x,
        y: cy + 50 * (1 - enter),
        ax: -1.26 + 0.82 * between(t, 0.6, 3.8),
        ay: degree,
        az: 0.14 * cos(t),
        scan,
      })
      kit.paint(c)
      if (scan > 0 && scan < 1) {
        const sx = x + size * (scan - 0.5) * 1.58
        layer(sin(scan * PI), () => {
          glow(sx, cy, 131, 560, '#2ba5fd', 0.41)
          glow(sx, cy, 9, 570, '#a4ffff', 0.95)
        })
      }
    } else {
      const isFamily = n === 5
      const mobileSize = P ? 496 : 408
      const centerX = cx + (P ? 0 : side * (1 - enter) * 376) - side * exit * 247
      const centerY = cy + (P ? (1 - enter) * 481 : (1 - enter) * 155) + 24 * sin(t * 0.97)
      const swap = other ? between(t, 1.68, 2.29) : 0
      const fly = 0.09 * sin(t * 1.14 + n)
      const large = n === 2
      const size = (P ? 892 : 920) * (1 + (0.058 * t) / 4 + (1 - enter) * 0.38 + exit * 0.22)
      kit.device({
        id: shot,
        other,
        swap,
        shine: -0.12 + fit(t, 0, 2.1) * 1.7,
        x: centerX + (isFamily ? (P ? 0 : 115) : 0),
        y: centerY - (isFamily && P ? 64 : 0),
        w: size * (large ? 1.03 : isFamily ? 0.82 : 1),
        graph: n === 6 ? fit(t, 2.05, 3.18) : -1,
        cursor: [0.65, 0.656],
        touch: n === 2 ? fit(t, 1.13, 1.75) : 0,
        ax: -0.055 - fly * 0.56 + (1 - enter) * 0.33,
        ay: (P ? 0.1 : 0.23) * -side + fly + side * 0.64 * (1 - enter) - side * 0.57 * exit,
        az: (0.052 - fly * 0.32) * side + (1 - enter) * 0.094,
      })
      if (isFamily) {
        const f = settle(t, 0.23, 1.42)
        const press = fit(t, 1.73, 2.28)
        const phoneX = lerp(cx - (P ? 98 : 47), P ? 656 : 1070, f)
        kit.device({
          mobile: true,
          id: press > 0.45 ? 'famille-apres' : 'famille-avant',
          x: phoneX,
          z: 740,
          y: (P ? 1155 : 533) + lerp(900, 0, f) + exit * 422,
          w: mobileSize * (1 + 0.042 * f - 0.014 * sin(PI * press)),
          ax: lerp(0.61, 0.009, f),
          ay: -0.38 + 0.1 * t,
          az: lerp(-0.34, -0.065, f) + 0.022 * t,
          shine: fit(t, 0.43, 1.61) * 2 - 0.18,
          touch: press,
          cursor: [0.47, 0.904],
        })
      }
      kit.paint(c)
      if (n === 3) progress(t, exit)
    }
    layer(1 - exit, () => {
      if (!P) brand(dark, 101, 82)
      words(t, a, b, {
        dark,
        right: otherSide,
        tag,
        size: P ? 136 : n === 2 ? 112 : n === 4 ? 118 : n === 5 ? 103 : 100,
        y: P ? 354 : 548,
      })
    })
  }
  function sweep(n, t) {
    if ((t > 0.34 && t < 3.66) || (t <= 0.34 && n === 0) || (t >= 3.66 && n === 7)) return
    const next = t < 2 ? n : n + 1
    const progress = t < 2 ? 0.5 + 0.5 * fit(t, 0, 0.34) : 0.5 * fit(t, 3.66, 4)
    const q = glide(progress)
    const width = W * 1.9
    c.save()
    c.translate(W / 2, H / 2)
    c.rotate((next % 2 ? 1 : -1) * (0.15 + 0.04 * (next % 3)))
    if (next % 2 === 0) c.scale(-1, 1)
    const center = (q - 0.5) * 4.2 * W
    c.translate(center, 0)
    const dark = next === 4 || next === 7
    const col = dark
      ? ['#080e2a', '#244fb4', '#4987ff', '#b3f0ff']
      : ['#8be2ff', '#e1efff', '#f3faff', '#ffffff']
    c.fillStyle = blend(-width / 2, -H * 0.48, width / 2, H * 0.2, col)
    c.beginPath()
    c.moveTo(-width * 0.45, -H)
    c.bezierCurveTo(-width * 0.88, -H * 0.22, -width * 0.3, H * 0.13, -width * 0.64, H)
    c.lineTo(width * 0.64, H)
    c.bezierCurveTo(width * 0.27, H * 0.15, width * 0.8, -H * 0.08, width * 0.45, -H)
    c.closePath()
    c.fill()
    c.restore()
  }
  return (seconds) => {
    const n = Math.floor(seconds / 4)
    const t = seconds - n * 4
    image(n, t)
    sweep(n, t)
    return film.toDataURL('image/jpeg', 0.98).split(',')[1]
  }
}
