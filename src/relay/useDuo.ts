import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  RelayAction,
  RelayConnection,
  RelayInvitation,
  RelayResponse,
  RelayScene,
  RelayView,
} from '../../shared/relay'

type Screen = {
  key: string
  code?: string
  revision: number
  until: number
  paired: boolean
}
class Ended extends Error {}

async function request<T>(path: string, body: object, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, path === 'read' ? 19_000 : 9000)
  signal?.addEventListener('abort', abort)
  try {
    const response = await fetch('/api/duo/' + path, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (response.status === 410) throw new Ended((await response.json()).error)
    if (!response.ok) throw Error()
    return (await response.json()) as T
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

function end(key: string) {
  void fetch('/api/duo/end', {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key }),
  }).catch(() => {})
}

export function useDuo(setScene: (scene: RelayScene) => void) {
  const [screen, setScreen] = useState<Screen>()
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState(false)
  const [message, tell] = useState('')
  const mounted = useRef(false)
  const current = useRef<Screen | undefined>(undefined)
  const active = useRef(false)
  const store = useCallback((value?: Screen) => {
    current.current = value
    setScreen(value)
  }, [])
  const finish = useCallback(
    (notice = '') => {
      const room = current.current
      if (!room) return
      store()
      setTrouble(false)
      tell(notice)
      end(room.key)
    },
    [store],
  )
  useEffect(() => {
    mounted.current = true
    const hide = (event: PageTransitionEvent) => {
      if (!event.persisted && current.current) end(current.current.key)
    }
    window.addEventListener('pagehide', hide)
    return () => {
      mounted.current = false
      window.removeEventListener('pagehide', hide)
      if (current.current) end(current.current.key)
      current.current = undefined
    }
  }, [])
  const receive = useCallback(
    (key: string, view: RelayView) => {
      const actor = current.current
      if (!actor || actor.key !== key || actor.revision > view.revision) return
      setTrouble(false)
      if (actor.revision === view.revision) return
      store({ key, paired: view.paired, revision: view.revision, until: Date.now() + view.remaining })
      tell('')
      setScene(view.scene)
    },
    [setScene, store],
  )

  async function connect(start: RelayScene | string) {
    if (active.current || current.current) return false
    active.current = true
    tell('')
    setBusy(true)
    try {
      const data =
        typeof start === 'string'
          ? await request<RelayConnection>('join', { code: start })
          : await request<RelayInvitation>('open', start)
      const { key, view } = data
      if (!mounted.current) {
        end(key)
        return false
      }
      store({
        key,
        code: 'code' in data ? (data as RelayInvitation).code : undefined,
        paired: view.paired,
        revision: view.revision,
        until: Date.now() + view.remaining,
      })
      setScene(view.scene)
      return true
    } catch (error) {
      tell(
        error instanceof Ended
          ? error.message
          : 'Connexion impossible. Vérifiez le réseau puis réessayez.',
      )
      return error instanceof Ended ? 'expired' : false
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  async function send(action: RelayAction) {
    const actor = current.current
    if (!actor?.paired || active.current) return
    active.current = true
    setBusy(true)
    tell('')
    const { key, revision } = actor
    try {
      const result = await request<RelayResponse>('move', { key, revision, action })
      if (current.current?.key !== key) return
      receive(key, result.view)
      if (!result.accepted) tell('L’autre écran a changé la scène. Vérifiez le rendez-vous.')
    } catch (error) {
      if (current.current?.key !== key) return
      if (error instanceof Ended) finish(error.message)
      else if (current.current?.revision === revision)
        tell('Réponse interrompue. Vérifiez l’autre écran avant de réessayer.')
    } finally {
      active.current = false
      setBusy(false)
    }
  }

  const key = screen?.key,
    revision = screen?.revision,
    until = screen?.until
  useEffect(() => {
    if (!key || revision === undefined || !until) return
    let disposed = false
    let timer: number | undefined
    let inflight: AbortController | undefined
    const expire = () => finish('Les dix minutes sont écoulées. La scène à deux est terminée.')
    const deadline = window.setTimeout(expire, Math.max(1, until - Date.now()))
    async function read(now = false) {
      if (document.hidden || disposed || key !== current.current?.key || inflight) return
      const requestController = new AbortController()
      inflight = requestController
      let retry = false
      try {
        const view = await request<RelayView>(
          'read',
          { key, revision: now ? undefined : revision },
          requestController.signal,
        )
        if (disposed || requestController.signal.aborted) return
        receive(key!, view)
      } catch (error) {
        if (disposed || requestController.signal.aborted || current.current?.key !== key) return
        if (error instanceof Ended) {
          finish(error.message)
          return
        }
        setTrouble(true)
        retry = true
      } finally {
        if (inflight === requestController) inflight = undefined
      }
      if (
        !disposed &&
        !document.hidden &&
        current.current?.key === key &&
        current.current?.revision === revision
      )
        timer = window.setTimeout(() => void read(retry), retry ? 2000 : 85)
    }
    function resume() {
      window.clearTimeout(timer)
      inflight?.abort()
      inflight = undefined
      if (!document.hidden) {
        if (Date.now() >= until!) expire()
        else void read(true)
      }
    }
    void read()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    window.addEventListener('pageshow', resume)
    return () => {
      disposed = true
      window.clearTimeout(timer)
      window.clearTimeout(deadline)
      inflight?.abort()
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', resume)
    }
  }, [key, revision, until, finish, receive])
  return {
    screen,
    connect,
    send,
    finish,
    busy,
    notice: trouble ? 'Reconnexion en cours…' : message,
    trouble,
  }
}
