import { useState, type FormEvent } from 'react'
import { Check, PackageCheck, CalendarPlus, StepForward, MoveRight, X } from 'lucide-react'
import { toast } from 'sonner'
import { at, formatDay, today } from '../../shared/dates'
import { patientName, type Patient } from '../../shared/models'
import {
  arches,
  canAdvance,
  careSchema,
  validateCare,
  type CareItem,
  type CareInput,
  type CareChange,
} from '../../shared/treatment'
import { Modal, ErrorBox } from '../components/Controls'
import { useAction, useWrite } from './context'

const forms = {
  milestone: ['Programmer une étape', 'Programmer', CalendarPlus],
  delivery: ['Remise d’aligneurs', 'Enregistrer la remise', PackageCheck],
  progress: ['Actualiser la progression', 'Enregistrer la progression', StepForward],
  move: ['Décaler cette étape', 'Décaler', MoveRight],
  complete: ['Valider une étape', 'Confirmer la réalisation', Check],
  withdraw: ['Annuler cet élément', 'Confirmer l’annulation', X],
} as const
export type CareDraft =
  { action: CareInput['kind']; initialStep?: number } | { action: CareChange['action']; item: CareItem }
export function TreatmentForm({
  patient,
  draft,
  onClose,
}: {
  patient: Patient
  draft: CareDraft
  onClose: () => void
}) {
  const [p] = useState(patient)
  const { action } = draft
  const item = 'item' in draft ? draft.item : null
  const proposed = 'initialStep' in draft ? draft.initialStep : undefined
  const [title, label, Icon] = forms[action]
  const [repeated, repeat] = useState(false)
  const [count, setCount] = useState('3')
  const [interval, setInterval] = useState('')
  const [day, setDay] = useState(action === 'move' && item ? item.day : today())
  const [no, setNo] = useState(proposed === undefined ? '' : String(proposed))
  const { busy, run, error } = useAction()
  const write = useWrite()
  const isMilestone = action === 'milestone'
  const isPlan = isMilestone || action === 'move'
  const aligners = p.appliance === 'Aligneurs'
  const unit = aligners ? 'Aligneur' : 'Étape'
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      const endpoint = '/patients/' + p.id + '/care'
      const version = p.version
      if (item) {
        const body =
          action === 'complete'
            ? { action, version, itemVersion: item.version, day, advance: !!f.advance }
            : {
                action,
                version,
                itemVersion: item.version,
                series: !!f.series,
                ...(action === 'move' ? { day } : {}),
              }
        await write(endpoint + '/' + item.id, 'PATCH', body)
      } else {
        const additions = isMilestone
          ? {
              title: f.title,
              step: no ? Number(no) : null,
              count: repeated ? Number(count) : 1,
              interval: repeated ? Number(interval) : 0,
            }
          : action === 'progress'
            ? { step: Number(f.step ?? 0), nextCheck: f.nextCheck }
            : { first: Number(f.first), last: Number(f.last), arch: f.arch, lot: f.lot }
        const parsed = careSchema.safeParse({ kind: action, day, version, memo: f.memo, ...additions })
        if (!parsed.success)
          throw new Error(
            parsed.error.issues[0]?.code === 'custom'
              ? parsed.error.issues[0].message
              : 'Vérifiez les numéros et les dates du parcours.',
          )
        const message = validateCare(parsed.data, p)
        if (message) throw new Error(message)
        await write(endpoint, 'POST', parsed.data)
      }
      toast.success('Parcours mis à jour')
      onClose()
    })
  }
  const lastDate =
    day && +interval > 0 && +count >= 2 && +count <= 120 && +interval <= 730
      ? at(day)
          .plus({ days: (+count - 1) * +interval })
          .toISODate()
      : ''
  return (
    <Modal
      title={title}
      icon={Icon}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose} disabled={busy}>
            Fermer
          </button>
          <button
            form="care-form"
            disabled={busy}
            className={'btn' + (action === 'withdraw' ? ' danger' : '')}
          >
            <Check size={16} />
            {label}
          </button>
        </>
      }
    >
      <form className="form-grid" id="care-form" onSubmit={submit}>
        <div className="full care-context">
          <b>
            {patientName(p)} · {p.appliance}
          </b>
          <span>{p.total ? unit + ' ' + p.step + ' sur ' + p.total : 'Suivi sans numérotation'}</span>
        </div>
        {item && (
          <div className="full care-brief">
            <b>
              {item.kind === 'milestone'
                ? item.title + (item.step ? ' · ' + unit + ' ' + item.step : '')
                : item.kind === 'delivery'
                  ? 'Lot ' + item.first + ' à ' + item.last
                  : ''}
            </b>
            <p className="hint">
              {formatDay(item.day)}
              {item.memo && ' · ' + item.memo}
            </p>
          </div>
        )}
        {isMilestone && (
          <label className="field full">
            Nom de l’étape
            <input
              name="title"
              autoFocus
              maxLength={120}
              required
              placeholder="Ex. Point d’étape avec la famille"
            />
          </label>
        )}
        {action !== 'withdraw' && (
          <label className={'field' + (item || (isMilestone && !p.total) ? ' full' : '')}>
            {isPlan
              ? action === 'move'
                ? 'Nouvelle date'
                : 'Date prévue'
              : action === 'delivery'
                ? 'Date de remise'
                : action === 'complete'
                  ? 'Date réelle'
                  : 'Date du relevé'}
            <input
              type="date"
              required
              min="1900-01-01"
              max={isPlan ? '2100-12-31' : today()}
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
        )}
        {isMilestone && (
          <>
            {!!p.total && (
              <label className="field">
                {unit} cible (facultatif)
                <input
                  type="number"
                  placeholder="Sans numéro"
                  min={1}
                  max={p.total}
                  value={no}
                  onChange={(e) => setNo(e.target.value)}
                />
              </label>
            )}
            <label className="check-line full">
              <input type="checkbox" checked={repeated} onChange={(e) => repeat(e.target.checked)} />
              Répéter cette étape
            </label>
            {repeated && (
              <>
                <label className="field">
                  Nombre d’étapes
                  <input
                    required
                    type="number"
                    min={2}
                    max={120}
                    value={count}
                    onChange={(e) => setCount(e.target.value)}
                  />
                </label>
                <label className="field">
                  Intervalle en jours
                  <input
                    required
                    type="number"
                    min={1}
                    max={730}
                    value={interval}
                    onChange={(e) => setInterval(e.target.value)}
                  />
                </label>
                {lastDate && (
                  <p className="full care-shift">
                    Du {formatDay(day)} au {formatDay(lastDate)}
                    {no && ' · Numéros ' + no + ' à ' + (+no + +count - 1)}.
                  </p>
                )}
              </>
            )}
            <p className="hint full">
              Vos dates sont des repères de suivi. Elles ne réservent aucun créneau et ne modifient pas
              automatiquement le traitement.
            </p>
          </>
        )}
        {action === 'delivery' && (
          <>
            <label className="field">
              Arcade
              <select name="arch">
                {arches.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Premier aligneur
              <input type="number" min={1} max={p.total} name="first" required defaultValue={proposed} />
            </label>
            <label className="field">
              Dernier aligneur
              <input type="number" min={1} max={p.total} name="last" required />
            </label>
            <label className="field full">
              Référence du lot (facultatif)
              <input type="text" name="lot" maxLength={80} />
            </label>
            <p className="hint full">
              La remise est inscrite dans le parcours. Le numéro en cours reste inchangé.
            </p>
          </>
        )}
        {action === 'progress' && (
          <>
            {!!p.total && (
              <label className="field">
                {unit} en cours
                <input
                  name="step"
                  required
                  type="number"
                  min="0"
                  max={p.total}
                  defaultValue={proposed ?? p.step}
                />
              </label>
            )}
            <label className={'field' + (p.total ? ' full' : '')}>
              Prochain contrôle (facultatif)
              <input type="date" name="nextCheck" defaultValue={p.nextCheck} max="2100-12-31" />
            </label>
            <p className="hint full">
              Cette saisie met à jour le dossier et ajoute une ligne datée à l’historique.
            </p>
          </>
        )}
        {!item && (
          <label className="field full">
            Observation interne (facultatif)
            <textarea name="memo" rows={3} maxLength={800} />
          </label>
        )}
        {action === 'complete' &&
          item &&
          item.kind === 'milestone' &&
          (canAdvance(item, p) ? (
            <label className="check-line full">
              <input type="checkbox" name="advance" />
              Mettre aussi le dossier à jour · {unit} {item.step} sur {p.total}
            </label>
          ) : (
            <p className="hint full">Cette validation conservera la progression actuelle du dossier.</p>
          ))}
        {action === 'withdraw' && (
          <p className="warning-line full">
            L’élément restera visible dans l’historique comme annulé. La progression du dossier ne
            changera pas.
          </p>
        )}
        {action === 'move' && (
          <p className="hint full">
            Le calendrier de suivi change. Les rendez-vous pris avec le secrétariat gardent leur date.
          </p>
        )}
        {item?.series && action !== 'complete' && (
          <label className="check-line full">
            <input type="checkbox" name="series" />
            Appliquer aussi aux étapes suivantes de cette série encore à faire
          </label>
        )}
        <div className="full">
          <ErrorBox error={error} />
        </div>
      </form>
    </Modal>
  )
}
