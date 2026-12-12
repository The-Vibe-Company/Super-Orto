import { useState, type FormEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, ClipboardPenLine } from 'lucide-react'
import { toast } from 'sonner'
import { at, formatDay, today } from '../../shared/dates'
import { patientName, type Patient, type Dossier } from '../../shared/models'
import type { Visit } from '../../shared/planning'
import { ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useResource, useWrite } from './context'

type SessionProps = { onClose: () => void; onSaved?: (day: string) => void; visit?: Visit }
export function VisitSession({ visit, onClose, onSaved }: SessionProps & { visit: Visit }) {
  const patient = useResource<Dossier>('/patients/' + visit.patientId)
  if (!patient.data || patient.error)
    return (
      <Modal title="Fiche de séance" onClose={onClose}>
        {patient.error ? <ErrorBox error={patient.error} /> : <Working />}
      </Modal>
    )
  return <SessionForm patient={patient.data.patient} visit={visit} onClose={onClose} onSaved={onSaved} />
}
export function SessionForm({ patient, onClose, onSaved, visit }: SessionProps & { patient: Patient }) {
  // Keep the initial version while editing, even if a colleague updates the record.
  const [p] = useState(patient)
  const [target] = useState(visit)
  const { run, busy, error } = useAction()
  const write = useWrite()
  const [step, setStep] = useState(p.step)
  const [day, setDay] = useState(target?.day ?? today())
  const [next, setNext] = useState(p.nextCheck > day ? p.nextCheck : '')
  const [follow, setFollow] = useState(false)
  const name = p.appliance === 'Aligneurs' ? 'Aligneur' : 'Étape'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { performed, observations, upcoming, action, dueOn } = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    void run(async () => {
      await write('/patients/' + p.id + '/session', 'POST', {
        version: p.version,
        visit: target ? { id: target.id, version: target.version } : null,
        date: day,
        step,
        nextCheck: next,
        performed,
        observations,
        next: upcoming,
        task: follow ? { title: action, dueOn } : null,
      })
      toast.success(target ? 'Séance terminée et suivi enregistré' : 'Fiche de séance enregistrée')
      onClose()
      onSaved?.(next)
    })
  }
  return (
    <Modal
      title="Fiche de séance"
      icon={ClipboardPenLine}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          <button className="btn" form="session-form" type="submit" disabled={busy}>
            <Check size={16} />
            {target ? 'Enregistrer et terminer' : 'Enregistrer la séance'}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} id="session-form">
        <div className="full session-person">
          <div>
            <b>{patientName(p)}</b>
            <p className="hint">
              {p.appliance}
              {target ? ' · Fauteuil ' + target.chair : ''}
            </p>
          </div>
          {target ? (
            <b>{formatDay(day)}</b>
          ) : (
            <label className="field">
              <span className="sr-only">Date de séance</span>
              <input
                type="date"
                aria-label="Date de séance"
                required
                value={day}
                min="1900-01-01"
                max={today()}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
          )}
        </div>
        {p.alert && <p className="warning-line full">{p.alert}</p>}
        {p.total > 0 && (
          <div className="full session-steps">
            <div className="button-row">
              <button
                type="button"
                className="icon-btn"
                aria-label="Étape précédente"
                disabled={step === 0}
                onClick={() => setStep(step - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              <b>
                {name} {step} sur {p.total}
              </b>
              <button
                type="button"
                className="icon-btn"
                aria-label="Étape suivante"
                disabled={step === p.total}
                onClick={() => setStep(step + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
            <progress value={step} max={p.total} aria-label="Progression du traitement" />
          </div>
        )}
        <label className="field full">
          Actes et points abordés
          <textarea
            name="performed"
            data-focus
            required
            maxLength={3000}
            placeholder="Décrire la séance…"
          />
        </label>
        <label className="field">
          Observations
          <textarea name="observations" maxLength={2000} placeholder="Éléments à retenir" />
        </label>
        <label className="field">
          Prochaine séance
          <textarea name="upcoming" maxLength={1500} placeholder="Points à reprendre" />
        </label>
        <label className="field">
          Contrôle à prévoir
          <input
            type="date"
            value={next}
            min={day}
            max="2100-12-31"
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <div className="field">
          <span>À partir de la séance</span>
          <div className="button-row">
            {[4, 6, 8, 12].map((n) => (
              <button
                type="button"
                className="btn light sm"
                key={n}
                disabled={!day}
                onClick={() => setNext(at(day).plus({ weeks: n }).toISODate()!)}
              >
                {n} sem.
              </button>
            ))}
          </div>
        </div>
        <p className="full hint">
          Cette date remplace le contrôle à prévoir sur le dossier. Elle ne réserve aucun créneau. Si
          elle reste vide, le suivi des relances s’appuie sur l’agenda.
        </p>
        <label className="check-line full">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          Créer aussi un rappel pour l’équipe
        </label>
        {follow && (
          <>
            <label className="field">
              Action
              <input
                required
                name="action"
                defaultValue="Organiser la prochaine séance"
                maxLength={180}
              />
            </label>
            <label className="field">
              Échéance
              <input
                name="dueOn"
                type="date"
                required
                min="1900-01-01"
                max="2100-12-31"
                defaultValue={next || today()}
              />
            </label>
          </>
        )}
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}
