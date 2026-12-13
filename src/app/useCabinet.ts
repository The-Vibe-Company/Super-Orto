import { useQuery } from '@tanstack/react-query'
import type { IncomingInvitation } from '../../shared/team'
import type { FamilyDesk } from '../../shared/family'
import type { Ledger } from '../../shared/finance'
import type { Inventory, LabOrder } from '../../shared/operations'
import { api } from '../lib/api'
import { useLiveResource } from './context'

export function useLab() {
  const resource = useLiveResource<LabOrder[]>('/lab')
  return { ...resource, orders: resource.data || [] }
}

export function useInventory() {
  return useLiveResource<Inventory>('/inventory')
}

const empty: Ledger = { quotes: [], payments: [], closures: [] }
export function useFinance(patientId?: string) {
  const query = useLiveResource<Ledger>('/finance' + (patientId ? '?patient=' + patientId : ''), 30_000)
  return { ...query, ledger: query.data || empty }
}

export function useFamilyDesk() {
  const query = useLiveResource<FamilyDesk>('/families', 20_000)
  return { ...query, requests: query.data?.requests || [], links: query.data?.links || [] }
}

export function useInvitations(verified: boolean) {
  return useQuery({
    queryKey: ['invitations'],
    queryFn: () => api<IncomingInvitation[]>('/invitations'),
    enabled: verified,
    refetchInterval: 60000,
  })
}
