/** Centres of the distal ends of this particular illustrative sculpture. */
export function rootEnds(positions: Float32Array) {
  const centres = [
      [0, 0, 0],
      [0, 0, 0],
    ],
    count = [0, 0]
  for (let i = 0; i < positions.length; i += 3) {
    if (positions[i + 1] >= -1.05) continue
    const branch = positions[i] < 0 ? 0 : 1
    count[branch]++
    for (let k = 0; k < 3; k++) centres[branch][k] += positions[i + k]
  }
  return centres.map((p, i) => p.map((n) => n / Math.max(1, count[i])))
}

// Use the projection of surface.vert, including perspective and the current
// zoom. The leftmost tip feeds the left strand even after a half turn.
export function launchPoints(
  centres: number[][],
  matrix: number[],
  width: number,
  zoom: number,
  sections?: { frames: Float32Array; spacing: number },
) {
  return centres
    .map(([x, y, z]) => {
      function row(i: number) {
        if (!sections) return matrix[i] * x + matrix[i + 3] * y + matrix[i + 6] * z
        const { frames, spacing } = sections
        const k = 16 * (5 + Math.round(y / spacing)) + i
        return frames[k] * x + frames[k + 4] * y + frames[k + 8] * z + frames[k + 12]
      }
      const zoomFactor = (width * zoom * 1.965) / (6.8 - row(2))
      return [zoomFactor * row(0), -zoomFactor * row(1)]
    })
    .sort((a, b) => a[0] - b[0])
}
