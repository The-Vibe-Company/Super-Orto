export function miniatureAddress(evening: boolean, fallback = false) {
  const options = new URLSearchParams()
  if (evening) options.set('heure', 'soir')
  if (fallback) options.set('apercu', '1')
  return '/miniature' + (options.size ? '?' + options : '')
}

export function miniatureLinks(origin: string, evening: boolean) {
  const name = '/maquette/azur-' + (evening ? 'soir' : 'jour')
  const glb = name + '.glb',
    usdz = name + '.usdz'
  const file = encodeURIComponent(origin + glb)
  const title = encodeURIComponent('Super Orto · Cabinet Azur')
  // Only a public model and a fixed return address reach the viewer.
  const fallback = encodeURIComponent(origin + miniatureAddress(evening, true))
  const android =
    'intent://arvr.google.com/scene-viewer/1.0?file=' +
    file +
    '&mode=ar_preferred&title=' +
    title +
    '#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=' +
    fallback +
    ';end;'
  return { glb, usdz, android, share: origin + miniatureAddress(evening) }
}

export function platform() {
  const apple =
    /iPhone|iPod|iPad/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (apple) {
    const rel = document.createElement('a').relList
    try {
      if (rel.supports('ar')) return 'apple'
    } catch {
      /* A direct USDZ link remains available. */
    }
    return 'ios'
  }
  return /Android/i.test(navigator.userAgent) ? 'android' : 'desktop'
}
