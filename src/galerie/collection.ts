export const collection = [
  {
    key: 'cabinet',
    label: 'Le cabinet',
    title: ['Le cabinet', 'miniature.'],
    caption: 'Explorez les quatre pièces du Cabinet Azur, du hall au laboratoire.',
    action: ['Passer au soir', 'Passer au jour'],
    option: 'soir',
    visit: 'Entrer dans le cabinet',
    paths: ['/cabinet-3d', '/cabinet-3d?heure=soir'],
    tints: [
      [0.12, 0.52, 1],
      [0.49, 0.33, 1],
    ],
  },
  {
    key: 'couleurs',
    label: 'Les élastiques',
    title: ['Un sourire', 'en couleurs.'],
    caption: 'Choisissez la couleur de chaque élastique et emportez votre palette.',
    action: ['Séparer les pièces', 'Réunir les pièces'],
    option: 'eclate',
    visit: 'Ouvrir l’atelier',
    paths: ['/couleurs', '/couleurs'],
    tints: [
      [0.8, 0.26, 0.88],
      [0.34, 0.32, 1],
    ],
  },
  {
    key: 'aligneur',
    label: 'L’aligneur',
    title: ['L’aligneur', 'transparent.'],
    caption: 'Faites glisser une gouttière translucide sur une arcade fictive.',
    action: ['Poser l’aligneur', 'Écarter l’aligneur'],
    option: 'pose',
    visit: 'Essayer le curseur',
    paths: ['/#imagerie', '/#imagerie'],
    tints: [
      [0.0, 0.76, 0.83],
      [0.11, 0.58, 1],
    ],
  },
  {
    key: 'schema',
    label: 'Le schéma',
    title: ['Le schéma', 'en relief.'],
    caption: 'Posez des repères sur les deux arcades. Modifiez ou effacez votre sélection.',
    action: ['Ouvrir les arcades', 'Rapprocher les arcades'],
    option: 'ouvert',
    visit: 'Essayer le schéma',
    paths: ['/#schema-3d', '/#schema-3d'],
    tints: [
      [0.27, 0.33, 1],
      [0.76, 0.32, 0.88],
    ],
  },
  {
    key: 'particules',
    label: 'La lumière',
    title: ['De la dent', 'au sourire.'],
    caption: 'Donnez forme à des milliers de points lumineux et choisissez votre angle de vue.',
    action: ['Dessiner le sourire', 'Reformer la dent'],
    option: 'sourire',
    visit: 'Lancer l’immersion',
    paths: ['/immersion', '/immersion?vue=2000.0.0.0.0'],
    tints: [
      [0.31, 0.39, 1],
      [0.04, 0.63, 1],
    ],
  },
] as const
export type Exhibit = (typeof collection)[number]
export type Kind = Exhibit['key']
export type Choice = { at: number; other: boolean }
export function selection(raw: string): Choice {
  const args = new URLSearchParams(raw)
  const at = collection.findIndex((subject) => subject.key === args.get('objet'))
  if (at < 0) return { at: 0, other: false }
  return { at, other: args.get('vue') === collection[at].option }
}
export function pathFor(choice: Choice) {
  const show = collection[choice.at]
  return '/galerie?objet=' + show.key + (choice.other ? '&vue=' + show.option : '')
}
// Only our own canonical, public exhibit links can be used as a return route.
export function backToGallery(state: unknown) {
  if (!state || typeof state !== 'object' || !('gallery' in state)) return
  const raw = state.gallery
  if (typeof raw !== 'string' || !raw.startsWith('/galerie?') || raw.length > 64) return
  const link = pathFor(selection(raw.slice('/galerie'.length)))
  return link === raw ? link : undefined
}
export function alternateView(gallery: string | undefined, key: Kind) {
  return gallery === pathFor({ at: collection.findIndex((item) => item.key === key), other: true })
}
export const stillFor = (key: Kind, other: boolean, miniature = false) =>
  '/galerie/' + key + (other ? '-bis' : '') + (miniature ? '-mini' : '') + '.webp'
const total = collection.length
export function wrap(index: number) {
  return ((index % total) + total) % total
}
export function distance(from: number, to: number) {
  return wrap(to - from + total / 2) - total / 2
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export function layout(w: number, h: number, pixelRatio = 1) {
  const r = Math.max(1, Math.min(w * 0.377, h * 0.407, w * 0.5 - 54 * pixelRatio))
  const arrow = clamp(w * 0.039, 43 * pixelRatio, 64 * pixelRatio)
  const minGap = Math.max(r * 1.73, r * 1.462 + arrow + 11 * pixelRatio)
  const gap = clamp(w * 0.338, minGap, 560 * pixelRatio)
  // The secondary orb has 46% of the central orb's radius. Leave the
  // arrow halfway between their silhouettes, in CSS and drawing pixels.
  const shift = Math.min((gap + r * 0.539) / 2, w * 0.5 - arrow / 2 - 5 * pixelRatio)
  return { r, gap, shift, cy: h * 0.476, cx: w / 2 }
}
// The five centres travel on a ring. The back is hidden by the horizon.
export function orbit(view: ReturnType<typeof layout>, amount: number) {
  const phase = (2 * Math.PI * amount) / total
  const depth = 1 - Math.cos(phase)
  const size = 1 / (1 + depth * 1.69)
  const reach = (view.gap * Math.sin(phase)) / Math.sin((2 * Math.PI) / total)
  const disappear = clamp((Math.abs(amount) - 1.04) / 0.41, 0, 1)
  return {
    x: view.cx + reach * (0.807 + 0.42 * size),
    y: view.cy - 0.205 * view.r * (1 - size),
    r: view.r * size,
    opacity: 1 - disappear * disappear * (3 - 2 * disappear),
    depth,
    size,
  }
}
