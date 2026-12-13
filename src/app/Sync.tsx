import { useEffect, useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { queries } from '../lib/api'
import { useWorkspace } from './context'

type Status = 'pending' | 'ready' | 'fallback' | 'offline'
export function Sync() {
  const { url } = useWorkspace()
  const [state, set] = useState<Status>(navigator.onLine ? 'pending' : 'offline')
  const [busy, work] = useState(false)
  useEffect(() => {
    let source: EventSource | undefined
    let refresh: number | undefined
    let retry: number | undefined
    let next: number | undefined
    let reconnect = false
    function update() {
      clearTimeout(refresh)
      refresh = window.setTimeout(
        () => void queries.invalidateQueries({ queryKey: [url] }, { cancelRefetch: false }),
        125,
      )
    }
    function close() {
      source?.close()
      source = undefined
      clearTimeout(retry)
      clearTimeout(next)
    }
    function connect() {
      close()
      if (document.hidden) return
      if (!navigator.onLine) {
        set('offline')
        return
      }
      if (typeof EventSource === 'undefined') {
        set('fallback')
        return
      }
      source = new EventSource('/api' + url + '/updates')
      function watch() {
        clearTimeout(next)
        next = window.setTimeout(() => {
          set('fallback')
          connect()
        }, 50_000)
      }
      watch()
      source.addEventListener('heartbeat', watch)
      source.addEventListener('ready', () => {
        watch()
        set('ready')
        if (reconnect) update()
        reconnect = true
      })
      source.addEventListener('change', update)
      source.addEventListener('permissions', () => {
        close()
        queries.clear()
        window.location.reload()
      })
      source.onerror = () => {
        set(navigator.onLine ? 'fallback' : 'offline')
        if (source?.readyState === EventSource.CLOSED) {
          clearTimeout(retry)
          retry = window.setTimeout(connect, 10000)
        }
      }
    }
    connect()
    window.addEventListener('online', connect)
    window.addEventListener('offline', connect)
    document.addEventListener('visibilitychange', connect)
    return () => {
      close()
      clearTimeout(refresh)
      window.removeEventListener('online', connect)
      window.removeEventListener('offline', connect)
      document.removeEventListener('visibilitychange', connect)
    }
  }, [url])
  async function reload() {
    if (busy) return
    work(true)
    try {
      await queries.invalidateQueries({ queryKey: [url] })
    } finally {
      work(false)
    }
  }
  const label = {
    offline: 'Hors connexion',
    pending: 'Connexion…',
    fallback: 'Actualisation périodique',
    ready: 'En direct',
  }[state]
  return (
    <button
      type="button"
      className={'sync-state ' + state}
      aria-label={'Actualiser le cabinet · ' + label}
      title={label + ' · Actualiser le cabinet'}
      onClick={reload}
    >
      {busy ? (
        <RefreshCw className="spin" size={14} />
      ) : state === 'offline' ? (
        <WifiOff size={16} />
      ) : (
        <i />
      )}
      <span>{label}</span>
    </button>
  )
}
