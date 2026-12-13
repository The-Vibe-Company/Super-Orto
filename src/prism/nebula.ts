// A seeded logarithmic spiral with two arms and an uneven disk of dust.
// Compute the six octaves once per column, then sample the height profile.
// Store emission in square-root RGB and absorption in alpha for RGBA8.
export function universe(res = 160, depth = 32) {
  const size = res * res,
    gas = new Uint8Array(size * depth * 4)
  let seed = 59423
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const tiles = Float32Array.from({ length: 65536 }, () => rand() - 0.5)
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j
    const a = 256 * (j & 255),
      b = 256 * ((j + 1) & 255),
      l = i & 255,
      r = (i + 1) & 255
    const t = u * u * (3 - 2 * u),
      s = v * v * (3 - 2 * v)
    return (
      (tiles[a + l] * (1 - t) + tiles[a + r] * t) * (1 - s) +
      s * (tiles[b + l] * (1 - t) + tiles[b + r] * t)
    )
  }
  function clouds(x: number, y: number) {
    let v = 0,
      amplitude = 0.71
    for (let i = 0; i < 6; i++) {
      v += noise(x, y) * amplitude
      amplitude *= 0.57
      const t = 1.81 * x - 1.024 * y
      y = 1.024 * x + 1.81 * y + 27.1
      x = t + 104.11
    }
    return v
  }
  const sq = (x: number) => x * x,
    sat = (x: number) => Math.max(0, Math.min(1, x))
  const encode = (v: number) => Math.round(255 * Math.sqrt(sat(v * 0.27)))
  for (let i = 0; i < size; i++) {
    const x = (((i % res) + 0.5) * 2) / res - 1,
      y = ((Math.floor(i / res) + 0.5) * 2) / res - 1,
      r = Math.sqrt(x * x + y * y),
      angle = Math.atan2(y, x),
      f = clouds(5 * x + 5, 5 * y - 17),
      g = clouds(17 * x + 1, 19 * y - 22),
      spin = angle + 4.1 * Math.log(0.25 + r) + 0.26 * f + 0.16 * g,
      branch = Math.sin(spin) + 0.29 * Math.sin(3 * spin + r * 12 + 4.25 * f),
      plume = Math.exp(-sq(3.65 * (branch + 0.34 * g))),
      cloud = Math.exp(-sq(1.43 * branch)),
      k = Math.exp(-1.92 * r) * sat((0.97 - r) * 6),
      detail = 0.13 + sat(0.35 + 1.7 * f + 0.92 * g + rand() * 0.36),
      gasDensity = (0.026 + cloud * 0.47 + plume * 1.1) * k * detail,
      nebula = sat(0.64 - 0.64 * r + f * 0.75 - 0.49 * g),
      disk = 1.13 * Math.exp(-sq(r * 6.9)) + 2.15 * Math.exp(-sq(r * 25.1)),
      band = 0.095 * Math.exp(-sq(r * 3.3)),
      opacity = sat(0.85 + f + 0.8 * g) * Math.exp(-sq(4.35 * (branch + 0.51 + 0.31 * g))) * k,
      lc = 2.4 * nebula * nebula,
      rc = 1.56 - 0.55 * nebula
    const offset = 0.055 * f + 0.019 * g + 0.019 * Math.cos(spin * 2 + 2.6 * f) * r
    for (let layer = 0; layer < depth; layer++) {
      const z = ((layer + 0.5) * 0.64) / depth - 0.32
      const diff = z - offset
      const power = gasDensity * Math.exp(-sq(diff * 16)) * (0.58 + 0.93 * rand())
      const halo = disk * Math.exp(-sq(z * 12.98)) + band * Math.exp(-sq(z * 8.6))
      const q = 4 * (i + layer * size)
      gas[q] = encode(halo * 1.5 + power * (0.23 + lc))
      gas[q + 1] = encode(
        halo * (0.32 + 0.67 * Math.exp(-sq(20 * r))) + power * (0.195 + 0.27 * rc + 0.1 * g),
      )
      gas[q + 2] = encode(halo * (0.19 + 0.44 * Math.exp(-sq(32 * r))) + power * (0.53 + rc))
      gas[q + 3] = 255 * sat(Math.exp(-sq(diff * 24.4)) * opacity * (1 + rand()))
    }
  }
  return { gas, res, depth }
}
