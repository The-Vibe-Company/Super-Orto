import { useSearchParams } from 'react-router-dom'
import { createContext, useContext, useState, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Clinic, Identity, PatientSummary } from '../../shared/models'
import { api, queries, keepLoaded } from '../lib/api'

export type Workspace = {
  identity: Identity
  clinic: Clinic
  patients: PatientSummary[]
  openSearch: () => void
  newPatient: () => void
  refresh: () => Promise<void>
  url: string
}
export const WorkspaceContext = createContext<Workspace | null>(null)
export function useWorkspace() {
  const state = useContext(WorkspaceContext)
  if (!state) throw new Error('Espace introuvable')
  return state
}
export function useResource<T>(path: string, enabled = true) {
  const { url } = useWorkspace()
  return keepLoaded(useQuery({ queryKey: [url, path], queryFn: () => api<T>(url + path), enabled }))
}
export function useWrite() {
  const { url } = useWorkspace()
  return async function write<T = void>(path: string, method = 'POST', data?: unknown) {
    const value = await api<T>(url + path, method, data)
    await queries.invalidateQueries({ queryKey: [url] })
    return value
  }
}
export function useAction() {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<unknown>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (error) {
      setError((error as Error).message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { run, busy, error, setError }
}

export function useLiveResource<T>(path: string, interval = 30_000) {
  const { url } = useWorkspace()
  return keepLoaded(
    useQuery({
      queryKey: [url, path],
      queryFn: () => api<T>(url + path),
      refetchInterval: interval,
      staleTime: 10_000,
    }),
  )
}

export function useSectionView(values: readonly string[]) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('vue') || ''
  const selected = values.includes(requested) ? requested : values[0]
  function setSelected(value: string) {
    const next = new URLSearchParams(params)
    if (value === values[0]) next.delete('vue')
    else next.set('vue', value)
    setParams(next, { replace: true })
  }
  return [selected, setSelected] as const
}
