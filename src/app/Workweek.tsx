import { useState } from 'react'
import { Check, ChevronRight, Clock3, Coffee, Copy, Plus, Sun, Trash2 } from 'lucide-react'
import { daySchema, openMinutes, weekNames, type Period, type Week } from '../../shared/hours'
import { timeText, timeValue } from '../../shared/planning'
import { hours } from '../../shared/insights'
import { Modal } from '../components/Controls'

const fmt = (n: number) => (Number.isFinite(n) ? timeText(n) : '')
export function formatRanges(periods: Period[]) {
  return periods.length ? periods.map((p) => fmt(p.start) + ' – ' + fmt(p.end)).join('  ·  ') : 'Fermé'
}
function split(p: Period) {
  const middle = Math.round((p.start + p.end) / 10) * 5
  const standard = p.start <= 690 && p.end >= 870
  return [
    { start: p.start, end: standard ? 720 : middle - 15 },
    { start: standard ? 840 : middle + 15, end: p.end },
  ]
}
function additional(periods: Period[]) {
  if (periods.length >= 3 || !daySchema.safeParse(periods).success) return null
  const previous = periods.at(-1)
  if (!previous) return { start: 540, end: 720 }
  const start = previous.end === 720 ? 840 : previous.end + 30
  if (start <= 1310) return { start, end: Math.min(1320, start + (start === 840 ? 240 : 60)) }
  const room = periods.findIndex((p, i) => p.start - (i === 0 ? 355 : periods[i - 1].end) >= 20)
  if (room === -1) return null
  const end = periods[room].start - 5
  return { start: Math.max(room === 0 ? 360 : periods[room - 1].end + 5, end - 60), end }
}
export function weekError(week: Week) {
  return (
    weekNames
      .map((day, i) => {
        const check = daySchema.safeParse(week[i])
        if (check.success) return ''
        const issue = check.error.issues[0]
        return (
          day +
          ' · ' +
          (issue.code === 'custom'
            ? issue.message
            : 'Utilisez des heures entre 06:00 et 22:00, par pas de cinq minutes.')
        )
      })
      .find(Boolean) || (!week.some((p) => p.length) ? 'Conservez au moins un jour ouvert.' : '')
  )
}
function DuplicateDay({
  day,
  week,
  change,
  close,
}: {
  day: number
  week: Week
  change: (w: Week) => void
  close: () => void
}) {
  const [targets, pick] = useState<number[]>([])
  const open = week.flatMap((p, i) => (i !== day && p.length ? [i] : []))
  function copy() {
    change(week.map((p, i) => (targets.includes(i) ? week[day].map((t) => ({ ...t })) : p)))
    close()
  }
  return (
    <Modal
      title="Copier les horaires"
      icon={Copy}
      onClose={close}
      footer={
        <>
          <button className="btn light" onClick={close}>
            Annuler
          </button>
          <button className="btn" disabled={!targets.length} onClick={copy}>
            <Check size={16} />
            Appliquer à {targets.length} jour{targets.length === 1 ? '' : 's'}
          </button>
        </>
      }
    >
      <div className="stack">
        <p className="hint">
          Les plages du <b>{weekNames[day].toLowerCase()}</b> remplaceront celles des jours cochés, avant
          enregistrement de la semaine.
        </p>
        <div className="copy-source">{formatRanges(week[day])}</div>
        {!!open.length && (
          <button className="link" onClick={() => pick(open)}>
            Choisir les autres jours ouverts
          </button>
        )}
        <div className="copy-days">
          {weekNames.map(
            (name, i) =>
              i !== day && (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={targets.includes(i)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...targets, i] : targets.filter((j) => j !== i))
                    }
                  />
                  <div>
                    <b>{name}</b>
                    <small>{formatRanges(week[i])}</small>
                  </div>
                </label>
              ),
          )}
        </div>
      </div>
    </Modal>
  )
}

export function Workweek({
  week,
  change,
  canEdit,
  subject = 'Ouvert',
  suggestions,
}: {
  week: Week
  change: (w: Week) => void
  canEdit: boolean
  subject?: string
  suggestions?: Week
}) {
  const [selected, select] = useState(() =>
    week.findIndex((p) => p.length) > -1 ? week.findIndex((p) => p.length) : 0,
  )
  const [copy, show] = useState(false)
  const [saved, remember] = useState<Week>(week)
  const periods = week[selected],
    name = weekNames[selected]
  const valid = daySchema.safeParse(periods).success
  const extra = additional(periods)
  const windows = week.map((rows) => (daySchema.safeParse(rows).success ? rows : []))
  const minutes = windows.map((d) => openMinutes(d))
  const duration = minutes.reduce((sum, n) => sum + n, 0)
  const active = minutes.filter(Boolean).length
  const start = Math.min(480, ...windows.flat().map((p) => Math.floor(p.start / 60) * 60))
  const end = Math.max(1200, ...windows.flat().map((p) => Math.ceil(p.end / 60) * 60))
  const marks = Array.from({ length: 5 }, (_, i) => Math.round((start + ((end - start) * i) / 4) / 60))
  function update(rows: Period[]) {
    change(week.map((p, i) => (i === selected ? rows : p)))
  }
  function toggle() {
    if (periods.length) {
      remember(saved.map((p, i) => (i === selected && valid ? periods : p)))
      update([])
    } else {
      const sample = saved[selected]?.length
        ? saved[selected]
        : suggestions?.[selected]?.length
          ? suggestions[selected]
          : [
              { start: 540, end: 720 },
              { start: 840, end: 1080 },
            ]
      update(sample)
    }
  }
  function edit(at: number, key: 'start' | 'end', value: string) {
    update(periods.map((p, i) => (i === at ? { ...p, [key]: timeValue(value) } : p)))
  }
  return (
    <div className="working-grid">
      <section className="panel week-drawing">
        <div className="week-heading">
          <span>
            <Sun size={18} />
            {active} jour{active === 1 ? '' : 's'} par semaine
          </span>
          <strong>{hours(duration)}</strong>
        </div>
        <div className="week-ruler" aria-hidden="true">
          <div>
            {marks.map((n) => (
              <span style={{ left: ((n * 60 - start) * 100) / (end - start) + '%' }} key={n}>
                {n}h
              </span>
            ))}
          </div>
        </div>
        <div className="week-rows">
          {weekNames.map((label, i) => {
            const rows = windows[i]
            const invalid = week[i].length && !rows.length
            return (
              <button
                key={i}
                aria-pressed={i === selected}
                aria-label={label + ' · ' + (invalid ? 'À corriger' : formatRanges(rows))}
                onClick={() => select(i)}
              >
                <b>{label}</b>
                <span className="week-line">
                  {rows.map((p, j) => (
                    <i
                      key={j}
                      title={formatRanges([p])}
                      style={{
                        left: ((p.start - start) * 100) / (end - start) + '%',
                        width: ((p.end - p.start) * 100) / (end - start) + '%',
                      }}
                    />
                  ))}
                </span>
                <span className={'week-duration' + (invalid ? ' bad' : !rows.length ? ' muted' : '')}>
                  {invalid
                    ? 'À corriger'
                    : rows.length
                      ? hours(minutes[i])
                      : subject === 'Ouvert'
                        ? 'Fermé'
                        : 'Repos'}
                </span>
                <ChevronRight size={16} />
              </button>
            )
          })}
        </div>
      </section>
      <section className="panel day-editor">
        <header>
          <h2>{name}</h2>
          <label className="day-open">
            <input
              type="checkbox"
              aria-label={name + ' · ' + subject}
              disabled={!canEdit}
              checked={!!periods.length}
              onChange={toggle}
            />
            <span />
            {periods.length ? subject : subject === 'Ouvert' ? 'Fermé' : 'Repos'}
          </label>
        </header>
        <div className="day-spans">
          {!periods.length && (
            <div className="closed-day">
              <Coffee size={24} />
              <p>Aucune plage le {name.toLowerCase()}.</p>
            </div>
          )}
          {periods.map((p, i) => (
            <div key={i} className="day-span">
              <div>
                <b>Plage {i + 1}</b>
                {canEdit && periods.length > 1 && (
                  <button
                    className="icon-btn"
                    aria-label={'Supprimer la plage ' + (i + 1)}
                    onClick={() => update(periods.filter((_, j) => j !== i))}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              <div>
                <label className="field">
                  <span>Début</span>
                  <input
                    aria-label={name + ' · Début ' + (i + 1)}
                    type="time"
                    value={fmt(p.start)}
                    min="06:00"
                    max="21:50"
                    step="300"
                    disabled={!canEdit}
                    onChange={(e) => edit(i, 'start', e.target.value)}
                  />
                </label>
                <span>–</span>
                <label className="field">
                  <span>Fin</span>
                  <input
                    aria-label={name + ' · Fin ' + (i + 1)}
                    type="time"
                    value={fmt(p.end)}
                    min="06:10"
                    max="22:00"
                    step="300"
                    disabled={!canEdit}
                    onChange={(e) => edit(i, 'end', e.target.value)}
                  />
                </label>
              </div>
            </div>
          ))}
          {canEdit && !!periods.length && periods.length < 3 && (
            <div className="button-row">
              {extra && (
                <button
                  className="link inline-icon"
                  onClick={() => update([...periods, extra].sort((a, b) => a.start - b.start))}
                >
                  <Plus size={15} />
                  Ajouter une plage
                </button>
              )}
              {periods.length === 1 && valid && periods[0].end - periods[0].start >= 60 && (
                <button className="link inline-icon" onClick={() => update(split(periods[0]))}>
                  <Coffee size={16} />
                  Créer une pause
                </button>
              )}
            </div>
          )}
        </div>
        {!!periods.length && (
          <div className="day-result">
            <span>
              <Clock3 size={15} /> {valid ? hours(minutes[selected]) : 'À vérifier'} le{' '}
              {name.toLowerCase()}
            </span>
            {canEdit && (
              <button className="btn light sm" disabled={!valid} onClick={() => show(true)}>
                <Copy size={15} />
                Copier
              </button>
            )}
          </div>
        )}
        {copy && <DuplicateDay day={selected} week={week} change={change} close={() => show(false)} />}
      </section>
    </div>
  )
}
