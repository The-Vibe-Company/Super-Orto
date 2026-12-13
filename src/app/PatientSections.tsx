import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Route,
  CalendarCheck2,
  Check,
  ClipboardList,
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
  useEffect(() => {
    const el = strip.current!
    const position = () => {
      const button = el.querySelector<HTMLButtonElement>('[aria-pressed=true]')
      if (!button) return
      const { left, width } = button.getBoundingClientRect()
      const edge = el.getBoundingClientRect().left
      if (left < edge || left + width > edge + el.clientWidth || tab === 'dossier')
        el.scrollLeft += left - edge - (el.clientWidth - width) / 2
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(el)
    return () => observer.disconnect()
  }, [tab])
  return (
    <div className="patient-sections">
      <div ref={strip} className="tab-row detail-tabs">
        {list.map(({ id, title, icon: Icon }) => (
          <button key={id} aria-pressed={tab === id} onClick={() => change(id)}>
            <Icon size={16} />
            {title}
          </button>
        ))}
      </div>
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
            {list.map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                aria-pressed={tab === id}
                onClick={() => {
                  setOpen(false)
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
