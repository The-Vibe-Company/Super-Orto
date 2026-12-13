import { stride, type Part } from './projection.ts'

export function frame(width: number, height: number) {
  const count = width * height
  return {
    width,
    height,
    pixels: new Uint8ClampedArray(count * 4),
    depth: new Float32Array(count),
    coat: undefined as Uint8ClampedArray | undefined,
  }
}
type Target = ReturnType<typeof frame>

// Each scene uses an orthographic camera, so depth and colours interpolate
// linearly in the image. Use pixel centres, including at the frame edges.
function paint({ vertices: v, indices, wire, glass }: Part, target: Target, thickness: number) {
  const { width: w, height: h, depth } = target
  const pixels = glass ? (target.coat ??= new Uint8ClampedArray(w * h * 4)) : target.pixels
  const count = indices?.length ?? v.length / stride
  for (let i = 0; i < count; i += 3) {
    const a = indices ? indices[i] * stride : i * stride
    const b = indices ? indices[i + 1] * stride : a + stride
    const c = indices ? indices[i + 2] * stride : b + stride
    if (glass && v[a + 7] < 0 && v[b + 7] < 0 && v[c + 7] < 0) continue
    const ax = v[a] * w - 0.5,
      bx = v[b] * w - 0.5,
      cx = v[c] * w - 0.5
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx)))
    const x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)))
    if (x1 < x0) continue
    const ay = v[a + 1] * h - 0.5,
      by = v[b + 1] * h - 0.5,
      cy = v[c + 1] * h - 0.5
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy)))
    const y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)))
    if (y1 < y0) continue
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(area) < 1e-8) continue
    const du = (cy - ay) / area,
      dv = (ay - by) / area
    const gu = (ax - cx) / area,
      gv = (bx - ax) / area
    const au = wire ? thickness * Math.sqrt(du * du + gu * gu) : 0
    const av = wire ? thickness * Math.sqrt(dv * dv + gv * gv) : 0
    const aw = wire ? thickness * Math.sqrt((du + dv) ** 2 + (gu + gv) ** 2) : 0
    const u0 = du * (x0 - ax),
      v0 = dv * (x0 - ax)
    for (let y = y0; y <= y1; y++) {
      let beta = u0 + (y - ay) * gu
      let gamma = v0 + (y - ay) * gv
      let p = y * w + x0
      for (let x = x0; x <= x1; x++, p++, beta += du, gamma += dv) {
        const alpha = 1 - beta - gamma
        if (alpha < -0.000001 || beta < -0.000001 || gamma < -0.000001) continue
        if (wire && beta > au && gamma > av && alpha > aw) continue
        const z = alpha * v[a + 2] + beta * v[b + 2] + gamma * v[c + 2]
        if (z < -1 || z > 1 || z >= depth[p]) continue
        if (glass && alpha * v[a + 7] + beta * v[b + 7] + gamma * v[c + 7] < 0) continue
        depth[p] = z
        const at = p * 4
        pixels[at] = alpha * v[a + 3] + beta * v[b + 3] + gamma * v[c + 3]
        pixels[at + 1] = alpha * v[a + 4] + beta * v[b + 4] + gamma * v[c + 4]
        pixels[at + 2] = alpha * v[a + 5] + beta * v[b + 5] + gamma * v[c + 5]
        pixels[at + 3] = glass ? 255 * (alpha * v[a + 6] + beta * v[b + 6] + gamma * v[c + 6]) : 255
      }
    }
  }
}

export function raster(parts: Part[], target: Target, background?: number, density = 1) {
  const { pixels, depth } = target
  depth.fill(Infinity)
  if (background === undefined) pixels.fill(0)
  else
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = background >> 16
      pixels[i + 1] = (background >> 8) & 255
      pixels[i + 2] = background & 255
      pixels[i + 3] = 255
    }
  // Blend the closest glass surface once. A surface occluded by an opaque
  // tooth must never show through the tooth, even when the tray is moving.
  const transparent = parts.some((part) => part.glass)
  if (transparent) target.coat?.fill(0)
  for (const part of parts) paint(part, target, Math.max(0.5, density * 0.5))
  const layer = target.coat
  if (layer && transparent)
    for (let i = 0; i < layer.length; i += 4) {
      if (!layer[i + 3]) continue
      const t = pixels[i + 3] ? layer[i + 3] / 255 : 1
      pixels[i] += (layer[i] - pixels[i]) * t
      pixels[i + 1] += (layer[i + 1] - pixels[i + 1]) * t
      pixels[i + 2] += (layer[i + 2] - pixels[i + 2]) * t
      if (!pixels[i + 3]) pixels[i + 3] = layer[i + 3]
    }
  return target
}
