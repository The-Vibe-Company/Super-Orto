// Tileable maple grain. Deterministic value noise with long fibres, short pores
// and knots. This is the desk in the browser, outside the mobile objects.
import sharp from 'sharp'
let state = 846273
const rnd = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
const grid = Float32Array.from({ length: 1 << 20 }, () => rnd() - 0.5)
const ease = (q) => q * q * (3 - 2 * q)
const at = (i, j) => grid[(i * 163 + j * 3853) & (grid.length - 1)]
const lerp = (a, b, k) => a + (b - a) * k
function noise(u, v, w, h) {
  u *= w
  v *= h
  const i = Math.floor(u),
    j = Math.floor(v),
    a = ease(u - i),
    b = ease(v - j)
  const x = ((i % w) + w) % w,
    y = ((j % h) + h) % h,
    xx = (x + 1) % w,
    yy = (y + 1) % h
  return lerp(lerp(at(x, y), at(xx, y), a), lerp(at(x, yy), at(xx, yy), a), b)
}
const width = 1024,
  height = 768
const pixels = Buffer.alloc(width * height)
for (let i = 0; i < height; i++)
  for (let j = 0; j < width; j++) {
    const x = j / width,
      y = i / height
    const bend = noise(x, y, 3, 7) * 0.033 + noise(x, y, 6, 14) * 0.005
    const t = y + bend + Math.sin(2 * Math.PI * x) * 0.0046 + noise(x, y, 17, 5) * 0.00057
    const grain = 83 * t + 2.67 * noise(x, t, 3, 22)
    const fibre = Math.max(0, Math.sin(grain * 2 * Math.PI))
    const rough = noise(x, t, 36, 1100)
    const pores = noise(x, t, 80, 900)
    const q =
      139 +
      52 * noise(x, t, 2, 14) +
      29 * noise(x, t, 7, 143) +
      47 * noise(x, t, 5, 442) +
      67 * rough +
      32 * (rnd() - 0.5) -
      Math.pow(fibre, 3) * 41 * (noise(x, t, 7, 67) + 0.6) -
      48 * Math.max(0, pores * 3 - 0.51) ** 2
    pixels[i * width + j] = Math.min(255, Math.max(0, Math.round(q)))
  }
await sharp(pixels, { raw: { width, height, channels: 1 } })
  .webp({ quality: 67 })
  .toFile('public/maquette/erable.webp')
