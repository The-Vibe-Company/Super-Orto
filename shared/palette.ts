// The order of pigments and positions is part of the link format. Keep it
// stable even if the swatches and collections are rearranged in the UI.
export const pigments = [
  ['Coquelicot', '#ed203d'],
  ['Mandarine', '#ff6935'],
  ['Soleil', '#ffbf18'],
  ['Kiwi', '#99d22c'],
  ['Menthe', '#12c789'],
  ['Lagon', '#00cece'],
  ['Glacier', '#4ebdff'],
  ['Cobalt', '#1256fd'],
  ['Marine', '#18266d'],
  ['Iris', '#6832ee'],
  ['Lilas', '#b48bff'],
  ['Fuchsia', '#dc20a2'],
  ['Bonbon', '#ff75a1'],
  ['Perle', '#fdfbf4'],
  ['Gris lune', '#9cabc0'],
  ['Réglisse', '#222335'],
] as const

export const positions = [16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26] as const
export type Style = { finish: 'metal' | 'ceramic'; bands: number[] }

export function encode({ finish, bands }: Style) {
  if (bands.length !== positions.length || bands.some((x) => !Number.isInteger(x) || !pigments[x]))
    throw new Error('Choix incomplet.')
  return (finish === 'metal' ? 'm' : 'c') + bands.map((x) => x.toString(16)).join('')
}
export function decode(value: string | null): Style | null {
  if (!value || !/^[mc][0-9a-f]{12}$/.test(value)) return null
  return {
    finish: value[0] === 'm' ? 'metal' : 'ceramic',
    bands: [...value.slice(1)].map((ch) => parseInt(ch, 16)),
  }
}
