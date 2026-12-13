import { useId, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  CirclePlay,
  Copy,
  FlaskConical,
  Keyboard,
  Lightbulb,
  List,
  Search,
  SearchX,
  X,
} from 'lucide-react'
import { formatDay } from '../../shared/dates'
import { areas, currentGuide, guidesFor, searchGuides, type Guide } from '../lib/guidebook'
import { helpLink } from '../lib/helpRoute'
import { Modal } from '../components/Controls'
import { PatientPicker } from './PatientPicker'
import { useWorkspace } from './context'
import '../styles/help.css'

function ShareGuide({ id }: { id: string }) {
  const [state, set] = useState<'ready' | 'copied' | 'manual'>('ready')
  const link = window.location.origin + helpLink(id)
  useEffect(() => {
    if (state !== 'copied') return
    const handle = setTimeout(() => set('ready'), 2400)
    return () => clearTimeout(handle)
  }, [state])
  return (
    <>
      <button
        className="manual-share"
        title="Copier le lien du guide sans aucune donnée du cabinet"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            set('copied')
          } catch {
            set('manual')
          }
        }}
      >
        {state === 'copied' ? <Check size={16} /> : <Copy size={16} />}
        <span aria-live="polite">{state === 'copied' ? 'Lien copié' : 'Copier le lien'}</span>
      </button>
      {state === 'manual' && (
        <Modal title="Lien du guide" icon={Copy} onClose={() => set('ready')}>
          <label className="field">
            Lien à copier
            <input readOnly data-focus onFocus={(e) => e.target.select()} value={link} />
          </label>
          <p className="hint">
            Ce lien ouvre la fiche après connexion. Il ne contient aucune information du dossier.
          </p>
        </Modal>
      )}
    </>
  )
}

function GuideAction({ item, patient, close }: { item: Guide; patient?: string; close?: () => void }) {
  const navigate = useNavigate()
  const { openSearch } = useWorkspace()
  const [picker, show] = useState(false)
  const [choice, choose] = useState<string | null>(null)
  function action() {
    const id = patient || choice
    if (item.to.includes(':id') && !id) {
      show(true)
      return
    }
    close?.()
    if (item.to === 'search') {
      openSearch()
      return
    }
    navigate(item.to.replace(':id', id || ''))
  }
  return (
    <>
      <button className="btn manual-go" onClick={action}>
        {item.cta}
        <ArrowRight size={17} />
      </button>
      {picker && (
        <Modal
          title="Choisir le dossier"
          icon={BookOpen}
          onClose={() => show(false)}
          footer={
            <button className="btn" disabled={!choice} onClick={action}>
              {item.cta}
              <ArrowRight size={16} />
            </button>
          }
        >
          <div className="stack">
            <p className="hint">{item.title} · Ouvrez un dossier fictif pour poursuivre.</p>
            <PatientPicker value={choice} choose={choose} />
          </div>
        </Modal>
      )}
    </>
  )
}

export default function HelpDesk({ onClose, tour }: { onClose?: () => void; tour: () => void }) {
  const {
    identity: { user },
    clinic,
    patients,
  } = useWorkspace()
  const filterId = useId()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const guides = guidesFor(clinic.role, !!user.demoUntil)
  const context = currentGuide(guides, location.pathname, params)
  const activeId = location.pathname.match(/^\/app\/patients\/([^/]+)$/)?.[1]
  const patient = activeId && patients.find((p) => p.id === activeId && !p.archivedAt)?.id
  const [selection, select] = useState(context)
  const [text, find] = useState('')
  const [group, filter] = useState('')
  const [list, showList] = useState(false)
  const [manualSelection, pick] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const contents = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const match = searchGuides(group ? guides.filter((g) => g.area === group) : guides, text)
  const selected = onClose ? selection : context
  const item = match.includes(selected) && (!text.trim() || manualSelection) ? selected : match[0]
  const matches = (n: number) => n + ' fiche' + (n > 1 ? 's' : '')
  function open(guide: Guide) {
    if (onClose) select(guide)
    else setParams({ sujet: guide.id })
    pick(true)
    showList(false)
    requestAnimationFrame(() => {
      title.current?.focus({ preventScroll: true })
      if (window.matchMedia('(max-width:760px)').matches) {
        const container = title.current?.closest('.manual-shelf')
        container?.scrollIntoView({ block: 'start', behavior: 'instant' })
      }
    })
  }
  function change(q: string, group: string) {
    find(q)
    filter(group)
    pick(false)
    showList(true)
    contents.current?.scrollTo(0, 0)
  }
  useEffect(() => {
    const target = contents.current?.querySelector<HTMLElement>('[aria-current=true]')
    const root = contents.current
    if (target && root && root.clientHeight > 0) {
      const offset = target.getBoundingClientRect().top - root.getBoundingClientRect().top
      if (offset < 0 || offset + target.offsetHeight > root.clientHeight) root.scrollTop += offset - 66
    }
  }, [item, list])
  function walk() {
    onClose?.()
    tour()
  }
  const notice = (
    <div className="manual-disclaimer">
      <FlaskConical size={16} />
      <span>
        Patients fictifs uniquement. L’hébergement de données de santé n’est pas validé.
        {user.demoUntil ? ' Fin de la démo à ' + formatDay(user.demoUntil, 'HH:mm') + '.' : ''}
      </span>
    </div>
  )
  const library = (
    <div className={'manual-shelf' + (list ? ' browsing' : '')}>
      <section className="manual-index" aria-label="Sommaire des guides">
        <div className="manual-nav">
          <label className="search-field">
            <Search size={17} />
            <input
              ref={input}
              type="search"
              autoComplete="off"
              maxLength={120}
              placeholder="Chercher dans les guides"
              aria-label="Chercher dans les guides"
              value={text}
              onChange={(e) => change(e.target.value, group)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && match.length) {
                  e.preventDefault()
                  open(match[0])
                }
                if (e.key === 'Escape' && (text || group)) {
                  e.preventDefault()
                  change('', '')
                }
              }}
            />
          </label>
          <button
            className="manual-browse"
            onClick={() => showList(!list)}
            aria-expanded={list}
            aria-controls={filterId}
            aria-label={list ? 'Fermer le sommaire' : 'Guides'}
          >
            {list ? (
              <>
                <X size={15} />
                Fermer
              </>
            ) : (
              <>
                <List size={15} />
                Guides
              </>
            )}
          </button>
        </div>
        <div className="manual-filters" id={filterId}>
          <select
            aria-label="Filtrer par rubrique"
            value={group}
            onChange={(e) => change(text, e.target.value)}
          >
            <option value="">Toutes les rubriques</option>
            {areas
              .filter((a) => guides.some((g) => g.area === a))
              .map((a) => (
                <option key={a}>{a}</option>
              ))}
          </select>
          <div>
            <span role="status">{matches(match.length)}</span>
            {!!(group || text) && (
              <button
                className="link"
                onClick={() => {
                  change('', '')
                  input.current?.focus()
                }}
              >
                Tout afficher
              </button>
            )}
          </div>
        </div>
        <div className="manual-results" ref={contents}>
          {match.map((guide, i) => (
            <div key={guide.id}>
              {!group && !text && guide.area !== match[i - 1]?.area && <span>{guide.area}</span>}
              <button aria-current={item === guide || undefined} onClick={() => open(guide)}>
                {guide.title}
                <ChevronRight size={15} />
              </button>
            </div>
          ))}
          {!match.length && (
            <div className="manual-empty">
              <SearchX size={22} />
              <strong>Aucune fiche trouvée</strong>
              <p>Essayez un mot comme « photo » ou « agenda ».</p>
              <button
                className="link"
                onClick={() => {
                  change('', '')
                  input.current?.focus()
                }}
              >
                Supprimer les filtres
              </button>
            </div>
          )}
        </div>
      </section>
      {item ? (
        <article key={item.id} className="manual-article">
          <div className="manual-label">
            <strong>
              <BookOpen size={16} />
              {item.area}
            </strong>
            <ShareGuide id={item.id} />
          </div>
          <h2 ref={title} tabIndex={-1}>
            {item.title}
          </h2>
          <ol>
            {item.steps.map((line, i) => (
              <li key={line}>
                <span aria-hidden="true">{i + 1}</span>
                <p>{line}</p>
              </li>
            ))}
          </ol>
          <div className="manual-tip">
            <Lightbulb size={19} />
            <p>{item.tip}</p>
          </div>
          <div className="manual-ctas">
            <GuideAction item={item} patient={patient} close={onClose} />
            {item.story && (
              <a
                href={'/fonctionnalites/' + item.story}
                target="_blank"
                rel="noopener noreferrer"
                className="manual-example"
              >
                <CirclePlay size={17} />
                Voir un exemple <ArrowUpRight size={15} />
                <span className="sr-only">(nouvel onglet)</span>
              </a>
            )}
          </div>
          {onClose && (
            <a
              className="manual-full"
              href={helpLink(item.id)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ouvrir cette fiche dans un nouvel onglet <ArrowUpRight size={14} />
            </a>
          )}
        </article>
      ) : (
        <div className="manual-article manual-fallback">
          <BookOpen size={30} />
          <p>Parcourez les rubriques ou effacez votre recherche pour retrouver tous les guides.</p>
        </div>
      )}
    </div>
  )
  if (onClose)
    return (
      <Modal title="Aide du cabinet" icon={BookOpen} wide="large" onClose={onClose}>
        <div className="manual-overlay">
          {library}
          <div className="manual-after">
            <button className="link" onClick={walk}>
              <CirclePlay size={16} />
              Commencer la visite
            </button>
            <Link className="link" to={helpLink(item?.id ?? context.id)} onClick={onClose}>
              Centre d’aide <ArrowRight size={15} />
            </Link>
          </div>
          {notice}
        </div>
      </Modal>
    )
  return (
    <div className="manual-page">
      <div className="manual-cover">
        <div>
          <span>
            <BookOpen size={17} />
            {matches(guides.length)} pratiques
          </span>
          <h1>
            Le guide <em>du cabinet.</em>
          </h1>
          <div>
            <button className="btn dark sm" onClick={walk}>
              <CirclePlay size={17} />
              Commencer la visite
            </button>
            <button
              className="btn light sm"
              onClick={() => {
                change('', '')
                open(guides.find((g) => g.id === 'clavier')!)
              }}
            >
              <Keyboard size={17} />
              Raccourcis
            </button>
          </div>
        </div>
      </div>
      {params.get('sujet') && params.get('sujet') !== context.id && (
        <p className="manual-unavailable" role="status">
          Cette fiche est introuvable ou indisponible avec votre accès. Choisissez un autre guide.
        </p>
      )}
      {library}
      {notice}
    </div>
  )
}
