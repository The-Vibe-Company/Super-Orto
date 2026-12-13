import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { timeText } from '../../shared/planning'
import { RouteBoard } from './RouteBoard'
import { illustratedDay, practiceName } from './sample'
import { stepAt } from './rounds'
import './duo.css'

const days = [illustratedDay(1), illustratedDay(2)] as const
const portraits = ['left top', 'right bottom']
export default function TwoChairs() {
  const [choice, choose] = useState(1)
  const [minute, jump] = useState(540)
  const board = days[choice]
  const first = board.visits.slice(0, 2)
  const { current: active } = stepAt(board, minute)
  function setChoice(index: number) {
    if (choice === index) return
    const target =
      active &&
      days[index].sequence.find((p) => p.visit.id === active.visit.id && p.part === active.part)
    jump(target && active ? target.start + (minute - active.start) : board.start)
    choose(index)
  }
  return (
    <div className="duo-demo" data-chairs={board.chairs.length}>
      <div className="duo-scene">
        <div className="duo-intro">
          <div className="duo-heading">
            <h3>
              Neuf rendez-vous, <em>un praticien.</em>
            </h3>
            <p>Gardez les mêmes séances et changez le nombre de fauteuils.</p>
          </div>
          <div className="duo-choice" role="group" aria-label="Nombre de fauteuils">
            {days.map((b, i) => {
              const finish = Math.max(...b.assigned.map((v) => v.minute + v.length))
              return (
                <button key={i} type="button" aria-pressed={i === choice} onClick={() => setChoice(i)}>
                  <span>
                    {i === 0 ? '1 fauteuil' : '2 fauteuils'}
                    <i>{i === choice && <Check size={11} strokeWidth={3} />}</i>
                  </span>
                  <strong>Fin à {timeText(finish)}</strong>
                </button>
              )
            })}
          </div>
          <div className="duo-early">
            <strong>Premières séances</strong>
            {first.map((v, i) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={active?.visit.id === v.id}
                onClick={() => jump(board.sequence.find((p) => p.visit === v)!.start)}
                data-station={v.chair}
              >
                <i style={{ backgroundPosition: portraits[i] }} />
                <span>
                  <b>{practiceName(v.patientId!)}</b>
                  <small>
                    {timeText(v.minute)} – {timeText(v.minute + v.length)}
                  </small>
                </span>
                <span className="duo-label">F{v.chair}</span>
                <ChevronRight size={14} />
              </button>
            ))}
            <p>
              {choice
                ? 'Le praticien rejoint Zoé à 9 h 10, puis revient auprès de Jade à 9 h 30.'
                : 'Zoé s’installe après le départ de Jade, à 9 h 40.'}
            </p>
          </div>
        </div>
        <RouteBoard heading="h4" pair board={board} minute={minute} jump={jump} name={practiceName} />
      </div>
    </div>
  )
}
