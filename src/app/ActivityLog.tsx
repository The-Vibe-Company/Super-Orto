import { Link } from 'react-router-dom'
import { Clock3, History } from 'lucide-react'
import { patientName, type Activity } from '../../shared/models'
import { formatDay } from '../../shared/dates'
import { Empty } from '../components/Controls'
import { useWorkspace } from './context'
export function Log({ items, links = false }: { items: Activity[]; links?: boolean }) {
  const { patients } = useWorkspace()
  return items.length ? (
    <div className="log">
      {items.map((a) => {
        const p = links && patients.find((p) => p.id === a.patientId)
        return (
          <div key={a.id}>
            <Clock3 size={16} />
            <div>
              <b>{a.action}</b>
              {p && (
                <>
                  {' '}
                  ·{' '}
                  <Link className="link" to={'/app/patients/' + p.id}>
                    {patientName(p)}
                  </Link>
                </>
              )}
              <small>
                {a.actor || (a.action.startsWith('Famille ·') ? 'Espace famille' : 'Compte supprimé')} ·{' '}
                {formatDay(a.createdAt, "dd LLL yyyy 'à' HH:mm")}
              </small>
            </div>
          </div>
        )
      })}
    </div>
  ) : (
    <Empty icon={History} title="Aucune activité" />
  )
}
