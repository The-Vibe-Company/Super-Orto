// A help link can carry one public topic identifier. Never copy a cabinet URL,
// a patient identifier, a search string or a return URL into an invitation.
export function helpQuery(params: URLSearchParams) {
  const subject = params.get('sujet')
  return subject && /^[a-z][a-z-]{1,39}$/.test(subject) ? '?sujet=' + subject : ''
}

export function helpLink(id: string) {
  return '/app/aide' + helpQuery(new URLSearchParams({ sujet: id }))
}
