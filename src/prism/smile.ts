// Same grid pitch as the molar with the unused air above, below and
// behind these two shallow arcs removed before uploading the field.
export const signatureVolume = [90, 64, 20] as const
export const signaturePose = { angles: { x: 0.16, y: -0.39, z: -0.28 }, zoom: 1.415 }

// The two rounded arcs of the Super Orto signature, in the same space as the tooth.
export function smile(x: number, y: number, z: number) {
  const tube = (radius: number, height: number) => {
    const side = Math.sqrt(x * x + Math.min(y - height, 0) ** 2) - radius
    const rise = Math.max(y - height, 0)
    return Math.sqrt(side * side + z * z + rise * rise) - 0.143
  }
  return Math.min(tube(0.925, 0.416), tube(0.476, 0.56))
}
