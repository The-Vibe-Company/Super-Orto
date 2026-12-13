// Bake both palettes into conventional UV maps. The camera, shiny surfaces and
// reflections are left to the viewer. Furniture gets its original bounced light.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const [work, layer] = process.argv.slice(2)
const clamp = (x) => Math.max(0, Math.min(x, 1))
const mix = (a, b, t) => a + (b - a) * t
const ease = (t) => t * t * (3 - 2 * t)
const step = (a, b, t) => ease(clamp((t - a) / (b - a)))
const fract = (t) => t - Math.floor(t)
function hash(x, y) {
  let a = fract(0.1031 * x),
    b = fract(0.103 * y),
    c = fract(0.0973 * x)
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33)
  return fract((a + b + 2 * d) * (c + d))
}
function noise(x, y) {
  const u = Math.floor(x),
    v = Math.floor(y),
    r = ease(x - u),
    s = ease(y - v)
  return mix(mix(hash(u, v), hash(u + 1, v), r), mix(hash(u, v + 1), hash(u + 1, v + 1), r), s)
}
function srgb(linear) {
  const x = Math.max(0.0005, linear)
  return Math.round(255 * clamp((x / (1 + Math.max(0, x - 0.72) * 0.89)) ** 0.455))
}
const variants = ['jour', 'soir']
function newMaps(width, height) {
  const maps = variants.map(() => Buffer.alloc(3 * width * height, 98))
  async function save() {
    for (const [v, file] of variants.entries()) {
      const name = join(work, file + '-' + layer + '.jpg')
      const result = await sharp(maps[v], { raw: { width, height, channels: 3 } })
        .jpeg({ quality: 95, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toFile(name)
      console.log(layer, file, Math.round(result.size / 1024), 'KiB')
    }
  }
  return { maps, save }
}
function read(name, T) {
  const bytes = readFileSync(join(work, name + '.bin'))
  return new T(bytes.buffer, bytes.byteOffset, bytes.byteLength / T.BYTES_PER_ELEMENT)
}

async function atlas() {
  const size = layer === 'lamps' ? 1024 : 2048
  const p = read('light', Float32Array),
    tri = read('index', Uint32Array)
  const { maps, save } = newMaps(size, size)
  const distance = new Float32Array(size * size).fill(17)
  const linear = new Float32Array(p.length)
  for (let k = 0; k < p.length; k += 15) {
    p[k] = p[k] * size - 0.5
    p[k + 1] = p[k + 1] * size - 0.5
    for (let j = 8; j <= 13; j++) linear[k + j] = p[k + j] ** 2
  }
  // Rasterize chart interiors, then the closest point on an edge in the padding.
  // This includes narrow triangles whose area is less than one pixel.
  for (let f = 0; f < tri.length; f += 3) {
    const a = tri[f] * 15,
      b = tri[f + 1] * 15,
      c = tri[f + 2] * 15
    const ax = p[a],
      ay = p[a + 1],
      bx = p[b],
      by = p[b + 1],
      cx = p[c],
      cy = p[c + 1]
    const abx = bx - ax,
      aby = by - ay,
      acx = cx - ax,
      acy = cy - ay,
      bcx = cx - bx,
      bcy = cy - by
    const det = abx * acy - aby * acx
    if (Math.abs(det) < 1e-8) continue
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 4)),
      x1 = Math.min(size - 1, Math.floor(Math.max(ax, bx, cx) + 4))
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 4)),
      y1 = Math.min(size - 1, Math.floor(Math.max(ay, by, cy) + 4))
    const ia = 1 / (abx * abx + aby * aby),
      ib = 1 / (acx * acx + acy * acy),
      ic = 1 / (bcx * bcx + bcy * bcy)
    const type = p[a + 14]
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const n = y * size + x
        if (distance[n] === 0) continue
        const u = x - ax,
          v = y - ay
        let g = (u * acy - v * acx) / det,
          h = (abx * v - aby * u) / det
        let d = 0
        if (g < 0 || h < 0 || g + h > 1) {
          const l = clamp((u * abx + v * aby) * ia)
          const m = clamp((u * acx + v * acy) * ib)
          const o = clamp(((x - bx) * bcx + (y - by) * bcy) * ic)
          d = (u - l * abx) ** 2 + (v - l * aby) ** 2
          g = l
          h = 0
          const dm = (u - m * acx) ** 2 + (v - m * acy) ** 2,
            do2 = (x - bx - o * bcx) ** 2 + (y - by - o * bcy) ** 2
          if (dm < d) {
            d = dm
            g = 0
            h = m
          }
          if (do2 < d) {
            d = do2
            h = o
            g = 1 - o
          }
        }
        if (d >= distance[n]) continue
        distance[n] = d
        const w = 1 - g - h
        let tint = 1
        if (type === 6 || type === 7 || type === 14) {
          const wx = p[a + 2] * w + p[b + 2] * g + p[c + 2] * h
          const wy = p[a + 3] * w + p[b + 3] * g + p[c + 3] * h
          const wz = p[a + 4] * w + p[b + 4] * g + p[c + 4] * h
          const s = Math.abs(p[a + 5]) > 0.7 ? wz : wx,
            t = Math.abs(p[a + 6]) > 0.7 ? wz : wy
          tint =
            type === 6
              ? 0.95 + 0.1 * noise(s * 42 + noise(s * 2, t * 3), t * 1.6)
              : type === 7
                ? 0.928 + 0.144 * hash(x, y)
                : 0.98 + 0.04 * hash(x, y)
        } else if (type === 13) tint = 1.17
        for (let j = 0; j < 6; j++) {
          const k = 8 + j
          maps[j < 3 ? 0 : 1][n * 3 + (j % 3)] = srgb(
            (w * linear[a + k] + g * linear[b + k] + h * linear[c + k]) * tint,
          )
        }
      }
  }
  await save()
}

if (layer !== 'sea') await atlas()
else await horizon()
// A fixed view of the same bay. AR has no access to the page's view-dependent GLSL.
async function horizon() {
  const width = 2048,
    height = 512
  const { maps, save } = newMaps(width, height)
  const band = (x, r) => Math.exp(-((x / r) ** 2))
  const paint = (start, end, t) => start.map((c, k) => mix(c, end[k], t))
  const gold = [1, 0.51, 0.21]
  for (let x = 0; x < width; x++) {
    const az = ((x + 0.5) / width) * 16 - 6,
      dx = az - 2.95,
      s = az - 2.851
    const mountain = 0.176 * noise(az * 1.47, 0.73) + 0.061 * Math.sin(az * 2.83) + 0.013
    const ridge = 0.068 * noise(az * 4.6, 0.24) + 0.052 * Math.sin(az * 2.14) + 0.006
    const town = step(0.53, 0.782, noise(az * 132, 0))
    for (let y = 0; y < height; y++) {
      const h = 2.1 - ((y + 0.5) / height) * 3.2,
        shore = clamp(-h * 1.65),
        rise = step(-0.05, 1.387, h)
      const ripple = noise(az * 14, h * 232) * 0.73 + noise(az * 5, h * 166) * 0.27,
        fy = h + 0.326
      const ray = band(dx, 0.077 + shore * 0.41) * step(0.343, 0.716, ripple)
      const far = step(-0.001, 0.008, h) * step(-0.009, 0.006, mountain - h),
        near = step(-0.016, 0.005, h) * step(-0.009, 0.006, ridge - h)
      const sail =
        (Math.abs(fy + 0.024) < 0.019 && Math.abs(s) < 0.13) ||
        (fy >= 0 && ((s < 0 && s > -0.098 + fy * 0.43) || (s > 0.009 && s < 0.076 - fy * 0.49)))
      for (let v = 0; v <= 1; v++) {
        const sea = v
          ? paint([0.189, 0.111, 0.276], [0.016, 0.052, 0.177], shore)
          : paint([0.028, 0.39, 0.69], [0.032, 0.548, 0.731], shore)
        const sky = v
          ? paint([1.52, 0.46, 0.212], [0.033, 0.047, 0.206], rise)
          : paint([1, 0.948, 0.791], [0.05, 0.4, 1.04], rise)
        const sun = Math.hypot(dx, h - 0.218)
        for (let j = 0; j < 3; j++) {
          sea[j] +=
            (0.023 + 0.61 * ripple ** 5) * [0.44, 0.8, 0.93][j] * (1 - 0.72 * v) + v * gold[j] * ray
          if (v)
            sky[j] +=
              [0.52, 0.177, 0.053][j] * band(sun, 0.408) +
              [1.3, 1.23, 0.787][j] * (1 - step(0.093, 0.104, sun))
          let c = mix(sea[j], sky[j], step(-0.01, 0.01, h))
          c = mix(c, (v ? [0.29, 0.169, 0.301] : [0.226, 0.495, 0.697])[j], far)
          c = mix(c, (v ? [0.077, 0.086, 0.2] : [0.078, 0.337, 0.465])[j], near)
          c += near * band(h - 0.027, 0.014) * town * gold[j] * v
          if (sail) c = (v ? [1, 0.74, 0.56] : [0.98, 0.982, 0.973])[j]
          maps[v][(y * width + x) * 3 + j] = srgb(c)
        }
      }
    }
  }
  await save()
}
