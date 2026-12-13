import { ReferrerPicker } from './ContactFields'
import { useState, type FormEvent } from 'react'
import { Check, FlaskConical, LoaderCircle, UserRound, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import {
  appliances,
  profileSchema,
  stages,
  stagesKeys,
  samePatient,
  reference,
  type Patient,
  type Profile,
} from '../../shared/models'
import { today } from '../../shared/dates'
import { Avatar, ErrorBox, Modal } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'

const tabs = ['Identité', 'Entourage', 'Traitement']
const cleanProfile = (p: Patient) => {
  const keys = Object.keys(profileSchema.shape) as (keyof Profile)[]
  return profileSchema.parse(Object.fromEntries(keys.map((k) => [k, p[k]])))
}

export function PatientForm({
  patient,
  onClose,
  onSaved,
  initial = 0,
}: {
  patient?: Patient
  onClose: () => void
  onSaved: (patient: Patient) => void
  initial?: number
}) {
  const { patients, clinic } = useWorkspace()
  const [values, set] = useState<Profile>(() =>
    patient
      ? cleanProfile(patient)
      : { ...profileSchema.parse({ firstName: '_', lastName: '_' }), firstName: '', lastName: '' },
  )
  const [referrerId, setReferrer] = useState(patient?.referrerId ?? null)
  const [tab, setTab] = useState(initial)
  const [allowDuplicate, setAllow] = useState(false)
  const { busy, run, error, setError } = useAction()
  const write = useWrite()
  const duplicate =
    values.firstName && values.lastName
      ? patients.find((p) => p.id !== patient?.id && samePatient(p, values))
      : null
  const mustConfirm = !!duplicate && (!patient || !samePatient(patient, values))
  function update(key: keyof Profile, v: string | number) {
    if (['firstName', 'lastName', 'birthDate'].includes(key)) setAllow(false)
    set((prev) => ({ ...prev, [key]: v }))
    setError('')
  }
  function field(
    key: keyof Profile,
    label: string,
    opts: {
      type?: string
      span?: boolean
      options?: readonly string[]
      area?: boolean
      placeholder?: string
      required?: boolean
      limit?: number
    } = {},
  ) {
    const type = opts.type ?? 'text'
    return (
      <label className={'field' + (opts.span ? ' full' : '')}>
        <span>
          {label}
          {opts.required ? ' *' : ''}
        </span>
        {opts.options ? (
          <select value={values[key]} onChange={(e) => update(key, e.target.value)}>
            {opts.options.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : opts.area ? (
          <textarea
            value={values[key]}
            onChange={(e) => update(key, e.target.value)}
            placeholder={opts.placeholder}
            maxLength={opts.limit ?? 3000}
          />
        ) : (
          <input
            type={type}
            name={key}
            required={opts.required}
            value={values[key]}
            autoComplete="off"
            data-focus={key === 'firstName' && initial === 0 ? 'yes' : undefined}
            maxLength={opts.limit ?? 100}
            placeholder={opts.placeholder}
            min={type === 'number' ? 0 : type === 'date' ? '1900-01-01' : undefined}
            max={
              key === 'birthDate'
                ? today()
                : type === 'number'
                  ? 999
                  : type === 'date'
                    ? '2100-12-31'
                    : undefined
            }
            onChange={(e) => update(key, type === 'number' ? Number(e.target.value) : e.target.value)}
          />
        )}
      </label>
    )
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const parsed = profileSchema.safeParse(values)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const key = String(issue.path[0] ?? '')
      setTab(
        !key
          ? 2
          : [
                'guardianName',
                'relationship',
                'guardianPhone',
                'guardianEmail',
                'referrer',
                'comment',
              ].includes(key)
            ? 1
            : 0,
      )
      setError(
        issue.message.match(/[àéèîêô]|^Le |^La /)
          ? issue.message
          : 'Vérifiez le format des informations saisies.',
      )
      return
    }
    if (mustConfirm && !allowDuplicate) {
      setTab(0)
      setError('Un dossier similaire existe. Vérifiez le doublon ci-dessus.')
      return
    }
    void run(async () => {
      const saved = patient
        ? await write<Patient>('/patients/' + patient.id, 'PUT', {
            version: patient.version,
            profile: parsed.data,
            referrerId,
          })
        : await write<Patient>('/patients', 'POST', { ...parsed.data, referrerId })
      toast.success(patient ? 'Dossier mis à jour' : 'Patient ajouté')
      onSaved(saved)
    })
  }
  return (
    <Modal
      title={patient ? 'Modifier le dossier' : 'Nouveau patient'}
      icon={UserRound}
      onClose={() => {
        if (!busy) onClose()
      }}
      wide
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Annuler
          </button>
          <button className="btn" type="submit" form="patient-form" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
            {patient ? 'Enregistrer' : 'Créer le dossier'}
          </button>
        </>
      }
    >
      <div className="form-tabs">
        {(clinic.role === 'assistant' ? tabs.slice(0, 2) : tabs).map((name, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setTab(i)}
            className={tab === i ? 'on' : ''}
            aria-pressed={tab === i}
          >
            {name}
          </button>
        ))}
      </div>
      <form className="form-grid" onSubmit={submit} id="patient-form" autoComplete="off">
        {tab === 0 && (
          <>
            <p className="hint full trial-note">
              <FlaskConical size={15} />
              Cet espace d’essai est réservé aux patients fictifs.
            </p>
            {field('firstName', 'Prénom', { required: true, limit: 80, placeholder: 'Jade' })}
            {field('lastName', 'Nom', { required: true, limit: 80, placeholder: 'Martin' })}
            {field('birthDate', 'Date de naissance', { type: 'date' })}
            <label className="field">
              Genre
              <select value={values.gender} onChange={(e) => update('gender', e.target.value)}>
                <option value="">Non renseigné</option>
                <option value="F">Féminin</option>
                <option value="M">Masculin</option>
                <option value="X">Autre</option>
              </select>
            </label>
            {duplicate && mustConfirm && (
              <div className="warning-line full">
                <TriangleAlert size={18} />
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={allowDuplicate}
                    onChange={(e) => setAllow(e.target.checked)}
                  />
                  <span>
                    Un dossier similaire existe ({reference(duplicate.number)}
                    {duplicate.archivedAt ? ', archivé' : ''}). Je confirme qu’il s’agit d’un autre
                    patient.
                  </span>
                </label>
              </div>
            )}
            {field('phone', 'Téléphone', { type: 'tel', limit: 35 })}
            {field('email', 'E-mail', { type: 'email', limit: 254 })}
            {field('address', 'Adresse', { span: true, limit: 250 })}
            {field('zip', 'Code postal', { limit: 15 })}
            {field('city', 'Ville')}
            <details className="portrait-picker full">
              <summary>
                <Avatar
                  name={[values.firstName, values.lastName].filter(Boolean).join(' ') || 'A B'}
                  size={34}
                  portrait={values.portrait}
                />
                {values.portrait ? 'Changer l’illustration' : 'Choisir une illustration'}
              </summary>
              <div>
                {Array.from({ length: 17 }, (_, portrait) => (
                  <button
                    type="button"
                    aria-pressed={values.portrait === portrait}
                    key={portrait}
                    aria-label={portrait ? 'Illustration ' + portrait : 'Initiales'}
                    onClick={() => update('portrait', portrait)}
                  >
                    <Avatar
                      name={[values.firstName, values.lastName].filter(Boolean).join(' ') || 'A B'}
                      size={42}
                      portrait={portrait}
                    />
                  </button>
                ))}
              </div>
            </details>
          </>
        )}
        {tab === 1 && (
          <>
            {field('guardianName', 'Responsable ou contact', { limit: 150 })}
            {field('relationship', 'Lien avec le patient', {
              placeholder: 'Parent, tuteur…',
              limit: 60,
            })}
            {field('guardianPhone', 'Téléphone du contact', { type: 'tel', limit: 35 })}
            {field('guardianEmail', 'E-mail du contact', { type: 'email', limit: 254 })}
            <ReferrerPicker
              id={referrerId}
              value={values.referrer}
              set={(id, name) => {
                setReferrer(id)
                update('referrer', name)
              }}
            />
            {field('comment', 'Informations administratives', { area: true, span: true })}
          </>
        )}
        {tab === 2 && clinic.role !== 'assistant' && (
          <>
            <label className="field">
              Statut du suivi
              <select value={values.stage} onChange={(e) => update('stage', e.target.value)}>
                {stagesKeys.map((key) => (
                  <option key={key} value={key}>
                    {stages[key]}
                  </option>
                ))}
              </select>
            </label>
            {field('appliance', 'Appareillage', { options: appliances })}
            {field('startDate', 'Début du traitement', { type: 'date' })}
            {field('endDate', 'Fin prévue', { type: 'date' })}
            {field('step', values.appliance === 'Aligneurs' ? 'Aligneur actuel' : 'Étape actuelle', {
              type: 'number',
            })}
            {field(
              'total',
              values.appliance === 'Aligneurs' ? 'Nombre d’aligneurs' : 'Nombre d’étapes',
              { type: 'number' },
            )}
            {field('nextCheck', 'Contrôle à prévoir le', { type: 'date' })}

            {field('alert', 'Vigilance', { limit: 300 })}
            {field('goals', 'Objectifs', { area: true, span: true, limit: 4000 })}
            {field('plan', 'Plan de traitement', { area: true, span: true, limit: 4000 })}
          </>
        )}
        {error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}
