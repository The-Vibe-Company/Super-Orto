// Paint the caustic highlights and light trails for the sculpture's environment.
// No source photograph. Coordinates are expressed in the 1000-unit stage.
import sharp from 'sharp'
let seed = 1911
const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(rand() * Math.PI * 2)
const { min, max, sin, cos, exp, abs, PI } = Math
const teal = [0.113, 0.85, 1.61],
  ice = [0.74, 1.26, 1.51],
  azure = [0.088, 0.33, 1.76],
  purple = [0.58, 0.22, 1.47],
  white = [1.43, 1.7, 1.96]
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const bell = (x) => exp(-x * x)
const saturate = (t) => max(0, min(1, t))
function sheet(width, height, offsetX, offsetY, quality = 1.6) {
  const w = Math.round(width * quality),
    h = Math.round(height * quality)
  const data = new Float32Array(w * h * 3)
  function paint(x, y, c, intensity, r) {
    x = (x + offsetX) * quality
    y = (y + offsetY) * quality
    if (intensity < 0.0000001) return
    if (r === 0) {
      const X = Math.floor(x),
        Y = Math.floor(y),
        u = x - X,
        v = y - Y
      if (X < 0 || X >= w - 1 || Y < 0 || Y >= h - 1) return
      const k = (Y * w + X) * 3
      for (let j = 0; j < 3; j++) {
        const s = intensity * c[j]
        data[k + j] += (1 - v) * (1 - u) * s
        data[k + j + 3] += (1 - v) * u * s
        data[k + j + w * 3] += v * (1 - u) * s
        data[k + j + w * 3 + 3] += v * u * s
      }
      return
    }
    const size = max(0.7, r * quality),
      g = 1 / (size * size)
    const extent = size * 2.7
    const l = max(0, Math.floor(x - extent)),
      top = max(0, Math.floor(y - extent))
    const b = min(h, y + extent),
      right = min(w, x + extent)
    for (let i = top; i < b; i++)
      for (let j = l; j < right; j++) {
        const n = (w * i + j) * 3
        const k = ((x - j) ** 2 + (y - i) ** 2) * g
        if (k > 7.5) continue
        const s = intensity * exp(-k)
        data[n] += c[0] * s
        data[n + 1] += c[1] * s
        data[n + 2] += c[2] * s
      }
  }
  function star(x, y, c, size, intensity) {
    paint(x, y, c, 0.11 * intensity, size * 10)
    paint(x, y, c, 0.61 * intensity, size * 2.15)
    paint(x, y, white, 1.57 * intensity, size)
    if (size > 1.3) {
      for (let t = -1; t <= 1; t += 0.008) {
        const power = exp(-6 * abs(t)) * intensity * 0.11
        paint(x + t * size * 11, y - 0.81 * t * size, c, power, 0)
        paint(x + t * 0.6 * size, y + size * 8 * t, c, power * 0.85, 0)
      }
    }
  }
  async function save(name) {
    const buf = Buffer.alloc(w * h * 3)
    for (let i = 0; i < buf.length; i++) buf[i] = Math.round(255 - 255 * exp(-data[i]))
    const image = sharp(buf, { raw: { width: w, height: h, channels: 3 } })
    for (const mobile of [false, true]) {
      const asset = name + (mobile ? '-mini' : '')
      const result = await image
        .clone()
        .resize({ width: Math.round(w * (mobile ? 0.51 : 0.9)) })
        .webp({ quality: mobile ? 81 : 85, effort: 6, smartSubsample: true })
        .toFile('public/' + asset + '.webp')
      console.log(asset, result.size)
    }
  }
  return { paint, save, star }
}
const back = sheet(2340, 1360, 995, 180, 1.15),
  front = sheet(1230, 1040, 95, 20, 1.8)
function arc(t, k, phase) {
  const theta = -0.493 + k * 0.027
  const p = sin(t),
    q = cos(t)
  const r = 547 + 14 * k + 3.1 * sin(3 * t + phase + 1.6 * k)
  const v = p * (128 - 12 * cos(1.7 * t) - 32 * k)
  return [
    509 + r * q * cos(theta) - v * sin(theta) + 0.8 * sin(9 * t + k),
    501 + r * q * sin(theta) + v * cos(theta) + 7 * sin(t * 3.1 + phase),
  ]
}
function orbit(layer, first, last, brightness) {
  for (let i = 0; i < 137; i++) {
    const fine = i < 8,
      k = i === 0 ? 0 : fine ? normal() * 0.12 : normal() * 0.69,
      phase = i === 0 ? 0 : normal() * (fine ? 0.22 : 0.42)
    const weight = i === 0 ? 0.84 : fine ? 0.094 : 0.021 * rand() ** 2 + 0.001
    const span = first + (last - first) * rand()
    for (let t = first; t < last; t += 0.00048) {
      const [x, y] = arc(t, k, phase)
      let power =
        0.44 +
        0.58 * bell((t - span) / 0.74) +
        1.4 * bell((t - 0.325) / 0.31) +
        1.1 * bell((t - 2.67) / 0.34)
      power *= weight * brightness * saturate((1.05 - abs(t / PI)) * 17)
      if (layer === front) power *= 0.81 + 1.23 * bell((t - 1.78) / 0.79)
      if (t < 0) power *= 0.36 + 0.44 * bell((t + 2.67) / 0.53)
      const colour = mix(teal, purple, saturate(0.31 + 0.55 * cos(t) + k * 0.22))
      layer.paint(x, y, fine ? mix(colour, ice, 0.27) : colour, power, 0)
      if (i === 0) {
        layer.paint(x, y, colour, power * 0.031, 3)
        layer.paint(x, y, colour, power * 0.0037, 12)
        if (rand() < 0.067) layer.paint(x, y, colour, power * 0.006, 47)
      }
    }
  }
}
orbit(back, -PI, 0.095, 1.1)
orbit(front, -0.089, PI, 1.1)
for (let i = 0; i < 7000; i++) {
  const t = (rand() * 2 - 1) * PI,
    spread = rand() ** 4 * 142
  const [x, y] = arc(t, normal() * 0.67, rand())
  const layer = t < 0 ? back : front
  const size = rand() ** 10 * 1.52 + 0.22
  const colour = rand() < 0.77 ? teal : purple
  const power = (0.065 + rand() ** 5 * 0.82) * (layer === front ? 0.51 : 0.71)
  if (size > 1) layer.star(x + normal() * spread, y + normal() * spread, colour, size, power)
  else layer.paint(x + normal() * spread, y + normal() * spread, colour, power, size)
}

function wake(u, v) {
  const x = -990 + 2330 * u
  const h = 925 - 135 * sin(4.32 * u - 0.64) - 655 * u ** 5
  const dip = 121 * sin(6.6 * u - 1.1 + 1.03 * v) - 83 * cos(u * 3.9 - 1.9 * v)
  const ripple = 9.7 * Math.sin(13 * u + v * 1.58) * Math.cos(6 * u - 3.1 * v)
  return [x, h + dip * v + ripple - 89 * v]
}
for (let i = 0; i < 510; i++) {
  const v = normal() * 0.41,
    base = rand() * 0.001 + rand() ** 8 * 0.018
  const colour = mix(azure, teal, saturate(0.2 + 0.5 * normal()))
  const focus = 0.68 + 0.123 * normal()
  for (let u = 0; u < 1; u += 0.00035) {
    const [x, y] = wake(u, v)
    const intensity =
      (0.25 + 1.4 * bell((u - focus) / 0.19) + 5.9 * bell((u - 0.92) / 0.17)) *
      saturate((y - 81) / 189) *
      saturate((1130 - y) / 234) *
      saturate(u * 8) *
      saturate(30 * (1 - u))
    back.paint(x, y, colour, base * intensity, 0)
    if (rand() < 0.025) back.paint(x, y, colour, base * intensity * 0.18, 4 + rand() * 14)
    if (rand() < 0.005)
      back.paint(
        x + normal() * 7,
        y + normal() * 15,
        teal,
        intensity * 0.67 * rand(),
        0.27 + rand() ** 4 * 0.96,
      )
  }
}
for (let i = 0; i < 3400; i++) {
  const x = 481 + normal() * 428,
    y = 475 + normal() * 370
  const power =
    (0.053 + rand() ** 2.5 * 0.73) *
    saturate((x + 420) / 640) *
    saturate(y / 195) *
    saturate((981 - y) / 174)
  const c = mix(ice, purple, rand())
  const r = 0.33 + rand() ** 12 * 1.82
  if (r > 1) back.star(x, y, c, r, power * 0.47)
  else back.paint(x, y, c, power, r)
}

for (const t of [0.524, 0.89, 2.46, 1.43, 2.85, 2.23]) {
  const [x, y] = arc(t, 0, 0)
  front.star(x, y, t < 1 ? purple : teal, 1.86, 1.7)
  front.star(x - 1, y, t < 1 ? purple : teal, 4.14, 0.42)
}
await Promise.all([back.save('sillage'), front.save('orbite')])
