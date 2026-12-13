// A closed scenario with two fictional appointments, independent of all clinic records.
export type RelaySide = 'family' | 'desk'
export type Child = 0 | 1
export const children = ['Jade', 'Zoé'] as const
export const options = ['16:30', '17:30'] as const
export const relaySteps = ['asked', 'offered', 'confirmed', 'today', 'waiting', 'called'] as const
export type RelayStep = (typeof relaySteps)[number]
export type RelayScene = {
  child: Child
  visits: [RelayStep, RelayStep]
  slot: 0 | 1
}

export function startScene(): RelayScene {
  return { child: 0, visits: ['asked', 'offered'], slot: 0 }
}

export const relayActions = [
  'jade',
  'zoe',
  'confirm',
  'early',
  'late',
  'advance',
  'arrive',
  'call',
  'restart',
] as const
export type RelayAction = (typeof relayActions)[number]
export type RelayMove = (action: RelayAction) => void

// Each action has the same preconditions whether the demonstration runs on one screen or two.
export function nextScene(
  scene: RelayScene,
  action: RelayAction,
  side: RelaySide | 'both',
): RelayScene | undefined {
  if (action === 'restart') return side === 'family' ? undefined : startScene()
  if (action === 'jade' || action === 'zoe') return { ...scene, child: action === 'jade' ? 0 : 1 }
  const { child, visits } = scene
  const next = { ...scene, visits: [...visits] as [RelayStep, RelayStep] }
  const state = visits[child]
  if (side !== 'desk') {
    if (action === 'arrive' && state === 'today') next.visits[child] = 'waiting'
    if (action === 'confirm' && state === 'asked') next.visits[child] = 'confirmed'
    if ((action === 'early' || action === 'late') && state === 'offered') {
      next.slot = action === 'early' ? 0 : 1
      next.visits[child] = 'confirmed'
    }
  }
  if (side !== 'family') {
    if (action === 'advance' && state === 'confirmed') next.visits[child] = 'today'
    if (action === 'call' && state === 'waiting') next.visits[child] = 'called'
  }
  return state !== next.visits[child] ? next : undefined
}
// Keys never form part of a public scene. Each screen keeps only its own handle.
export type RelayView = { scene: RelayScene; revision: number; paired: boolean; remaining: number }
export type RelayConnection = { key: string; view: RelayView }
export type RelayInvitation = RelayConnection & { code: string }
export type RelayResponse = { view: RelayView; accepted: boolean }
