import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Eye,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  builtIn,
  customLimit,
  paints,
  reasonColors,
  reasonKey,
  reasonSchema,
  reasons,
  visitKinds,
  type Reason,
} from '../../shared/reasons'
import { timeText } from '../../shared/planning'
import { splitTime } from '../../shared/passages'
import { PassageInfo, PassagePicker } from './PassagePicker'
import { Confirm, ErrorBox, Modal } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'
import '../styles/reasons.css'

const fresh: Reason = { name: '', length: 30, color: 'lagoon', hidden: false }
function Preview({ item }: { item: Reason }) {
  const duration = Number.isFinite(item.length) ? Math.max(10, Math.min(240, item.length)) : 30
  const start = 9 * 60,
    interval = duration > 120 ? 60 : duration > 60 ? 30 : 15
  return (
    <div className="reason-preview" aria-hidden="true">
      <div className="reason-page">
        <div>
          <CalendarDays size={16} />
          Fauteuil 1<span>Agenda</span>
        </div>
        <div className="reason-intervals">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i}>{timeText(start + i * interval)}</div>
          ))}
          <div
            className={'reason-example ' + item.color}
            style={{ height: Math.max(27, Math.min(100, (duration * 25) / interval)) + '%' }}
          >
            <b>{item.name.trim() || 'Votre motif'}</b>
            <small>
              {timeText(start)} – {timeText(start + duration)} · {duration} min
            </small>
            {splitTime(item) && (
              <i className="reason-passages">
                {item.passages?.map((p) => (
                  <i
                    key={p.start}
                    style={{
                      top: (p.start / duration) * 100 + '%',
                      height: ((p.end - p.start) / duration) * 100 + '%',
                    }}
                  />
                ))}
              </i>
            )}
          </div>
        </div>
      </div>
      <div className={'reason-dial ' + item.color}>
        <svg viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="28" opacity=".17" stroke="currentColor" strokeWidth="4" />
          <circle
            cx="32"
            cy="32"
            r="28"
            pathLength="60"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={Math.min(duration, 60) + ' 60'}
            transform="rotate(-90 32 32)"
          />
          <path
            d="M32 16V32L43 38"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  )
}
type Edit = { version: number; original?: Reason }
function Editor({
  edit,
  close,
  complete,
}: {
  edit: Edit
  close: () => void
  complete: (r: Reason) => void
}) {
  const { clinic } = useWorkspace()
  const { version, original } = edit
  const [item, show] = useState(original ?? fresh)
  const [confirm, ask] = useState(false)
  const { busy, error, setError, run } = useAction()
  const write = useWrite()
  const defaults = original && builtIn(original.name) ? visitKinds[original.name] : null
  const old = version !== clinic.version && !busy
  function patch(next: Partial<Reason>) {
    show((prev) => ({
      ...prev,
      ...(next.length !== undefined && next.length !== prev.length ? { passages: null } : {}),
      ...next,
    }))
    setError('')
  }
  async function persist(motif: Reason) {
    if (version !== clinic.version)
      throw new Error('Les réglages du cabinet ont changé. Rouvrez ce motif avant de continuer.')
    await write('/motifs', 'PUT', { version, create: !original, motif })
    toast.success(
      !original
        ? 'Motif ajouté'
        : motif.hidden
          ? 'Motif archivé'
          : original.hidden
            ? 'Motif réactivé'
            : 'Motif mis à jour',
    )
    complete(motif)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void run(async () => {
      const result = reasonSchema.safeParse({ ...item, hidden: false })
      if (!result.success)
        throw new Error(
          'Saisissez un intitulé de 2 à 38 caractères et une durée de 10 à 240 minutes, par pas de 5.',
        )
      const motif = result.data
      if (!original && reasons(clinic.settings).some((m) => reasonKey(m.name) === reasonKey(motif.name)))
        throw new Error('Ce nom existe déjà. Vérifiez aussi les motifs archivés.')
      await persist(motif)
    })
  }
  return (
    <>
      <Modal
        title={!original ? 'Nouveau motif' : item.hidden ? 'Réactiver le motif' : 'Modifier le motif'}
        onClose={() => {
          if (!busy) close()
        }}
        icon={Palette}
        wide
        footer={
          <>
            <button className="btn light" type="button" onClick={close} disabled={busy}>
              Annuler
            </button>
            <button className="btn" form="reason-editor" disabled={busy || old}>
              <Check size={16} />
              {item.hidden ? 'Réactiver' : original ? 'Enregistrer' : 'Ajouter le motif'}
            </button>
          </>
        }
      >
        <form id="reason-editor" onSubmit={submit} className="reason-edit">
          <div className="stack">
            {original ? (
              <h3>{original.name}</h3>
            ) : (
              <label className="field">
                Nom du motif
                <input
                  data-focus
                  required
                  value={item.name}
                  minLength={2}
                  maxLength={38}
                  placeholder="Ex. Suivi numérique"
                  onChange={(e) => patch({ name: e.target.value })}
                />
                <small>Utilisez un intitulé commun à tous les patients.</small>
              </label>
            )}
            <div className="field">
              <label htmlFor="reason-length">Durée proposée (min)</label>
              <div className="reason-step">
                <button
                  type="button"
                  aria-label="Retirer cinq minutes"
                  disabled={item.length <= 10}
                  onClick={() => patch({ length: Math.max(10, item.length - 5) })}
                >
                  <Minus size={16} />
                </button>
                <input
                  id="reason-length"
                  type="number"
                  required
                  min={10}
                  max={240}
                  step={5}
                  value={item.length || ''}
                  onChange={(e) => patch({ length: +e.target.value })}
                />
                <button
                  type="button"
                  aria-label="Ajouter cinq minutes"
                  disabled={item.length >= 240}
                  onClick={() => patch({ length: Math.min(240, Math.max(10, item.length + 5)) })}
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
            <fieldset className="reason-colors">
              <legend>Couleur · {paints[item.color]}</legend>
              <div>
                {reasonColors.map((key) => (
                  <label key={key} className={key} title={paints[key]}>
                    <input
                      type="radio"
                      name="color"
                      checked={key === item.color}
                      aria-label={paints[key]}
                      onChange={() => patch({ color: key })}
                    />
                    {key === item.color && <Check size={15} strokeWidth={3} />}
                  </label>
                ))}
              </div>
            </fieldset>
            {defaults ? (
              <button
                className="link inline-icon"
                disabled={
                  item.length === defaults.length && item.color === defaults.color && !splitTime(item)
                }
                type="button"
                onClick={() => patch({ ...defaults, passages: null })}
              >
                <RotateCcw size={15} />
                Réglages d’origine
              </button>
            ) : original && !original.hidden ? (
              <button
                className="link inline-icon"
                disabled={busy || old}
                type="button"
                onClick={() => ask(true)}
              >
                <Archive size={15} />
                Archiver ce motif
              </button>
            ) : null}
          </div>
          <div className="reason-edit-view">
            <Preview item={item} />
            <p>
              La durée reste modifiable lors de la réservation. Les séances déjà planifiées conservent
              leurs horaires.
            </p>
          </div>
          <PassagePicker catalogue value={item} change={(passages) => patch({ passages })} />
          {(old || error) && (
            <div className="full">
              <ErrorBox
                error={
                  old
                    ? 'Les réglages ont changé. Fermez puis rouvrez le motif pour voir la dernière version.'
                    : error
                }
              />
            </div>
          )}
        </form>
      </Modal>
      {original && confirm && (
        <Confirm
          title="Archiver ce motif ?"
          label="Archiver"
          onClose={() => ask(false)}
          onConfirm={() => persist({ ...original, hidden: true })}
        >
          « {original.name} » disparaîtra des nouveaux rendez-vous. Les séances prévues, les demandes en
          attente et les propositions déjà envoyées resteront disponibles.
        </Confirm>
      )}
    </>
  )
}

export function Reasons() {
  const { clinic } = useWorkspace()
  const all = reasons(clinic.settings)
  const [highlight, setHighlight] = useState('Contrôle')
  const [edit, open] = useState<Edit>()
  const [archive, filter] = useState(false)
  const [text, search] = useState('')
  const archived = all.filter((m) => m.hidden).length
  const personal = all.filter((m) => !builtIn(m.name)).length
  const matches = all.filter(
    (m) => m.hidden === archive && reasonKey(m.name + ' ' + paints[m.color]).includes(reasonKey(text)),
  )
  const selected = matches.find((m) => m.name === highlight) ?? matches[0]
  const complete = (m: Reason) => {
    search('')
    filter(false)
    setHighlight(m.name)
    open(undefined)
  }
  return (
    <section className="reason-area">
      <header>
        <div>
          <h2>Motifs de rendez-vous</h2>
          <p>Préparez les durées et les couleurs que toute l’équipe retrouvera dans l’agenda.</p>
        </div>
        <button
          className="btn"
          disabled={personal >= customLimit}
          onClick={() => open({ version: clinic.version })}
        >
          <Plus size={17} />
          Nouveau motif
        </button>
      </header>
      {personal >= customLimit && (
        <p className="hint">
          Les 60 motifs du cabinet sont utilisés. Vous pouvez réactiver les motifs archivés.
        </p>
      )}
      <div className="reason-workbench">
        <div className="panel reason-catalogue">
          <div className="reason-toolbar">
            <div className="switch-view">
              <button
                aria-pressed={!archive}
                onClick={() => {
                  filter(false)
                  search('')
                }}
              >
                Actifs · {all.length - archived}
              </button>
              <button
                aria-pressed={archive}
                onClick={() => {
                  filter(true)
                  search('')
                }}
              >
                Archivés · {archived}
              </button>
            </div>
            <div>
              <Search size={16} />
              <input
                aria-label="Rechercher un motif"
                placeholder="Nom, couleur…"
                value={text}
                type="search"
                onChange={(e) => search(e.target.value)}
              />
            </div>
          </div>
          {!matches.length && <p>{text ? 'Aucun motif trouvé.' : 'Aucun motif archivé.'}</p>}
          {matches.map((m) => (
            <button
              key={m.name}
              className={'reason-line' + (m.name === selected?.name ? ' is-current' : '')}
              onMouseEnter={() => setHighlight(m.name)}
              onFocus={() => setHighlight(m.name)}
              onClick={() => open({ version: clinic.version, original: m })}
            >
              <i className={m.color} />
              <span>
                <b>
                  <span className="sr-only">{archive ? 'Réactiver ' : 'Modifier '}</span>
                  {m.name}
                </b>
                {!builtIn(m.name) && <small>Cabinet</small>}
                {splitTime(m) && <small>Passages</small>}
              </span>
              <span>
                <Clock3 size={14} />
                {m.length} min
              </span>
              <em className={m.color}>{paints[m.color]}</em>
              {archive ? <ArchiveRestore size={16} /> : <ChevronRight size={16} />}
            </button>
          ))}
        </div>
        <aside className="panel">
          {selected && (
            <>
              <div>
                <Eye size={16} />
                Aperçu de l’agenda
              </div>
              <Preview item={selected} />
              <PassageInfo value={selected} />
            </>
          )}
          <div className="reason-foot">
            <h3>{archive ? 'Conservez l’historique' : 'À la prise de rendez-vous'}</h3>
            <p>
              {archive
                ? 'Les motifs archivés restent attachés aux rendez-vous et aux demandes en cours. Sélectionnez un motif pour le réactiver.'
                : 'Utilisez le raccourci Ctrl K ou ⌘ K et essayez cette commande avec un nom de votre cabinet.'}
            </p>
            {selected && !archive && <code>RDV {selected.name} Louise mardi à 14 h</code>}
            <Link to="/app/agenda" className="link inline-icon">
              Ouvrir l’agenda <ArrowUpRight size={15} />
            </Link>
          </div>
        </aside>
      </div>
      {edit && <Editor edit={edit} close={() => open(undefined)} complete={complete} />}
    </section>
  )
}
