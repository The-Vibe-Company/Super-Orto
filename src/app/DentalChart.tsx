import { useId, useMemo, useState, useRef, type CSSProperties, type FormEvent } from 'react'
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

const adult = [
  [26, 61, 8, 1.02],
  [76, 72, 17, 0.91],
  [122, 95, 32, 1.04],
  [165, 126, 49, 1],
  [197, 167, 61, 1],
  [219, 213, 74, 1.12],
  [232, 265, 80, 1.11],
  [238, 321, 86, 1.06],
]
const child = [
  [33, 101, 9, 1.15],
  [97, 119, 23, 1.08],
  [150, 164, 45, 1.2],
  [183, 225, 68, 1.34],
  [197, 299, 84, 1.4],
]
function position(n: number) {
  const q = Math.floor(n / 10),
    i = n % 10
  const side = [1, 4, 5, 8].includes(q) ? -1 : 1,
    top = [1, 2, 5, 6].includes(q) ? 1 : -1
  const [offset, fromTop, degrees, scale] = (q > 4 ? child : adult)[i - 1]
  const x = 330 + side * offset,
    y = 348 + top * (fromTop - 348)
  const angle = top === 1 ? side * degrees : 180 - side * degrees
  const rad = (angle * Math.PI) / 180
  return { x, y, angle, scale, lx: Math.sin(rad) * 41 * scale, ly: -Math.cos(rad) * 41 * scale }
}
const silhouettes = [
  'M6 17 Q5 11 11 10 Q24 6 39 10 Q45 11 44 17 Q43 30 36 37 Q25 44 14 37 Q7 30 6 17Z',
  'M10 15 Q18 6 25 6 Q33 7 41 16 Q46 24 40 33 Q33 43 23 43 Q14 42 9 33 Q4 23 10 15Z',
  'M6 20 Q6 11 15 7 Q24 2 34 8 Q45 12 44 22 Q45 35 36 41 Q30 46 22 44 Q12 46 8 37 Q4 29 6 20Z',
  'M5 18 Q4 9 13 6 Q19 3 25 6 Q34 3 40 8 Q46 12 44 23 Q47 34 41 41 Q35 46 25 44 Q15 47 8 41 Q4 37 6 29 Q3 23 5 18Z',
]
const ridges = [
  'M11 18 Q25 14 39 18 M15 25 Q25 38 35 25',
  'M12 19 Q24 27 25 12 Q26 27 38 19 M18 32 L25 25 L32 32',
  'M12 22 Q20 19 25 24 Q30 20 38 23 M16 31 Q25 24 34 31 M25 24 L25 17',
  'M14 13 Q15 23 24 24 Q33 21 36 14 M12 30 Q23 19 25 28 L25 37 M25 28 Q31 23 39 29',
]
function Tooth({
  n,
  entry,
  selected,
  toggle,
}: {
  n: number
  entry?: ChartEntry
  selected: boolean
  toggle: () => void
}) {
  const { x, y, scale, angle, lx, ly } = position(n)
  const index = n % 10
  const shape = index <= 2 ? 0 : index === 3 ? 1 : n > 50 || index >= 6 ? 3 : 2
  const mark = entry && marks[entry.marking]
  const id = useId()
  const color = selected ? '#164be3' : (mark?.color ?? '#92aac4')
  const fill = selected ? '#95bbff' : (mark?.fill ?? '#e5eff8')
  const label = 'Dent ' + n + (mark ? ' · ' + mark.label : '')
  return (
    <button
      type="button"
      className={'tooth' + (mark ? ' annotated' : '')}
      style={{ left: x / 6.6 + '%', top: y / 6.96 + '%', '--tooth-color': color } as CSSProperties}
      onClick={toggle}
      aria-pressed={selected}
      aria-label={label}
      title={label + (entry?.detail ? ' · ' + entry.detail : '')}
    >
      <svg
        viewBox="0 0 50 50"
        role="presentation"
        style={{ transform: 'rotate(' + angle + 'deg) scale(' + scale + ')' }}
      >
        <defs>
          <radialGradient id={id} cx="37%" cy="28%" r="79%">
            <stop stopColor={selected ? '#dceaff' : mark ? mark.fill : '#fff'} />
            <stop offset="1" stopColor={fill} />
          </radialGradient>
        </defs>
        <path
          d={silhouettes[shape]}
          fill={'url(#' + id + ')'}
          stroke={color}
          strokeWidth={selected ? 2.8 : mark ? 2 : 1.55}
          strokeLinejoin="round"
        />
        <path
          d={ridges[shape]}
          fill="none"
          stroke={color}
          strokeWidth={1.7}
          strokeLinecap="round"
          opacity=".55"
        />
        {entry?.marking === 'missing' && (
          <path d="M12 12L38 38M38 12L12 38" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
        )}
        {entry?.marking === 'bracket' && (
          <rect x="17" y="16" width="16" height="16" rx="3" fill="#fff" stroke={color} strokeWidth="2" />
        )}
        {entry?.marking === 'attachment' && <circle cx="25" cy="24" r="5.5" fill={color} />}
      </svg>
      <span style={{ left: 50 + lx * 2 + '%', top: 50 + ly * 2 + '%' }}>{n}</span>
    </button>
  )
}
type Reading = { index: number; temporary: boolean; selected: number[] }
export function DentalChart({ patientId, archived }: { patientId: string; archived: boolean }) {
  const path = '/patients/' + patientId + '/chart'
  const { data: entries = [], isPending, error: network, refetch } = useResource<ChartEntry[]>(path)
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
            <>
              <div className="dental-field">
                <div className="dental-arch">
                  <svg className="arch-guide" viewBox="0 0 660 696" aria-hidden="true">
                    <path
                      d={
                        temporary
                          ? 'M133 299 C133 167 213 98 330 98 S527 167 527 299 M133 397 C133 529 213 598 330 598 S527 529 527 397'
                          : 'M92 321 C92 177 151 59 330 59 S568 177 568 321 M92 375 C92 519 151 637 330 637 S568 519 568 375'
                      }
                      fill="none"
                      stroke="#edf3fb"
                      strokeWidth="64"
                      strokeLinecap="round"
                    />
                    <path
                      d="M330 117V246 M330 450V579"
                      stroke="#cdddee"
                      strokeWidth="1.8"
                      strokeDasharray="7 8"
                    />
                  </svg>
                  {nums.map((n) => (
                    <Tooth
                      key={n}
                      n={n}
                      entry={map.get(n)}
                      selected={selected.includes(n)}
                      toggle={() => toggle(n)}
                    />
                  ))}
                  <span className="dental-side left-side">D</span>
                  <span className="dental-side right-side">G</span>
                  <div className="dental-center" aria-live="polite">
                    <b>
                      {selected.length ? selected.length : marked.length}
                      <span> / {nums.length}</span>
                    </b>
                    <p>{selected.length ? 'Sélection' : 'Avec repère'}</p>
                    {!!selected.length && (
                      <button type="button" onClick={() => choose([])}>
                        Désélectionner
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <p className="hint dental-caption">
                Vue de face · Droite et gauche du patient · Numérotation FDI
              </p>
            </>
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
