import { finishes } from './crystal.ts'

export type Edition = (typeof finishes)[number]

export function collection(query: string) {
  const params = new URLSearchParams(query)
  const edition = finishes.find((name) => name === params.get('matiere')) ?? 'cristal'
  return { edition, back: params.get('face') === 'dos' }
}

// Keep free text, account details and private paths out of the public URL.
export function invitationPath(edition: Edition, back: boolean) {
  const params = new URLSearchParams()
  if (edition !== 'cristal') params.set('matiere', edition)
  if (back) params.set('face', 'dos')
  return '/carte' + (params.size ? '?' + params : '')
}
