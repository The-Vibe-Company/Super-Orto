// Deterministic offscreen typography and lighting shared by the two editions.
const { sin, cos, PI } = Math
const clip = (v) => Math.max(0, Math.min(1, v))
async function source(assets) {
  const raw = ['sillage', 'orbite', ...assets]
  const images = new Map()
  await Promise.all(
    raw.map(async (name) => {
      const texture = new Image()
      texture.src = '/' + name + '.webp'
      await texture.decode()
      images.set(name.split('/').at(-1), texture)
    }),
  )
  for (const name of ['sans', 'book', 'display']) {
    const face = new FontFace(
      name,
      'url(/' + name + ')',
      name === 'book' ? { style: 'italic' } : { weight: '100 900' },
    )
    document.fonts.add(await face.load())
  }
  return images
}
export async function studio({ portrait, ratio }, assets) {
  const P = portrait
  const W = P ? 1080 : 1920,
    H = P ? 1920 : 1080
  const film = document.createElement('canvas')
  film.width = W * ratio
  film.height = H * ratio
  const c = film.getContext('2d', { alpha: false, willReadFrequently: true })
  c.scale(ratio, ratio)
  c.imageSmoothingQuality = 'high'
  const images = await source(assets)
  const blue = '#105bfa',
    ink = '#061936',
    white = '#ffffff',
    silver = '#bfd8ff'
  let seed = 27182
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const dust = Array.from({ length: 500 }, () => [random(), random(), random(), random() * 6.28])
  function layer(alpha, fn) {
    if (alpha <= 0) return
    c.save()
    c.globalAlpha *= Math.min(1, alpha)
    fn()
    c.restore()
  }
  function fill(colour) {
    c.fillStyle = colour
    c.fillRect(0, 0, W, H)
  }
  function blend(x, y, x1, y1, colours) {
    const g = c.createLinearGradient(x, y, x1, y1)
    colours.forEach((v, i) => g.addColorStop(i / (colours.length - 1), v))
    return g
  }
  function glow(x, y, w, h, color, boost = 1) {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    c.globalAlpha *= clip(boost)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  function label(text, x, y, size, weight, colour, align = 'left', face = 'sans', track = -0.02) {
    c.font = (face === 'book' ? 'italic' : weight) + ' ' + size + 'px ' + face
    c.letterSpacing = size * track + 'px'
    c.textAlign = align
    c.textBaseline = 'alphabetic'
    c.fillStyle = colour
    c.fillText(text, x, y)
  }
  function badge(x, y, d, color) {
    c.save()
    c.translate(x, y)
    c.scale(d / 44, d / 44)
    c.lineWidth = 5.6
    c.lineCap = 'round'
    c.strokeStyle = color
    for (const [r, h] of [
      [18.5, 13.5],
      [9.5, 10.5],
    ]) {
      c.beginPath()
      c.arc(22, h, r, 0, PI)
      c.stroke()
    }
    c.restore()
  }
  function brand(dark, x = 95, y = 72) {
    badge(x, y - 27, 53, dark ? white : blue)
    label('Super Orto', x + 65, y + 9, 36, 790, dark ? white : ink, 'left', 'display', -0.069)
  }
  function sky(t, dark, accent, x, y) {
    fill(
      dark
        ? blend(0, H, W, 0, ['#030718', '#061232', '#101342'])
        : blend(0, 0, W, H, ['#f9fcff', '#eaf2ff', '#dee9ff']),
    )
    if (dark) {
      glow(x, y, 1010, 900, '#345bfd', 0.52)
      glow(x + 270, y - 110, 760, 730, '#8e27ff', 0.27)
      glow(x - 200, y + 60, 780, 630, '#0064f2', 0.59)
    } else {
      glow(x + 35, y + 90, 1060, 880, accent, 0.91)
      glow(x - 200, y - 225, 770, 590, '#a8e8ff', 0.66)
      glow(x + 85, y + 490, 960, 470, '#ebfaff', 0.57)
    }
    for (const [px, py, a, b] of dust) {
      const u = px * (W + 180) - 90 + 26 * sin(t * 0.4 + b)
      const v = py * (H + 160) - 70 - 10 * t * a + 14 * cos(t * 0.44 + b)
      const life = 0.51 + 0.49 * sin(t * 1.7 + b)
      if (!dark && a < 0.7) continue
      const power = a ** 2 * life
      c.fillStyle = (dark ? 'rgba(152,226,255,' : 'rgba(255,255,255,') + 0.66 * power + ')'
      c.beginPath()
      c.arc(u, v, 0.6 + 1.4 * a, 0, 2 * PI)
      c.fill()
      if (a > 0.972) glow(u, v, 14, 14, dark ? '#6bcfff' : '#ffffff', power * 0.4)
    }
  }
  function orbits(t, x, y, size, front = false) {
    const img = images.get(front ? 'orbite' : 'sillage')
    c.save()
    c.translate(x, y)
    c.rotate(-0.05 + 0.075 * sin(t * 0.88))
    c.globalCompositeOperation = 'screen'
    if (front) c.drawImage(img, -size * 0.595, -size * 0.52, size * 1.23, size * 1.04)
    else c.drawImage(img, -size * 1.495, -size * 0.68, size * 2.34, size * 1.36)
    c.restore()
  }
  function highlight(t, x, y, size) {
    const a = t * 1.48 - 0.26
    const r = size * 0.547
    const h = size * 0.134
    const angle = -0.49 - 0.05 + 0.075 * sin(t * 0.88)
    const dx = r * cos(a),
      dy = h * sin(a)
    const u = x + dx * cos(angle) - dy * sin(angle),
      v = y + dx * sin(angle) + dy * cos(angle)
    c.save()
    c.globalCompositeOperation = 'lighter'
    glow(u, v, 125, 115, '#2294fa', 0.35)
    glow(u, v, 45, 43, '#63dcff', 0.6)
    glow(u, v, 16, 16, '#a3ffff', 0.98)
    glow(u, v, 83, 2.4, '#cfffff', 0.58)
    glow(u, v, 3, 44, '#e5ffff', 0.63)
    c.restore()
  }
  return {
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
    badge,
  }
}
