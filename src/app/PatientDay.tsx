import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Presentation,
} from 'lucide-react'
import { today } from '../../shared/dates'
import { patientName, type Patient } from '../../shared/models'
import { isSkipped, timeText } from '../../shared/planning'
import { Avatar, Modal, Empty } from '../components/Controls'
import { useVisits } from './usePlanning'
import { VisitBadge } from './Visits'

export function PatientDay({
  patient: p,
  tab,
  present,
}: {
  patient: Patient
  tab: string
  present?: () => void
}) {
  const { visits, people } = useVisits()
  const [open, show] = useState(false)
  const day = today()
  const slots = visits.filter((v) => v.patientId && v.day === day && !isSkipped(v))
  const ids = [...new Set(slots.map((v) => v.patientId!))]
  const index = ids.indexOf(p.id)
  const to = (id: string) => '/app/patients/' + id + (tab === 'dossier' ? '' : '?onglet=' + tab)
  function jump(step: number) {
    const match = people.get(ids[index + step])
    const label = step === 1 ? 'Patient suivant' : 'Patient précédent'
    const Icon = step === 1 ? ChevronRight : ChevronLeft
    if (!match)
      return (
        <button disabled aria-label={label}>
          <Icon size={16} />
        </button>
      )
    return (
      <Link to={to(match.id)} aria-label={label + ' · ' + patientName(match)} title={patientName(match)}>
        <Icon size={16} />
      </Link>
    )
  }
  return (
    <div className="patient-day">
      <Link className="back" to={'/app/patients' + (p.archivedAt ? '?vue=archives' : '')}>
        <ArrowLeft size={15} /> Patients
      </Link>
      {present && (
        <button
          type="button"
          className="present-button"
          data-exercise="present"
          title="Présenter le suivi"
          aria-haspopup="dialog"
          aria-label="Présenter le suivi"
          onClick={present}
        >
          <Presentation size={16} /> <span>Présenter</span>
        </button>
      )}
      <div>
        {index >= 0 && jump(-1)}
        <button className="day-patients" onClick={() => show(true)} aria-haspopup="dialog">
          <CalendarDays size={15} />
          <span>Patients du jour</span>{' '}
          <b>
            {index >= 0 ? index + 1 + ' / ' : ''}
            {ids.length}
          </b>
          <ChevronDown size={14} />
        </button>
        {index >= 0 && jump(1)}
      </div>
      {open && (
        <Modal title="Patients du jour" icon={CalendarDays} onClose={() => show(false)} wide>
          <p className="hint">Sélectionnez un dossier pour retrouver la même rubrique.</p>
          <div className="daily-people">
            {slots.map((v) => {
              const person = people.get(v.patientId!)
              if (!person) return null
              return (
                <Link
                  key={v.id}
                  to={to(person.id)}
                  onClick={() => show(false)}
                  aria-current={person.id === p.id ? 'page' : undefined}
                >
                  <time>{timeText(v.minute)}</time>
                  <span className="person">
                    <Avatar
                      name={patientName(person)}
                      color={person.number}
                      portrait={person.portrait}
                      size={36}
                    />
                    <span>
                      <b>{patientName(person)}</b>
                      <small>
                        {v.kind} · Fauteuil {v.chair}
                      </small>
                    </span>
                  </span>
                  <VisitBadge status={v.status} />
                </Link>
              )
            })}
            {!slots.length && <Empty icon={Clock3} title="Aucune séance aujourd’hui" />}
          </div>
        </Modal>
      )}
    </div>
  )
}
