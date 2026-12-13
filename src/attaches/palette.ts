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
function repeat(...values: number[]) {
  return positions.map((_, i) => values[i % values.length])
}
export const collections = [
  { title: 'Aurore', bands: [4, 5, 5, 6, 6, 7, 9, 10, 11, 12, 12, 1] },
  { title: 'Riviera', bands: repeat(5, 7) },
  { title: 'Sorbet', bands: repeat(10, 12, 1, 2, 12, 10) },
  { title: 'Disco', bands: repeat(0, 1, 2, 4, 7, 9) },
  { title: 'Nacré', bands: repeat(13) },
  { title: 'Minuit', bands: repeat(8, 15, 8, 7, 9, 8) },
]
export function initialStyle(): Style {
  return { finish: 'metal', bands: [...collections[0].bands] }
}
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
export const linkFor = (style: Style) => '/couleurs?style=' + encode(style)
export function collectionOf({ bands }: Style) {
  return collections.findIndex((c) => c.bands.every((value, i) => value === bands[i]))
}
export type Brush = 'all' | 'odd' | 'even' | 'one'
export function apply(style: Style, pigment: number, brush: Brush, position: number): Style {
  return {
    ...style,
    bands: style.bands.map((v, i) =>
      brush === 'all' || (brush === 'one' ? i === position : i % 2 === (brush === 'odd' ? 0 : 1))
        ? pigment
        : v,
    ),
  }
}
export function mix(style: Style, random = Math.random): Style {
  const count = 2 + Math.floor(random() * 3)
  const pool = Array.from({ length: pigments.length }, (_, i) => i)
  const sample = Array.from(
    { length: count },
    () => pool.splice(Math.floor(random() * pool.length), 1)[0],
  )
  if (sample[0] === style.bands[0]) sample.reverse()
  const bands = repeat(...sample)
  if (random() > 0.56) bands.splice(6, 6, ...bands.slice(0, 6).reverse())
  return { ...style, bands }
}
