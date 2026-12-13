import { positions, pigments, encode, type Style } from '../../shared/palette.ts'
export { positions, pigments, encode, decode, type Style } from '../../shared/palette.ts'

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
