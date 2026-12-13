// Only carry these two identifiers across sign-in, never an arbitrary redirect target.
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
export function stockTarget(params: URLSearchParams) {
  const id = params.get('lot')?.toLowerCase()
  const clinic = params.get('cabinet')?.toLowerCase()
  if (!id || !clinic || !uuid.test(id) || !uuid.test(clinic)) return null
  return { id, clinic, query: '?lot=' + id + '&cabinet=' + clinic }
}
