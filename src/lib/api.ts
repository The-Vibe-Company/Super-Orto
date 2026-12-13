import { QueryClient } from '@tanstack/react-query'

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, message: string, code = '') {
    super(message)
    this.status = status
    this.code = code
  }
}
const authErrors: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'L’adresse e-mail ou le mot de passe est incorrect.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    'Un compte existe déjà avec cette adresse. Connectez-vous ou réinitialisez votre mot de passe.',
  USER_ALREADY_EXISTS: 'Cette adresse est déjà utilisée. Connectez-vous pour continuer.',
  INVALID_EMAIL: 'Adresse e-mail invalide.',
  INVALID_PASSWORD: 'Le mot de passe actuel est incorrect.',
  PASSWORD_TOO_SHORT: 'Choisissez un mot de passe de 10 caractères minimum.',
  PASSWORD_TOO_LONG: 'Utilisez au maximum 128 caractères.',
  INVALID_TOKEN: 'Ce lien n’est plus valable. Demandez un nouveau lien de réinitialisation.',
  SESSION_EXPIRED: 'Votre session a expiré. Veuillez vous reconnecter.',
  EMAIL_NOT_VERIFIED: 'Vérifiez votre adresse e-mail pour continuer.',
  FAILED_TO_CREATE_USER: 'Le compte n’a pas pu être créé. Vérifiez vos informations.',
  EMAIL_ALREADY_VERIFIED: 'Cette adresse est déjà confirmée.',
}
export async function api<T = void>(
  path: string,
  method = 'GET',
  body?: unknown,
  upload?: { file: File; meta: unknown },
): Promise<T> {
  const write = method !== 'GET'
  let response: Response
  try {
    response = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: upload
        ? {
            'Content-Type': 'application/octet-stream',
            'X-File-Info': encodeURIComponent(JSON.stringify(upload.meta)),
          }
        : write
          ? { 'Content-Type': 'application/json' }
          : {},
      body: upload ? upload.file : write ? JSON.stringify(body ?? {}) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Connexion interrompue. Vérifiez votre accès à Internet et réessayez.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/') && path !== '/me')
      window.dispatchEvent(new Event('session-ended'))
    const message =
      response.status === 429
        ? 'Trop de tentatives. Réessayez dans quelques minutes.'
        : authErrors[data?.code] || data?.error || 'Une erreur est survenue. Veuillez réessayer.'
    throw new ApiError(response.status, message, data?.code)
  }
  return data as T
}
export const queries = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, e) => count < 1 && (!(e instanceof ApiError) || e.status >= 500),
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      gcTime: 60_000,
    },
  },
})
export const signOut = async () => {
  await api('/auth/sign-out', 'POST')
  clearLocalSession()
}
export let leavingSession = false
export function clearLocalSession(destination = '/connexion') {
  leavingSession = true
  queries.clear()
  sessionStorage.removeItem('clinic')
  const channel = new BroadcastChannel('super-orto-session')
  channel.postMessage('signed-out')
  channel.close()
  window.location.replace(destination)
}
