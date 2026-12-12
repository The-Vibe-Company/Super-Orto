import { expect, request, type APIRequestContext } from '@playwright/test'
import { randomUUID, randomBytes } from 'node:crypto'
export function credentials() {
  const name = 'Cabinet Exemple'
  const email = 'delivered+superorto-' + randomUUID() + '@resend.dev'
  const password = randomBytes(24).toString('base64url')
  return { name, email, password }
}
export async function register(baseURL: string) {
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } })
  const user = credentials()
  const signup = await api.post('/api/auth/sign-up/email', { data: user })
  expect(signup.status()).toBe(200)
  const me = await api.get('/api/me')
  expect(me.status()).toBe(200)
  const identity = await me.json()
  const clinic = identity.clinics[0].id
  return { api, user, clinic, root: '/api/clinics/' + clinic }
}
export async function removeTestAccount(account: {
  api: APIRequestContext
  user: { password: string }
}) {
  const res = await account.api.post('/api/auth/delete-user', {
    data: { password: account.user.password },
  })
  expect(res.status()).toBe(200)
  await account.api.dispose()
}
