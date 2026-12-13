import { useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LayoutGrid,
  ListChecks,
  UserRound,
  Users,
  X,
  type LucideIcon,
  CheckCircle2,
} from 'lucide-react'
import { Brand } from './Brand'
import '../styles/showcase.css'

// The sample agenda only needs a Monday in Paris. UTC day offsets keep its
// local-date labels stable across the change to and from daylight saving time.
const capitalize = (label: string) => label[0].toLocaleUpperCase('fr') + label.slice(1)
function previewWeek(offset: number) {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    timeZone: 'Europe/Paris',
  }).formatToParts(new Date())
  const part = (kind: string) => Number(parts.find((p) => p.type === kind)?.value)
  const base = new Date(Date.UTC(part('year'), part('month') - 1, part('day')))
  const shift = offset * 7 - ((base.getUTCDay() + 6) % 7)
  return Array.from({ length: 5 }, (_, i) => new Date(base.getTime() + (shift + i) * 86400000))
}
const label = (day: Date, options: Intl.DateTimeFormatOptions) =>
  capitalize(day.toLocaleDateString('fr-FR', { timeZone: 'UTC', ...options }))
const time = (minute: number) =>
  String(9 + Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0')

const visits = [
  ['Jade Martin', 'Contrôle', 'blue', 0, 0, 45],
  ['Sacha Robin', 'Pose de bagues', 'lilac', 1, 15, 60],
  ['Lou Colin', 'Bilan initial', 'mint', 2, 0, 45],
  ['Alice Petit', 'Aligneurs', 'apricot', 3, 30, 45],
  ['Léon Bernard', 'Contrôle', 'blue', 4, 0, 45],
  ['Tom Robert', 'Bilan initial', 'mint', 0, 60, 60],
  ['Louise Moreau', 'Suivi', 'blue', 1, 90, 45],
  ['Inès Masson', 'Pose de bagues', 'lilac', 2, 60, 75],
  ['Gabriel Henry', 'Contention', 'rose', 3, 90, 60],
  ['Ambre Michel', 'Aligneurs', 'apricot', 4, 60, 60],
  ['Lina Dupuis', 'Aligneurs', 'apricot', 0, 150, 45],
  ['Oscar Huet', 'Bilan initial', 'mint', 1, 150, 60],
  ['Anna Dumont', 'Contrôle', 'blue', 2, 150, 45],
  ['Max Noël', 'Bilan initial', 'mint', 3, 165, 45],
  ['Yanis Simon', 'Contention', 'rose', 4, 135, 45],
] as const
const sections = ['Agenda', 'Patients', 'Salle d’attente', 'À faire'] as const
const icons: LucideIcon[] = [CalendarDays, Users, LayoutGrid, ListChecks]
const tasks = [
  'Rappeler la famille Robin',
  'Préparer le dossier de Lou Colin',
  'Vérifier la réception des aligneurs',
  'Confirmer le bilan de Tom Robert',
]

export function Showcase({ onJade }: { onJade: (step: number) => void }) {
  const [offset, setOffset] = useState(0)
  const [section, setSection] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  const [here, setHere] = useState<string[]>(['0-2'])
  const [done, setDone] = useState<number[]>([2])
  const days = previewWeek(offset)
  const selected = active === null ? null : visits[active]
  const arrived = (i: number) => here.includes(offset + '-' + i)
  const change = (i: number) => {
    setSection(i)
    setActive(null)
  }
  return (
    <section id="apercu" className="showcase" aria-label="Aperçu interactif du cabinet fictif">
      <div className="show-window">
        <aside className="show-side">
          <Brand small />
          <div className="show-menu">
            {sections.map((v, i) => {
              const Icon = icons[i]
              return (
                <button
                  type="button"
                  className={section === i ? 'on' : ''}
                  key={v}
                  onClick={() => change(i)}
                >
                  <Icon size={17} />
                  {v}
                </button>
              )
            })}
          </div>
          <span className="show-demo">
            <span />
            Données fictives
          </span>
        </aside>
        <div className="show-screen">
          <div className="show-head">
            <div className="show-title">
              <h3>
                {section === 0 ? label(days[2], { month: 'long', year: 'numeric' }) : sections[section]}
              </h3>
              {section === 0 && (
                <div className="show-controls">
                  <button
                    onClick={() => {
                      setOffset(offset - 1)
                      setActive(null)
                    }}
                    aria-label="Semaine précédente"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    onClick={() => {
                      setOffset(offset + 1)
                      setActive(null)
                    }}
                    aria-label="Semaine suivante"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>
            <div className="show-actions">
              {section === 0 && (
                <button
                  className="show-today"
                  onClick={() => {
                    setOffset(0)
                    setActive(null)
                  }}
                >
                  Aujourd’hui
                </button>
              )}
              <span className="show-profile">CM</span>
            </div>
          </div>
          {section === 0 ? (
            <div className="show-calendar">
              <div className="show-days">
                <div>
                  <Clock3 size={15} />
                </div>
                {Array.from({ length: 5 }, (_, i) => (
                  <div key={i} className={i === 2 ? 'focus' : ''}>
                    {label(days[i], { weekday: 'short' }).replace('.', '')} <b>{days[i].getUTCDate()}</b>
                  </div>
                ))}
              </div>
              <div className="show-week">
                <div className="show-hours">
                  {[9, 10, 11, 12].map((h) => (
                    <span key={h}>{h.toString().padStart(2, '0')}:00</span>
                  ))}
                </div>
                {[0, 1, 2, 3, 4].map((d) => (
                  <div key={d} className="show-col">
                    {visits.map(
                      ([name, reason, color, day, start, duration], i) =>
                        day === d && (
                          <button
                            key={i}
                            className={'show-visit ' + color}
                            style={{ top: start * 1.52 + 4, height: duration * 1.52 - 7 }}
                            onClick={() => setActive(i)}
                          >
                            <b>{name}</b>
                            <span>
                              {time(start)} · {reason}
                            </span>
                            {arrived(i) && <CheckCircle2 size={13} />}
                          </button>
                        ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : section === 3 ? (
            <div className="show-list">
              {tasks.map((v, i) => (
                <button
                  key={v}
                  onClick={() => setDone(done.includes(i) ? done.filter((j) => i !== j) : [...done, i])}
                  className={done.includes(i) ? 'done' : ''}
                >
                  <span className="show-check">{done.includes(i) && <Check size={14} />}</span>
                  {v}
                </button>
              ))}
            </div>
          ) : (
            <div className="show-list">
              {visits.map(
                ([name, reason, color, , start], i) =>
                  (section === 1 || arrived(i)) && (
                    <button key={name} onClick={() => setActive(i)}>
                      <span className={'show-avatar ' + color}>
                        {name
                          .split(' ')
                          .map((n) => n[0])
                          .join('')}
                      </span>
                      <b>{name}</b>
                      <span>{reason}</span>
                      <small>{time(start)}</small>
                      <ChevronRight size={16} />
                    </button>
                  ),
              )}
              {section === 2 && !visits.some((_, i) => arrived(i)) && (
                <p>Aucun patient en attente. Ouvrez un rendez-vous pour signaler une arrivée.</p>
              )}
            </div>
          )}
          {selected && active !== null && (
            <div className="show-shade" onClick={() => setActive(null)}>
              <div
                className="show-card"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-label="Détail du rendez-vous"
                onKeyDown={(e) => e.key === 'Escape' && setActive(null)}
              >
                <button
                  autoFocus
                  className="icon-btn"
                  onClick={() => setActive(null)}
                  aria-label="Fermer"
                >
                  <X size={18} />
                </button>
                <span className={'show-avatar ' + selected[2]}>
                  <UserRound size={20} />
                </span>
                <h3>{selected[0]}</h3>
                <p>
                  {selected[1]} · {selected[5]} min
                </p>
                <div>
                  <CalendarDays size={16} />
                  {label(days[selected[3]], { weekday: 'long', day: 'numeric', month: 'long' })} à{' '}
                  {time(selected[4])}
                </div>
                <button
                  className="btn"
                  onClick={() => {
                    setHere(
                      arrived(active)
                        ? here.filter((item) => item !== offset + '-' + active)
                        : [...here, offset + '-' + active],
                    )
                    if (active === 0) onJade(arrived(active) ? 2 : 1)
                    change(2)
                  }}
                >
                  <Check size={17} />
                  {arrived(active) ? 'Prendre en charge' : 'Signaler l’arrivée'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
