import { useMeasures, usePhotoZoom } from './PhotoMeasures'
import { useState, useLayoutEffect, useRef, useEffect, type PointerEvent } from 'react'
import {
  ArrowUpRight,
  Check,
  Circle,
  CircleDot,
  Download,
  Eye,
  EyeOff,
  FileDown,
  History,
  Minus,
  PencilLine,
  Redo2,
  Ruler,
  Save,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  canvasScale,
  markLimit,
  pathLimit,
  pigments,
  pointLimit,
  type Drawing,
  type Mark,
  type Point,
  type PhotoHistory,
} from '../../shared/annotations'
import { formatDay } from '../../shared/dates'
import { patientName, reference } from '../../shared/models'
import type { FileInfo } from '../../shared/media'
import { download } from '../lib/download'
import { openPicture, paint, pictureData, project } from '../lib/drawing'
import { ErrorBox, Confirm, Modal, Working } from '../components/Controls'
import { useWorkspace, useAction, useResource, useWrite } from './context'
import { downloadReport } from './Reports'
import '../styles/photo-desk.css'

const tools = [
  ['arrow', 'Flèche', ArrowUpRight],
  ['ring', 'Ellipse', Circle],
  ['ink', 'Crayon', PencilLine],
  ['pin', 'Repère', CircleDot],
] as const
const directions: Record<string, Point> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
type DeskProps = {
  startVersion?: number
  path: string
  patientId: string
  file: FileInfo
  archived: boolean
  onClose: () => void
}
const pointCount = (marks: Mark[]) => marks.reduce((total, m) => total + m.points.length, 0)
const caption = (file: FileInfo) => formatDay(file.date) + ' · ' + file.title

export default function PhotoDesk(props: DeskProps) {
  const [revision, pick] = useState<number | undefined>(props.startVersion)
  const [prompt, ask] = useState<'close' | number>()
  const guard = useRef({ dirty: false, locked: false })
  const path = props.path + '/' + props.file.id + '/annotations'
  const { data, error } = useResource<PhotoHistory>(path + (revision ? '?revision=' + revision : ''))
  function change(target: 'close' | number) {
    if (guard.current.locked) return
    if (guard.current.dirty) ask(target)
    else apply(target)
  }
  function apply(target: 'close' | number) {
    ask(undefined)
    guard.current.dirty = false
    if (target === 'close') props.onClose()
    else pick(target)
  }
  return (
    <Modal title="Annotations photo" wide="large" icon={PencilLine} onClose={() => change('close')}>
      <ErrorBox error={error} />
      {!data && !error && <Working />}
      {data && (
        <Editor
          {...props}
          key={revision ?? 'first'}
          history={data}
          change={change}
          guard={guard}
          endpoint={path}
        />
      )}
      {prompt !== undefined && (
        <Confirm
          title="Abandonner les modifications ?"
          label="Abandonner"
          onClose={() => ask(undefined)}
          onConfirm={async () => apply(prompt)}
        >
          Les modifications qui n’ont pas été enregistrées seront perdues. Les versions existantes
          resteront dans le dossier.
        </Confirm>
      )}
    </Modal>
  )
}

function Editor({
  path,
  file,
  patientId,
  archived,
  history,
  change,
  guard,
  onClose,
  endpoint,
}: DeskProps & {
  history: PhotoHistory
  change: (target: 'close' | number) => void
  guard: React.RefObject<{ dirty: boolean; locked: boolean }>
  endpoint: string
}) {
  const { clinic, identity, patients, url } = useWorkspace()
  const patient = patients.find((p) => p.id === patientId)
  const write = useWrite()
  const { run, busy, error, setError } = useAction()
  const [start] = useState(() => history.current)
  const [initial] = useState<Drawing>(() => ({
    title: start?.title || 'Annotations du ' + formatDay(file.date),
    notes: start?.notes || '',
    marks: start?.marks || [],
  }))
  const [drawing, update] = useState(initial)
  const [past, undoStates] = useState<Mark[][]>([])
  const [future, redoStates] = useState<Mark[][]>([])
  const [image, show] = useState<HTMLImageElement>()
  const [kind, pick] = useState<Mark['kind']>('arrow')
  const [color, tint] = useState<Mark['color']>('Bleu')
  const [width, size] = useState<Mark['width']>(2)
  const [hidden, hide] = useState(false)
  const [cursor, locate] = useState<Point>()
  const [clear, ask] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const focus = useRef<HTMLInputElement>(null)
  const drag = useRef<{ mark: Mark; pointer: number } | undefined>(undefined)
  const src = '/api' + url + path + '/' + file.id + '/display'
  const { marks } = drawing
  const edited = JSON.stringify(initial) !== JSON.stringify(drawing)
  const pins = marks.flatMap((m, i) => (m.kind === 'pin' ? [{ ...m, i }] : []))
  const off = archived || hidden || !image || busy
  const count = pointCount(marks)
  const zoom = usePhotoZoom(canvas)
  const measures = useMeasures({
    image,
    marks,
    kind,
    pick,
    color,
    width,
    count,
    off,
    archived,
    commit,
    error: setError,
  })
  function choose(next: Mark['kind']) {
    zoom.draw()
    measures.tool(next)
    locate(undefined)
  }
  useLayoutEffect(() => {
    guard.current = { dirty: edited || measures.inProgress, locked: busy }
  }, [edited, busy, guard, measures.inProgress])
  useEffect(() => {
    let visible = true
    void openPicture(src)
      .then((source) => {
        if (visible) show(source)
      })
      .catch((e) => {
        if (visible) setError(e.message)
      })
    return () => {
      visible = false
    }
  }, [src, setError])
  useLayoutEffect(() => {
    if (canvas.current && image) paint(canvas.current, image, hidden ? [] : marks)
  }, [image, marks, hidden])
  function commit(next: Mark[]) {
    undoStates([...past.slice(-79), marks])
    update({ ...drawing, marks: next })
    redoStates([])
    setError('')
  }
  function back() {
    if (measures.inProgress) {
      measures.back()
      setError('')
      return
    }
    if (off || !past.length) return
    update({ ...drawing, marks: past[past.length - 1] })
    undoStates(past.slice(0, -1))
    redoStates([...future, marks])
  }
  function forward() {
    if (measures.inProgress) return
    if (off || !future.length) return
    update({ ...drawing, marks: future[future.length - 1] })
    redoStates(future.slice(0, -1))
    undoStates([...past, marks])
  }
  function place(point: Point) {
    if (measures.working) {
      measures.take(point)
      return
    }
    if (off || marks.length >= markLimit || count >= pointLimit) return
    commit([...marks, { kind: 'pin', color, width, points: [point], caption: '' }])
    requestAnimationFrame(() => focus.current?.focus({ preventScroll: true }))
  }
  const pos = (e: PointerEvent<HTMLCanvasElement>) =>
    project(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())
  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (zoom.start(e)) return
    if (off || !e.isPrimary || e.button !== 0) return
    if (measures.working) {
      locate(undefined)
      measures.take(pos(e))
      return
    }
    if (marks.length >= markLimit || count + 2 > pointLimit) {
      setError('Limite de tracés atteinte. Retirez un élément pour continuer.')
      return
    }
    const p = pos(e)
    locate(undefined)
    if (kind === 'pin') {
      place(p)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { pointer: e.pointerId, mark: { kind, color, width, points: [p], caption: '' } }
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (zoom.move(e)) return
    const current = drag.current
    if (off || !image || !current || e.pointerId !== current.pointer) return
    const m = current.mark
    const point = pos(e)
    if (m.kind !== 'ink') m.points[1] = point
    else {
      const [x, y] = m.points[m.points.length - 1]
      if (Math.hypot(point[0] - x, point[1] - y) < 9) return
      if (m.points.length >= Math.min(pathLimit, pointLimit - count))
        m.points = m.points.filter((_, i) => !(i % 2))
      m.points.push(point)
    }
    paint(e.currentTarget, image, [...marks, m])
  }
  function finish(e: PointerEvent<HTMLCanvasElement>, cancel = false) {
    zoom.finish(e)
    const current = drag.current
    if (!current || current.pointer !== e.pointerId || !image) return
    if (!cancel) move(e)
    drag.current = undefined
    const m = current.mark
    const [a, b] = m.points[0]
    if (!off && !cancel && m.points.some(([x, y]) => Math.hypot(x - a, y - b) > 14)) {
      commit([...marks, m])
    } else paint(e.currentTarget, image, hidden ? [] : marks)
  }
  function save() {
    void run(async () => {
      if (!drawing.title.trim()) throw new Error('Donnez un titre à la version.')
      const result = await write<{ revision: number }>(endpoint, 'POST', {
        drawing,
        version: file.version,
      })
      toast.success('Version ' + result.revision + ' enregistrée')
      onClose()
    })
  }
  function exportFile(pdf: boolean) {
    if (!image || !patient) return
    void run(async () => {
      const jpeg = await pictureData(image, marks)
      const name = 'annotations-' + reference(patient.number) + '-' + file.date
      if (!pdf) {
        download(jpeg, 'image/jpeg', name + '.jpg')
        return
      }
      await downloadReport(
        {
          clinic,
          title: drawing.title.trim() || 'Photo annotée',
          subtitle:
            patientName(patient) +
            ' · ' +
            reference(patient.number) +
            ' · ' +
            (edited ? 'Brouillon' : start ? 'Version ' + start.revision : 'Aperçu'),
          author: 'Document préparé par ' + identity.user.name,
          blocks: [
            { pictures: [{ jpeg, caption: caption(file) }] },
            ...(pins.length
              ? [
                  {
                    heading: 'Repères',
                    text: pins.map((p, i) => i + 1 + '. ' + (p.caption || 'Sans légende')).join('\n'),
                  },
                ]
              : []),
            ...(measures.results.length
              ? [
                  {
                    heading: 'Mesures sur l’aperçu · démonstration sans usage diagnostique',
                    text:
                      measures.results.map((r) => r.title + ' · ' + r.label).join('\n') +
                      (marks.some((m) => m.kind === 'scale')
                        ? '\nDistances estimées d’après la référence saisie sur l’image.'
                        : ''),
                  },
                ]
              : []),
            ...(drawing.notes ? [{ heading: 'Observations', text: drawing.notes }] : []),
          ],
          notice: 'Photo fictive · Aperçu compressé avec annotations',
        },
        name,
      )
    })
  }
  return (
    <div className="photo-desk">
      <div className="desk-heading">
        <div>
          <b>{file.title}</b>
          <small>
            {formatDay(file.date)}
            {start
              ? ' · ' + (start.author || 'Équipe') + ' · ' + formatDay(start.createdAt, 'dd/LL à HH:mm')
              : ''}
          </small>
        </div>
        {history.versions.length > 0 && (
          <div className="desk-history">
            <History size={16} />
            <select
              aria-label="Historique des annotations"
              value={start?.revision ?? ''}
              onChange={(e) => change(Number(e.target.value))}
            >
              {!start && <option value="">Nouvelle version</option>}
              {history.versions.map((v) => (
                <option key={v.revision} value={v.revision}>
                  V{v.revision} · {v.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className="desk-body">
        <div className="work-surface">
          <div className="measure-switch">
            {!archived && (
              <div>
                <button type="button" aria-pressed={!measures.working} onClick={() => choose('arrow')}>
                  <PencilLine size={15} />
                  Dessiner
                </button>
                <button type="button" aria-pressed={measures.working} onClick={() => choose('distance')}>
                  <Ruler size={15} />
                  Mesurer
                </button>
              </div>
            )}
            {zoom.controls}
          </div>
          {!archived && (
            <div className="desk-tools">
              <div>
                {(measures.working ? measures.tools : tools).map(([k, label, Icon]) => (
                  <button
                    type="button"
                    key={k}
                    title={label}
                    aria-label={label}
                    disabled={hidden}
                    aria-pressed={kind === k}
                    onClick={() => choose(k)}
                  >
                    <Icon size={18} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <div className="pigments">
                {(Object.keys(pigments) as Mark['color'][]).map((c) => (
                  <button
                    key={c}
                    title={c}
                    aria-label={c}
                    disabled={hidden}
                    aria-pressed={color === c}
                    onClick={() => tint(c)}
                  >
                    <i style={{ background: pigments[c] }}>
                      {color === c && (
                        <Check
                          size={14}
                          color={c === 'Blanc' || c === 'Soleil' ? '#10274b' : 'white'}
                          strokeWidth={3}
                        />
                      )}
                    </i>
                  </button>
                ))}
              </div>
              <div>
                {([1, 2, 3] as const).map((w) => (
                  <button
                    key={w}
                    aria-label={'Épaisseur ' + w}
                    title={'Épaisseur ' + w}
                    aria-pressed={w === width}
                    disabled={hidden}
                    onClick={() => size(w)}
                  >
                    <Minus size={17} strokeWidth={w * 1.6} />
                  </button>
                ))}
              </div>
            </div>
          )}
          {!hidden && measures.help}
          <div
            ref={zoom.holder}
            style={zoom.style}
            className={
              'desk-photo' +
              (off ? ' disabled' : '') +
              (zoom.active ? ' magnified' : '') +
              (zoom.hand ? ' panning' : '')
            }
          >
            {!image && !error && <Working />}
            <div style={zoom.photo}>
              {image && (
                <canvas
                  ref={canvas}
                  aria-label="Photo à annoter"
                  tabIndex={archived ? -1 : 0}
                  onPointerDown={begin}
                  onPointerMove={move}
                  onPointerUp={(e) => finish(e)}
                  onPointerCancel={(e) => finish(e, true)}
                  onLostPointerCapture={(e) => finish(e, true)}
                  onBlur={() => locate(undefined)}
                  onKeyDown={(e) => {
                    if (off) return
                    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
                      e.preventDefault()
                      if (e.shiftKey) forward()
                      else back()
                      return
                    }
                    if (zoom.hand || (!measures.working && kind !== 'pin')) return
                    const origin: Point = cursor || [canvasScale / 2, canvasScale / 2]
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      place(origin)
                      return
                    }
                    if (!Object.hasOwn(directions, e.key)) return
                    e.preventDefault()
                    const [dx, dy] = directions[e.key]
                    const bound = (v: number) => Math.max(0, Math.min(canvasScale, v))
                    const step = e.shiftKey ? 600 : 100
                    locate([bound(origin[0] + step * dx), bound(origin[1] + step * dy)])
                  }}
                />
              )}
              {!hidden && measures.overlay}
              {cursor && (
                <i
                  className="desk-cursor"
                  style={{ left: cursor[0] / 100 + '%', top: cursor[1] / 100 + '%' }}
                />
              )}
            </div>
          </div>
          <div className="desk-tools desk-options">
            <button type="button" disabled={!marks.length} onClick={() => hide(!hidden)}>
              {hidden ? <Eye size={16} /> : <EyeOff size={16} />}
              {hidden ? 'Afficher les tracés' : 'Masquer les tracés'}
            </button>
            {!archived && (
              <div>
                <button
                  type="button"
                  title="Annuler"
                  aria-label="Annuler le tracé"
                  disabled={off || (!past.length && !measures.inProgress)}
                  onClick={back}
                >
                  <Undo2 size={17} />
                </button>
                <button
                  type="button"
                  title="Rétablir"
                  aria-label="Rétablir le tracé"
                  disabled={off || !future.length || measures.inProgress}
                  onClick={forward}
                >
                  <Redo2 size={17} />
                </button>
                <button
                  type="button"
                  title="Tout effacer"
                  aria-label="Effacer les tracés"
                  disabled={off || !marks.length}
                  onClick={() => ask(true)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </div>
          <p className="hint">
            {archived || hidden
              ? 'Aperçu compressé.'
              : zoom.hand
                ? 'Faites glisser la photo. Désactivez la main pour reprendre le tracé.'
                : measures.working
                  ? 'Placez les points au clic, au doigt ou avec les flèches puis Entrée.'
                  : kind === 'pin'
                    ? 'Cliquez sur la photo ou utilisez les flèches puis Entrée pour placer un repère.'
                    : 'Dessinez sur la photo avec la souris, au stylet ou au doigt.'}{' '}
            L’original est conservé.
          </p>
        </div>
        <aside className="desk-notes">
          <label className="field">
            Nom de la version
            <input
              value={drawing.title}
              readOnly={archived}
              maxLength={90}
              onChange={(e) => update({ ...drawing, title: e.target.value })}
            />
          </label>
          {measures.list}
          {pins.length > 0 && (
            <div className="desk-pins">
              <h3>Repères</h3>
              {pins.map(({ i, caption }, n) => (
                <div key={i}>
                  <b>{n + 1}</b>
                  <input
                    ref={n === pins.length - 1 ? focus : null}
                    aria-label={'Légende ' + (n + 1)}
                    placeholder="Ajouter une légende"
                    maxLength={120}
                    readOnly={archived}
                    value={caption}
                    onChange={(e) =>
                      update({
                        ...drawing,
                        marks: marks.map((m, j) => (j === i ? { ...m, caption: e.target.value } : m)),
                      })
                    }
                  />
                  {!archived && (
                    <button
                      type="button"
                      aria-label={'Retirer le repère ' + (n + 1)}
                      className="icon-btn"
                      onClick={() => commit(marks.filter((_, j) => i !== j))}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <label className="field">
            Observations
            <textarea
              rows={4}
              maxLength={1500}
              readOnly={archived}
              placeholder="Décrire ce que montrent les tracés…"
              value={drawing.notes}
              onChange={(e) => update({ ...drawing, notes: e.target.value })}
            />
          </label>
          <ErrorBox error={error} />
          {!archived && (
            <button
              className="btn"
              disabled={!edited || !image || busy || !drawing.title.trim() || measures.inProgress}
              onClick={save}
            >
              <Save size={16} />
              Enregistrer une version
            </button>
          )}
          <div className="button-row">
            <button
              type="button"
              className="btn light sm"
              disabled={busy || !image || measures.inProgress}
              onClick={() => exportFile(true)}
            >
              <FileDown size={16} />
              PDF annoté
            </button>
            <button
              type="button"
              className="btn light sm"
              disabled={busy || !image || measures.inProgress}
              onClick={() => exportFile(false)}
            >
              <Download size={15} />
              JPEG
            </button>
          </div>
          <p className="hint">Les exports incluent les tracés, même masqués.</p>
        </aside>
      </div>
      {clear && (
        <Confirm
          title="Retirer tous les tracés ?"
          label="Tout retirer"
          onClose={() => ask(false)}
          onConfirm={async () => {
            measures.reset()
            commit([])
          }}
        >
          Les repères et légendes de cette vue seront retirés. Les versions enregistrées restent
          disponibles.
        </Confirm>
      )}
    </div>
  )
}
