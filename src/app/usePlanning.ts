import { useMemo, useState, useEffect } from 'react'
import { useLiveResource, useWorkspace } from './context'
import { type Task, type Visit } from '../../shared/planning'
import { now } from '../../shared/dates'

const noVisits: Visit[] = [],
  noTasks: Task[] = []
export function useVisits() {
  const { patients } = useWorkspace()
  const { data: visits = noVisits, ...info } = useLiveResource<Visit[]>('/visits', 20_000)
  const people = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients])
  return { visits, people, ...info }
}
export function useTasks() {
  const { data: tasks = noTasks, ...info } = useLiveResource<Task[]>('/tasks')
  return { tasks, ...info }
}
export function useNow() {
  const [date, setDate] = useState(now)
  useEffect(() => {
    const update = () => setDate(now())
    const handle = window.setInterval(update, 30_000)
    window.addEventListener('focus', update)
    return () => {
      clearInterval(handle)
      window.removeEventListener('focus', update)
    }
  }, [])
  return date
}
