import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowUpRight,
  Route,
  CalendarCheck2,
  Check,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Files,
  History,
  LayoutGrid,
  MessagesSquare,
  Mail,
  NotebookPen,
  ScanLine,
  Truck,
  UserRound,
  Wallet,
} from 'lucide-react'
import { Modal } from '../components/Controls'
import { sectionPages } from '../lib/sectionPages'
import type { Role } from '../../shared/models'
export const sections = [
  { id: 'dossier', title: 'Dossier', icon: UserRound },
  { id: 'parcours', title: 'Parcours', icon: Route },
  { id: 'notes', title: 'Notes', icon: NotebookPen },
  { id: 'schema', title: 'Schéma dentaire', icon: ScanLine },
  { id: 'rdv', title: 'Rendez-vous', icon: CalendarCheck2 },
  { id: 'documents', title: 'Documents', icon: Files },
  { id: 'courriers', title: 'Courriers', icon: Mail },
  { id: 'finances', title: 'Finances', icon: Wallet },
  { id: 'accords', title: 'Accords', icon: FileCheck2 },
  { id: 'laboratoire', title: 'Laboratoire', icon: Truck },
  { id: 'famille', title: 'Famille', icon: MessagesSquare },
  { id: 'taches', title: 'Tâches', icon: ClipboardList },
  { id: 'historique', title: 'Historique', icon: History },
]
export const availableSections = (role: Role) =>
  sections.filter((s) => role !== 'assistant' || !['schema', 'parcours', 'courriers'].includes(s.id))
export function PatientSections({
  tab,
  change,
  role,
}: {
  tab: string
  change: (id: string) => void
  role: Role
}) {
  const strip = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const list = availableSections(role)
  const [ends, setEnds] = useState<number[]>([list.length])
  const pages = ends.at(-1) === list.length ? ends : [list.length]
  const [page, setPage] = useState(0)
  // Measure the label itself, independent of how much free space was distributed
  // to its button. Watch for both font loading and the compact mobile icons.
  useLayoutEffect(() => {
    const row = strip.current!
    const labels = [...row.querySelectorAll<HTMLElement>('.pt-caption')]
    const gap = parseFloat(getComputedStyle(row.firstElementChild!).columnGap) || 0
    const layout = () => {
      const room = row.clientWidth
      if (!room) return
      const next = sectionPages(
        labels.map((label) => Math.ceil(label.getBoundingClientRect().width)),
        room,
        gap,
      )
      setEnds((prior) => (prior.join() === next.join() ? prior : next))
    }
    const observer = new ResizeObserver(layout)
    observer.observe(row)
    for (const label of labels) observer.observe(label)
    layout()
    return () => observer.disconnect()
  }, [role, ends])

  function reveal(index: number) {
    const row = strip.current!
    const group = row.children[index] as HTMLElement | undefined
    if (!group) return
    row.scrollLeft = group.offsetLeft
    setPage(index)
  }
  useLayoutEffect(() => {
    const active = strip.current!.querySelector<HTMLElement>('[aria-pressed=true]')
    if (active) reveal(Number(active.parentElement!.dataset.page))
  }, [tab, ends])

  function moveFocus(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const buttons = [...e.currentTarget.querySelectorAll('button')]
    const current = buttons.indexOf(e.target as HTMLButtonElement)
    if (current < 0) return
    const target = { Home: 0, End: buttons.length - 1, ArrowLeft: current - 1, ArrowRight: current + 1 }
    if (!Object.hasOwn(target, e.key)) return
    e.preventDefault()
    const next = buttons[target[e.key as keyof typeof target]]
    if (next) next.focus({ preventScroll: true })
  }
  return (
    <div className="patient-sections">
      <button
        type="button"
        className="pt-pan"
        aria-label="Rubriques précédentes"
        title="Rubriques précédentes"
        disabled={page === 0}
        onClick={() => reveal(page - 1)}
      >
        <ChevronLeft size={17} />
      </button>
      <div
        ref={strip}
        className="tab-row detail-tabs"
        role="group"
        aria-label="Rubriques du dossier patient"
        onKeyDown={moveFocus}
        onScroll={(e) => {
          const row = e.currentTarget
          setPage(
            Math.max(0, Math.min(pages.length - 1, Math.round(row.scrollLeft / (row.clientWidth || 1)))),
          )
        }}
      >
        {pages.map((end, i) => (
          <div className="pt-sheet" key={i} data-page={i}>
            {list.slice(pages[i - 1] ?? 0, end).map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onFocus={() => reveal(i)}
                onClick={() => change(id)}
              >
                <span className="pt-caption">
                  <Icon size={16} />
                  {title}
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="pt-pan"
        aria-label="Rubriques suivantes"
        title="Rubriques suivantes"
        disabled={page === pages.length - 1}
        onClick={() => reveal(page + 1)}
      >
        <ChevronRight size={17} />
      </button>
      <button
        className="icon-btn"
        onClick={() => setOpen(true)}
        title="Toutes les rubriques"
        aria-label="Toutes les rubriques du dossier"
      >
        <LayoutGrid size={17} />
        <span>Rubriques</span>
      </button>
      {open && (
        <Modal title="Rubriques du dossier" icon={LayoutGrid} onClose={() => setOpen(false)} wide>
          <div className="patient-section-grid">
            {list.map(({ id, title, icon: Icon }, index) => (
              <button
                key={id}
                aria-pressed={tab === id}
                onClick={() => {
                  setOpen(false)
                  reveal(pages.findIndex((end) => end > index))
                  change(id)
                }}
              >
                <Icon size={18} />
                {title}
                {tab === id ? <Check size={16} /> : <ArrowUpRight size={15} />}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
