import type { RelayScene } from '../../shared/relay'

// Firefox can keep :focus-visible off when Enter follows a pointer click.
// The click itself tells us how the button was activated. The two tabs keep focus.
export function relayFocus({ target, detail }: { target: EventTarget; detail: number }) {
  if (!(target instanceof Element) || !target.closest('.relay-desk button,.relay-paper button'))
    return undefined
  return detail === 0
}

// Draw only on a change of state. Both anchors are read from the current layout,
// including the screen's projected tilt and the stacked view on a narrow phone.
export function exchange(article: HTMLElement, previous: RelayScene, scene: RelayScene) {
  const phase = scene.visits[scene.child]
  if (
    previous.child !== scene.child ||
    previous.visits[scene.child] === phase ||
    phase === 'asked' ||
    phase === 'offered'
  )
    return
  const path = article.querySelector<SVGPathElement>('.relay-spark path')!
  path.getAnimations().forEach((a) => a.cancel())
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const { left, top } = article.getBoundingClientRect()
  const desk = article.querySelector('.relay-desk')!.getBoundingClientRect()
  const glass = article.querySelector('.hand-display')!.getBoundingClientRect()
  const stacked = desk.top >= glass.bottom - 15
  const from = stacked
    ? [desk.x + desk.width * 0.5 - left, desk.y - top]
    : [desk.right - left, desk.y + desk.height * 0.5 - top]
  const to = stacked
    ? [glass.x + glass.width * 0.5 - left, glass.bottom - glass.height * 0.15 - top]
    : [glass.left + glass.width * 0.25 - left, glass.y + glass.height * 0.62 - top]
  if (phase === 'confirmed' || phase === 'waiting')
    [from[0], from[1], to[0], to[1]] = [to[0], to[1], from[0], from[1]]
  const mx = (from[0] + to[0]) * 0.5
  const arc = stacked ? -2 : -32
  path.setAttribute(
    'd',
    'M' + from.join(' ') + ' C ' + [mx, from[1] + arc, mx, to[1] + arc, ...to].join(' '),
  )
  path.animate(
    [
      { strokeDashoffset: '.42', opacity: 0 },
      { strokeDashoffset: '0', opacity: 1, offset: 0.21 },
      { strokeDashoffset: '-.92', opacity: 1, offset: 0.68 },
      { strokeDashoffset: '-1.11', opacity: 0 },
    ],
    { duration: 720, easing: 'ease-out' },
  )
}

export function follow(article: HTMLElement, scene: RelayScene, keyboard: boolean) {
  const phase = scene.visits[scene.child]
  const toDesk = phase === 'confirmed' || phase === 'waiting'
  const panel = article.querySelector<HTMLElement>(toDesk ? '.relay-desk' : '.relay-paper')!
  if (keyboard) {
    const next =
      panel.querySelector<HTMLElement>('.relay-next,.relay-blue') ??
      article.querySelector<HTMLElement>('.relay-next,.relay-people button[aria-pressed=true]')
    next?.focus({ preventScroll: true })
  }
  const rect = panel.getBoundingClientRect()
  if (rect.bottom > innerHeight - 8 || rect.top < 8)
    panel.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
}
