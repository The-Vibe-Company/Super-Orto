import { useState } from 'react'
import { Check, Images, PanelLeftClose, PanelLeftOpen, SlidersHorizontal, Sun } from 'lucide-react'
import { Modal } from '../components/Controls'
import { Link } from 'react-router-dom'
import { useWorkspace } from './context'
import {
  AlarmClock,
  ArrowLeft,
  ArrowRight,
  BookHeart,
  Box,
  Boxes,
  CalendarCheck,
  CalendarPlus2,
  ClipboardList,
  CreditCard,
  FlaskConical,
  ListChecks,
  MailOpen,
  Pin,
  Plus,
  ReceiptText,
  Route,
  Settings2,
  Star,
  Ticket,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import '../styles/first-day.css'

type Shortcut = { path: string; label: string; icon: LucideIcon; owner?: boolean; doctor?: boolean }
const choices: Shortcut[] = [
  { path: 'patients?groupe=jour', label: 'Patients du jour', icon: UsersRound },
  { path: 'agenda?vue=jour&par=praticien', label: 'Par praticien', icon: CalendarCheck },
  { path: 'disponibilites', label: 'Disponibilités', icon: CalendarCheck },
  { path: 'passages', label: 'Passages du praticien', icon: Route },
  { path: 'taches?vue=waiting', label: 'Liste d’attente', icon: AlarmClock },
  { path: 'familles/premiere-visite', label: 'Premières visites', icon: CalendarPlus2 },
  { path: 'familles?vue=homes', label: 'Foyers et fratries', icon: UsersRound },
  { path: 'familles?vue=forms', label: 'Questionnaires', icon: ClipboardList },
  { path: 'briefing', label: 'Briefing d’équipe', icon: ClipboardList },
  { path: 'departs', label: 'Départs', icon: Ticket },
  { path: 'plan', label: 'Cabinet en 3D', icon: Box },
  { path: 'liaison', label: 'Cahier de liaison', icon: BookHeart },
  { path: 'correspondants/courriers', label: 'Courriers', icon: MailOpen, doctor: true },
  { path: 'laboratoire?vue=check', label: 'Suivi du labo', icon: FlaskConical },
  { path: 'stock?vue=low', label: 'Stock à vérifier', icon: Boxes },
  { path: 'accords', label: 'Prise en charge', icon: ListChecks },
  { path: 'finances?vue=cash', label: 'Caisse', icon: Wallet },
  { path: 'finances?vue=dues', label: 'Échéances', icon: ReceiptText },
  { path: 'finances?vue=treasury', label: 'Trésorerie', icon: CreditCard, owner: true },
]
const limit = 5
function loadPins() {
  try {
    const raw: unknown = JSON.parse(stored('favorites') || '[]')
    return Array.isArray(raw)
      ? Array.from(
          new Set(
            raw.filter((k): k is string => typeof k === 'string' && choices.some((c) => c.path === k)),
          ),
        ).slice(0, limit)
      : []
  } catch {
    return []
  }
}

const themes = [
  { id: 'riviera', title: 'Côte d’Azur', subtitle: 'La baie au soleil du matin' },
  { id: 'crystal', title: 'Cristal', subtitle: 'L’aligneur à fleur d’eau' },
  { id: 'compact', title: 'Essentiel', subtitle: 'Un accueil plus compact, sans image' },
] as const
export type Theme = (typeof themes)[number]['id']
function stored(key: string) {
  try {
    return localStorage.getItem('orto.' + key)
  } catch {
    return null
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem('orto.' + key, value)
  } catch {
    /* Settings remain available in memory. */
  }
}
export function useAppearance() {
  const [theme, select] = useState<Theme>(
    () => themes.find((t) => t.id === stored('theme'))?.id ?? 'riviera',
  )
  const [narrow, set] = useState(() => stored('rail') === 'true')
  const [show, open] = useState(false)
  const [edit, configure] = useState(false)
  const [pins, setPins] = useState(loadPins)
  const { clinic } = useWorkspace()
  const allowed = choices.filter(
    (c) => (!c.owner || clinic.role === 'owner') && (!c.doctor || clinic.role !== 'assistant'),
  )
  const selected = pins.flatMap((path) => allowed.filter((c) => c.path === path))
  const update = (items: Shortcut[]) => {
    const paths = items.map((c) => c.path)
    setPins(paths)
    save('favorites', JSON.stringify(paths))
  }
  function move(i: number, by: number) {
    const next = [...selected]
    next.splice(i + by, 0, ...next.splice(i, 1))
    update(next)
  }
  const label = narrow ? 'Développer le menu' : 'Réduire le menu'
  function toggle() {
    set(!narrow)
    save('rail', String(!narrow))
  }
  return {
    theme,
    narrow,
    customize: () => {
      configure(false)
      open(true)
    },
    shortcuts: selected.length > 0 && (
      <nav className="day-pins" aria-label="Mes raccourcis">
        {selected.map(({ path, label, icon: Icon }) => (
          <Link key={path} to={'/app/' + path}>
            <Icon size={16} />
            {label}
          </Link>
        ))}
        <button
          type="button"
          aria-label="Modifier mes raccourcis"
          onClick={() => {
            configure(true)
            open(true)
          }}
        >
          <Settings2 size={17} />
        </button>
      </nav>
    ),
    toggle: (
      <button
        type="button"
        className="icon-btn rail-toggle"
        title={label}
        aria-label={label}
        onClick={toggle}
      >
        {narrow ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
      </button>
    ),
    picker:
      show &&
      (edit ? (
        <Modal title="Mes raccourcis" onClose={() => open(false)} icon={Pin}>
          <p className="hint">Épinglez jusqu’à cinq accès au-dessus du planning, sur cet appareil.</p>
          <div className="pins-selected">
            {selected.map(({ path, label, icon: Icon }, i) => (
              <div key={path}>
                <Icon size={16} />
                <b>{label}</b>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Avancer ' + label}
                  disabled={!i}
                  onClick={() => move(i, -1)}
                >
                  <ArrowLeft size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Reculer ' + label}
                  disabled={i === selected.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Retirer ' + label}
                  onClick={() => update(selected.filter((c) => c.path !== path))}
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
          <div className="pins-options">
            {allowed
              .filter((c) => !pins.includes(c.path))
              .map((c) => (
                <button
                  type="button"
                  key={c.path}
                  disabled={selected.length >= limit}
                  onClick={() => update([...selected, c])}
                >
                  <Plus size={14} />
                  {c.label}
                </button>
              ))}
          </div>
          <div className="button-row">
            <button type="button" className="btn light" onClick={() => configure(false)}>
              Ambiance
            </button>
            <button type="button" className="btn" onClick={() => open(false)}>
              Terminer
            </button>
          </div>
        </Modal>
      ) : (
        <Modal title="Personnaliser mon espace" onClose={() => open(false)} icon={SlidersHorizontal}>
          <p className="hint">Choisissez l’ambiance du tableau de bord sur cet appareil.</p>
          <div className="theme-picker">
            {themes.map((t) => (
              <button
                type="button"
                key={t.id}
                aria-pressed={t.id === theme}
                onClick={() => {
                  select(t.id)
                  save('theme', t.id)
                  open(false)
                }}
              >
                <span className={'sample-scene scene-' + t.id}>
                  {t.id === 'compact' && <Sun size={20} />}
                </span>
                <span>
                  <b>{t.title}</b>
                  <small>{t.subtitle}</small>
                </span>
                {theme === t.id && <Check size={18} />}
              </button>
            ))}
          </div>
          <button type="button" className="edit-pins" onClick={() => configure(true)}>
            <Star size={16} />
            Mes raccourcis{' '}
            <span>
              {selected.length} / {limit}
            </span>
            <ArrowRight size={16} />
          </button>
        </Modal>
      )),
  }
}
export function ThemeButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Personnaliser mon espace"
      className="scene-switch"
      aria-label="Personnaliser mon espace"
    >
      <Images size={17} />
    </button>
  )
}
