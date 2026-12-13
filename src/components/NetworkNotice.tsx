import { useState, useSyncExternalStore } from 'react'
import { CloudOff, RefreshCw } from 'lucide-react'
import { queries, transient } from '../lib/api'
import type { Query } from '@tanstack/react-query'
import '../styles/network.css'

// Only active reads in this tab matter. A resource from a closed dossier can
// remain in the cache briefly and must not keep the warning on screen.
function interrupted(query: Query) {
  const key = query.queryKey[0]
  return (
    (key === 'me' || (typeof key === 'string' && key.startsWith('/clinics/'))) &&
    query.isActive() &&
    transient(query.state.error)
  )
}
function status() {
  if (!navigator.onLine) return 'offline'
  return queries.getQueryCache().getAll().some(interrupted) ? 'unavailable' : 'online'
}
function observe(check: () => void) {
  const unsubscribe = queries.getQueryCache().subscribe(check)
  window.addEventListener('online', check)
  window.addEventListener('offline', check)
  return () => {
    window.removeEventListener('online', check)
    window.removeEventListener('offline', check)
    unsubscribe()
  }
}
export function NetworkNotice() {
  const connection = useSyncExternalStore(observe, status)
  const [busy, setBusy] = useState(false)
  async function retry() {
    setBusy(true)
    try {
      await queries.refetchQueries({ type: 'active', predicate: interrupted }, { cancelRefetch: false })
    } finally {
      setBusy(false)
    }
  }
  if (connection === 'online') return null
  return (
    <div className="network-notice" role="status">
      <CloudOff size={19} />
      <div>
        <b>{connection === 'offline' ? 'Hors connexion' : 'Synchronisation interrompue'}</b>
        <p>
          Les données peuvent avoir changé. Gardez cette page ouverte et enregistrez votre saisie après
          la reconnexion.
        </p>
      </div>
      {connection === 'unavailable' && (
        <button type="button" className="btn light sm" disabled={busy} onClick={retry}>
          <RefreshCw className={busy ? 'spin' : ''} size={15} />
          Réessayer
        </button>
      )}
    </div>
  )
}
