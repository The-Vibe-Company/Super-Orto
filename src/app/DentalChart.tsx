import { useSearchParams } from 'react-router-dom'
import { useMemo, useEffect, useState, useRef, type FormEvent } from 'react'
import { Box, Check, ChevronRight, History, MousePointerClick, ScanLine, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  markKeys,
  marks,
  toothMap,
  toothNumbers,
  type ChartEntry,
  type Marking,
} from '../../shared/clinical'
import { formatDay } from '../../shared/dates'
import { ErrorBox, Working } from '../components/Controls'
import { useAction, useResource, useSectionView, useWrite } from './context'
import { Chart3D } from '../odontogram/Chart3D'
import { ChartChanges, ChartHistory } from './ChartHistory'

import { Plan } from '../odontogram/Plan'
type Reading = { index: number; temporary: boolean; selected: number[] }
export function DentalChart({ patientId, archived }: { patientId: string; archived: boolean }) {
  const path = '/patients/' + patientId + '/chart'
  const {
    data: entries = [],
    isPending,
    isFetching,
    error: network,
    refetch,
  } = useResource<ChartEntry[]>(path)
  const [young, setTemporary] = useState(false)
  const [view, setView] = useSectionView(['plan', '3d'])
  const [draft, select] = useState<number[]>([])
  const [reading, review] = useState<Reading | null>(null)
  const viewRef = useRef<HTMLDivElement>(null)
  const selected = reading?.selected ?? draft
  const temporary = reading?.temporary ?? young
  const [detail, setDetail] = useState('')
  const [marking, mark] = useState<Marking>('watch')
  const [base, setBase] = useState<number>()
  const [showAll, setShowAll] = useState(false)
  const { error, busy, run, setError } = useAction()
  const write = useWrite()
  const current = useMemo(() => toothMap(entries), [entries])
  const cursor = reading?.index
  const map = useMemo(
    () => (cursor === undefined ? current : toothMap(entries, cursor)),
    [current, cursor, entries],
  )
  const nums = toothNumbers(temporary)
  const marked = nums.filter((n) => map.has(n))
  const version = entries[0]?.version || 0
  function read(index: number, entry?: ChartEntry) {
    const showTemporary = entry ? entry.teeth.every((n) => n > 50) : temporary
    review({ index, temporary: showTemporary, selected: [] })
    if (entry)
      requestAnimationFrame(() => {
        viewRef.current?.scrollIntoView({ block: 'start' })
        viewRef.current
          ?.querySelector<HTMLInputElement>('.chart-playback input')
          ?.focus({ preventScroll: true })
      })
  }
  const [params, changeParams] = useSearchParams()
  useEffect(() => {
    const requested = params.get('version')
    if (!requested || isPending || isFetching || network) return
    const match = entries.find((e) => String(e.version) === requested)
    const next = new URLSearchParams(params)
    next.delete('version')
    changeParams(next, { replace: true })
    if (match) read(match.version, match)
    else toast.error('Cette version du schéma est indisponible.')
  }, [params, changeParams, entries, isPending, isFetching, network])
  function exit() {
    review(null)
    viewRef.current?.querySelector<HTMLButtonElement>('.chart-back')?.focus({ preventScroll: true })
  }
  function choose(items: number[]) {
    if (busy) return
    if (reading) {
      review({ ...reading, selected: items })
      return
    }
    if (!selected.length || !items.length) setBase(items.length ? version : undefined)
    select(items)
    setError('')
  }
  function changeDentition(next: boolean) {
    if (busy || temporary === next) return
    if (reading) {
      review({ ...reading, temporary: next, selected: [] })
      return
    }
    setTemporary(next)
    choose([])
  }
  function toggle(n: number) {
    choose(selected.includes(n) ? selected.filter((v) => v !== n) : [...selected, n])
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy || reading || archived || !selected.length || base !== version) return
    void run(async () => {
      await write(path, 'POST', { teeth: selected, version: base, marking, detail })
      toast.success(marking === 'clear' ? 'Repères effacés' : 'Schéma mis à jour')
      setDetail('')
      choose([])
    })
  }
  if (isPending) return <Working />
  if (network) return <ErrorBox error={network} />
  return (
    <div className="stack">
      <div className="chart-layout" ref={viewRef}>
        <section className="panel pad">
          <div className="section-title">
            <h2>
              <ScanLine size={19} />
              Schéma dentaire
            </h2>
            <div className="switch-view">
              <button aria-pressed={!temporary} onClick={() => changeDentition(false)}>
                Permanentes
              </button>
              <button aria-pressed={temporary} onClick={() => changeDentition(true)}>
                Temporaires
              </button>
            </div>
          </div>
          <div className="chart-mode" role="group" aria-label="Affichage du schéma">
            <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>
              <ScanLine size={15} /> Plan 2D
            </button>
            <button type="button" aria-pressed={view === '3d'} onClick={() => setView('3d')}>
              <Box size={15} /> Vue 3D
            </button>
            {!!version && (
              <button
                type="button"
                className="chart-back"
                data-exercise="versions"
                disabled={busy}
                aria-pressed={!!reading}
                onClick={() => (reading ? exit() : read(version - 1))}
              >
                <History size={15} /> Versions
              </button>
            )}
          </div>
          {reading && <ChartHistory entries={entries} index={reading.index} read={read} exit={exit} />}
          {view === '3d' ? (
            <Chart3D
              key={String(temporary)}
              temporary={temporary}
              map={map}
              selected={selected}
              toggle={toggle}
              clear={() => choose([])}
            />
          ) : (
            <Plan
              temporary={temporary}
              map={map}
              selected={selected}
              toggle={toggle}
              clear={() => choose([])}
            />
          )}
        </section>
        <aside className="stack">
          {reading && (
            <ChartChanges
              entries={entries}
              past={map}
              present={current}
              temporary={temporary}
              selected={selected}
              focus={(n) => {
                choose([n])
                viewRef.current?.querySelector('.chart-mode')?.scrollIntoView({ block: 'nearest' })
              }}
              swap={() => changeDentition(!temporary)}
            />
          )}
          {!archived && !reading && (
            <form className="panel pad" aria-busy={busy} onSubmit={submit}>
              <div className="section-title">
                <h2>
                  <MousePointerClick size={18} />
                  Annoter
                </h2>
                {!!selected.length && (
                  <button type="button" className="link" onClick={() => choose([])}>
                    Tout retirer
                  </button>
                )}
              </div>
              {selected.length ? (
                <div className="chosen-teeth">
                  {selected.map((n) => (
                    <button type="button" key={n} onClick={() => toggle(n)}>
                      {n}
                      <X size={13} />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="hint">
                  Sélectionnez une ou plusieurs dents sur le schéma, puis appliquez le repère.
                </p>
              )}
              <div className="selection-tools">
                {['Arcade supérieure', 'Arcade inférieure'].map((v, i) => (
                  <button
                    className="link"
                    type="button"
                    key={v}
                    onClick={() =>
                      choose(nums.slice((i * nums.length) / 2, ((i + 1) * nums.length) / 2))
                    }
                  >
                    {v}
                  </button>
                ))}
              </div>
              {selected.length === 1 && map.has(selected[0]) && (
                <div className="current-mark">
                  Repère actuel · {marks[map.get(selected[0])!.marking].label}
                  <p>{map.get(selected[0])!.detail}</p>
                </div>
              )}
              <div className="mark-options">
                {markKeys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={busy}
                    aria-pressed={marking === k}
                    onClick={() => mark(k)}
                  >
                    <i style={{ background: marks[k].fill, borderColor: marks[k].color }} />
                    {marks[k].label}
                  </button>
                ))}
              </div>
              <label className="field">
                Précisions
                <textarea
                  placeholder="Commentaire facultatif"
                  readOnly={busy}
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                  maxLength={800}
                />
              </label>
              <ErrorBox error={error} />
              {base !== undefined && base !== version && (
                <p className="warning-line">Le schéma a changé. Vérifiez-le et refaites la sélection.</p>
              )}
              {error && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    choose([])
                    void refetch()
                  }}
                >
                  Actualiser le schéma
                </button>
              )}
              <button
                type="submit"
                className="btn mark-submit"
                disabled={busy || !selected.length || base !== version}
              >
                <Check size={16} />
                Appliquer le repère
              </button>
              <p className="hint">
                Chaque modification remplace le repère de la dent et conserve la trace du précédent.
              </p>
            </form>
          )}
          <section className="panel pad tooth-list">
            <h2>{reading ? 'Repères de cette version' : 'Repères en cours'}</h2>
            {marked.length ? (
              marked.map((n) => {
                const entry = map.get(n)!
                const status = marks[entry.marking]
                return (
                  <button
                    key={n}
                    onClick={() => {
                      choose([n])
                      if (!archived && !reading)
                        document
                          .querySelector('.chart-layout form')
                          ?.scrollIntoView({ block: 'nearest' })
                    }}
                  >
                    <b style={{ background: status.fill }}>{n}</b>
                    <span>
                      {status.label}
                      {entry.detail && <small>{entry.detail}</small>}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                )
              })
            ) : (
              <p className="hint">Aucun repère sur cette denture.</p>
            )}
          </section>
        </aside>
      </div>
      <section className="panel pad">
        <h2>
          <History size={18} />
          Historique du schéma
        </h2>
        {!entries.length && <p className="hint">Les prochaines annotations apparaîtront ici.</p>}
        {entries.slice(0, showAll ? undefined : 8).map((e) => (
          <div className="chart-entry" key={e.id}>
            <button type="button" className="link" disabled={busy} onClick={() => read(e.version, e)}>
              Revoir la version {e.version}
            </button>
            <b>
              {marks[e.marking].label} · {e.teeth.join(', ')}
            </b>
            <p>{e.detail}</p>
            <small>
              {e.author || 'Compte supprimé'} · {formatDay(e.createdAt, "dd LLL yyyy 'à' HH:mm")}
            </small>
          </div>
        ))}
        {entries.length > 8 && (
          <button className="link" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Réduire' : 'Voir tout l’historique'}
          </button>
        )}
      </section>
    </div>
  )
}
