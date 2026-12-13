import { Link, useLocation } from 'react-router-dom'
import { MessageSquareText } from 'lucide-react'
import type { HandoverSummary } from '../../shared/liaison'
import { useLiveResource } from './context'
import '../styles/liaison.css'

export function LiaisonButton() {
  const { data } = useLiveResource<HandoverSummary>('/discussions/count', 60000)
  const location = useLocation()
  const count = data?.unread ?? 0
  return (
    <Link
      className={
        'handover-link' +
        (location.pathname === '/app/liaison' ? ' on' : '') +
        (data?.urgent ? ' urgent' : '')
      }
      to="/app/liaison"
      aria-label={
        'Cahier de liaison' + (count ? ' · ' + count + ' non lu' + (count === 1 ? '' : 's') : '')
      }
      title="Cahier de liaison"
    >
      <MessageSquareText size={20} />
      {!!count && <b>{count > 99 ? '99+' : count}</b>}
    </Link>
  )
}
