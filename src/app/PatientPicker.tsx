import { useState } from 'react'
import { Search, UserPlus, X } from 'lucide-react'
import { matchesPatient, patientName, reference } from '../../shared/models'
import { formatDay } from '../../shared/dates'
import { Avatar } from '../components/Controls'
import { PatientForm } from './PatientForm'
import { useWorkspace } from './context'

export function PatientPicker({
  value,
  choose,
  disabled = false,
  optional = false,
}: {
  value: string | null
  choose: (id: string | null) => void
  disabled?: boolean
  optional?: boolean
}) {
  const { patients } = useWorkspace()
  const [text, setText] = useState(''),
    [focused, setFocused] = useState(false),
    [create, setCreate] = useState(false)
  const patient = patients.find((p) => p.id === value)
  const matching = patients.filter((p) => !p.archivedAt && matchesPatient(p, text)).slice(0, 6)
  return (
    <div className="patient-picker full">
      <span className="field">{optional ? 'Patient associé (facultatif)' : 'Patient *'}</span>
      {patient ? (
        <div className="picked">
          <div className="person">
            <Avatar
              name={patientName(patient)}
              portrait={patient.portrait}
              color={patient.number}
              size={33}
            />
            <div>
              <b>{patientName(patient)}</b>
              <small>
                {reference(patient.number)}
                {patient.birthDate ? ' · ' + formatDay(patient.birthDate) : ''}
              </small>
            </div>
          </div>
          {!disabled && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                choose(null)
                setText('')
                setFocused(true)
              }}
              aria-label="Changer de patient"
            >
              <X size={17} />
            </button>
          )}
        </div>
      ) : (
        <div>
          <label className="search-field">
            <Search size={16} />
            <input
              type="search"
              autoComplete="off"
              data-focus
              aria-label="Choisir un patient"
              placeholder="Rechercher ou créer un patient"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setFocused(true)
              }}
              onFocus={() => setFocused(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (matching[0]) {
                    choose(matching[0].id)
                    setFocused(false)
                  }
                }
              }}
            />
          </label>
          {(focused || !optional) && (
            <div className="quick-results picker-options">
              {matching.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    choose(p.id)
                    setFocused(false)
                  }}
                >
                  <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={29} />
                  <span>
                    {patientName(p)}
                    <small>
                      {reference(p.number)}
                      {p.birthDate ? ' · ' + formatDay(p.birthDate) : ''}
                    </small>
                  </span>
                </button>
              ))}
              {!matching.length && <p className="hint">Aucun patient trouvé.</p>}
              <button type="button" className="link" onClick={() => setCreate(true)}>
                <UserPlus size={16} />
                Créer un patient
              </button>
              {optional && (
                <button
                  className="link"
                  type="button"
                  onClick={() => {
                    setFocused(false)
                    setText('')
                  }}
                >
                  Sans patient
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {create && (
        <PatientForm
          onClose={() => setCreate(false)}
          onSaved={(p) => {
            choose(p.id)
            setCreate(false)
          }}
        />
      )}
    </div>
  )
}
