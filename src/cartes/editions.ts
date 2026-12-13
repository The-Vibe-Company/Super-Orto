import type { Edition } from '../../shared/invitation'
import { finishes, materials } from '../../shared/crystal'

export type Purpose =
  { kind: 'demo' } | { kind: 'practice'; label: string; slug: string; expiry: string | null }
export type Paper = {
  ink: string
  inkSoft: string
  paper: string
  shadow: string
  base: string
  edge: string
  glow: string
  foil: [string, string, string]
  room: string
}
export const papers: Record<Edition, Paper> = {
  cristal: {
    ink: '#fafcff',
    inkSoft: '#c1d9ff',
    paper: '#111e4e',
    shadow: '#06102d',
    base: '#142664',
    edge: '#1a46cc',
    glow: '#39baff',
    foil: ['#aefcff', '#9ecfff', '#e7b5ff'],
    room: '#346dff',
  },
  nacre: {
    ink: '#172140',
    inkSoft: '#464579',
    paper: '#f4f3ff',
    shadow: '#e2e8ff',
    base: '#dde7ff',
    edge: '#c7b1ee',
    glow: '#6aaeff',
    foil: ['#12678c', '#484db0', '#b34f92'],
    room: '#a9a8ff',
  },
  empreinte: {
    ink: '#f1fffb',
    inkSoft: '#adf4e3',
    paper: '#02303b',
    shadow: '#031e26',
    base: '#003f50',
    edge: '#077972',
    glow: '#2debd9',
    foil: ['#83fff4', '#72e9ee', '#e1ff9f'],
    room: '#0ebdb9',
  },
  nebuleuse: {
    ink: '#fffbfe',
    inkSoft: '#ffe1fb',
    paper: '#261137',
    shadow: '#170d31',
    base: '#411753',
    edge: '#a92e87',
    glow: '#f074df',
    foil: ['#83efff', '#ceb9ff', '#ffbf9e'],
    room: '#d747e3',
  },
}

export function printInfo(edition: Edition, purpose: Purpose, origin: string) {
  const index = finishes.indexOf(edition)
  const isDemo = purpose.kind === 'demo'
  return {
    edition,
    paper: papers[edition],
    index,
    name: materials[index],
    issue: String(index + 1).padStart(2, '0'),
    link: isDemo
      ? origin + '/demo'
      : origin + '/rdv/' + encodeURIComponent(purpose.slug) + '?matiere=' + edition,
    practice: isDemo ? null : purpose.label.trim().replace(/\s+/g, ' '),
    expiry: isDemo ? null : purpose.expiry,
  }
}
export type PrintInfo = ReturnType<typeof printInfo>
