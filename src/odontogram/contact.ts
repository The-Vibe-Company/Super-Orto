import { Float32BufferAttribute, Mesh, Vector3, type Group } from 'three'

// The geometry is fixed. Estimate the light lost near neighbours just once,
// before mounting the two hinges. No shadow map and no per-frame rays.
export function contactLight(arch: Group) {
  const volumes = arch.children.flatMap((m) => {
    if (!m.userData.profile) return []
    const { width, height, depth } = m.userData.profile
    const a = m.rotation.y
    return [{ m, c: Math.cos(a), s: Math.sin(a), w: 1.98 / width, d: 2 / depth, h: 1 / height }]
  })
  const pos = new Vector3()
  for (const m of arch.children) {
    if (!(m instanceof Mesh)) continue
    m.updateMatrix()
    const attr = m.geometry.getAttribute('position')
    const values = new Float32Array(attr.count)
    const tooth = !!m.userData.tooth
    for (let i = 0; i < attr.count; i++) {
      pos.fromBufferAttribute(attr, i).applyMatrix4(m.matrix)
      let brightness = 1
      for (const volume of volumes) {
        if (m === volume.m) continue
        const dx = pos.x - volume.m.position.x,
          dz = pos.z - volume.m.position.z
        if (dx * dx + dz * dz > 126) continue
        const x = (dx * volume.c - dz * volume.s) * volume.w,
          z = (dx * volume.s + dz * volume.c) * volume.d
        const y = pos.y * volume.h
        const distance = x * x + z * z + (tooth ? (y - 0.52) ** 2 * 1.35 : (y - 0.11) ** 2 * 2.9)
        const proximity = Math.max(0, 1.66 - distance) / 0.78
        brightness *= 1 - (tooth ? 0.48 : 0.76) * Math.min(1, proximity * proximity)
      }
      if (tooth) {
        // Deepen the recesses of the hand-modelled top rings.
        const ring = Math.floor(i / 40)
        if (ring > 8 && m.userData.tooth % 10 >= 4) {
          const t = attr.getY(i) / m.userData.profile.height
          brightness *= 1 - Math.min(0.31, Math.max(0, 0.847 - t) * 1.57)
        }
      }
      values[i] = Math.max(0.15, brightness)
    }
    m.geometry.setAttribute('contact', new Float32BufferAttribute(values, 1))
  }
}
