import { useEffect, useRef, useState } from 'react'
import { CalendarPlus, ChevronLeft, ChevronRight, Download, Ticket } from 'lucide-react'
import { capitalize, formatDay, now } from '../../shared/dates'
import { timeText, type Visit } from '../../shared/planning'
import { futureVisits } from '../../shared/departures'
import { Mark } from '../components/Mark'
import { Modal, Working, ErrorBox } from '../components/Controls'
import { makeVisitCard, type VisitCard } from '../lib/visitCard'
import { download } from '../lib/download'
import { useAction } from './context'
import { useVisits, useNow } from './usePlanning'
import '../styles/visit-cards.css'

function sameSlots(requested: Visit[], actual: Visit[]) {
  return requested.every((v) =>
    actual.some(
      (a) =>
        a.id === v.id &&
        a.version === v.version &&
        v.day === a.day &&
        v.minute === a.minute &&
        v.length === a.length,
    ),
  )
}
function TicketView({ card }: { card: VisitCard }) {
  return (
    <article className="visit-pass">
      <div className="pass-info">
        <div className="pass-brand">
          <Mark />
          Super Orto
        </div>
        <span>Votre rendez-vous</span>
        <h3>{capitalize(formatDay(card.day, 'cccc d LLLL yyyy'))}</h3>
        <div className="pass-hour">
          {timeText(card.minute).replace(':', ' h ')}
          <small>{card.length} min</small>
        </div>
        <p>Heure de Paris · Démonstration</p>
      </div>
      <div className="pass-code">
        <img width="220" height="220" src={card.qr} alt="QR code du rendez-vous, sans nom ni motif" />
        <b>Scanner pour l’agenda</b>
      </div>
    </article>
  )
}
export function VisitCards({
  patientId,
  slots,
  onClose,
}: {
  patientId: string
  slots: Visit[]
  onClose: () => void
}) {
  const [initial] = useState(() => slots.slice(0, 3))
  const { visits, refetch, error: sourceError } = useVisits()
  const stamp = useNow()
  const [cards, show] = useState<VisitCard[]>([])
  const [failure, fail] = useState('')
  const [index, focus] = useState(0)
  const [all, bundle] = useState(false)
  const { busy, run, error } = useAction()
  const mounted = useRef(false)
  const valid = !sourceError && sameSlots(initial, futureVisits(visits, patientId, stamp))
  useEffect(() => {
    mounted.current = true
    let cancelled = false
    Promise.all(initial.map(makeVisitCard))
      .then((data) => {
        if (!cancelled) show(data)
      })
      .catch(() => {
        if (!cancelled) fail('La carte est indisponible. Fermez puis rouvrez la fenêtre.')
      })
    return () => {
      mounted.current = false
      cancelled = true
    }
  }, [initial])
  const card = cards[index]
  function save(pdf: boolean) {
    if (!card || !valid) return
    void run(async () => {
      const list = all && pdf ? cards : [card]
      const file = pdf ? await (await import('../lib/report')).makeVisitCards(list) : null
      const fresh = await refetch()
      if (!mounted.current) return
      if (fresh.error || !fresh.data || !sameSlots(initial, futureVisits(fresh.data, patientId, now())))
        throw new Error('Les rendez-vous n’ont pas pu être confirmés. Rouvrez les cartes.')
      const name = 'super-orto-rendez-vous-' + list[0].day
      if (file) download(file, file.type, name + '.pdf')
      else download(card.calendar, 'text/calendar;charset=utf-8', name + '.ics')
    })
  }
  return (
    <Modal
      title="Carte de rendez-vous"
      icon={Ticket}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn light"
            type="button"
            onClick={() => save(false)}
            disabled={busy || !card || !valid}
          >
            <CalendarPlus size={16} />
            Agenda .ics
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => save(true)}
            disabled={busy || !card || !valid}
          >
            <Download size={16} />
            {all ? 'Cartes PDF (' + cards.length + ')' : 'Carte PDF'}
          </button>
        </>
      }
    >
      {!valid ? (
        <p className="warning-line" role="alert">
          Le planning a changé ou n’est plus disponible. Fermez puis rouvrez les cartes pour vérifier les
          horaires.
        </p>
      ) : failure ? (
        <ErrorBox error={failure} />
      ) : !card ? (
        <Working />
      ) : (
        <div className="pass-wrap">
          {cards.length > 1 && (
            <div className="pass-nav">
              <button
                type="button"
                className="icon-btn"
                onClick={() => focus(index - 1)}
                disabled={!index}
                aria-label="Carte précédente"
              >
                <ChevronLeft size={17} />
              </button>
              <span aria-live="polite">
                Rendez-vous {index + 1} sur {cards.length}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => focus(index + 1)}
                disabled={index >= cards.length - 1}
                aria-label="Carte suivante"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          )}
          <TicketView card={card} />
          <p className="hint">
            Le QR code contient l’horaire de ce rendez-vous, sans nom ni motif. Si votre téléphone ne le
            reconnaît pas, téléchargez le fichier agenda. Les changements ultérieurs ne sont pas
            synchronisés.
          </p>
          {cards.length > 1 && (
            <label className="check-line">
              <input
                type="checkbox"
                checked={all}
                disabled={busy}
                onChange={(e) => bundle(e.target.checked)}
              />
              Inclure les {cards.length} cartes dans le PDF
            </label>
          )}
          <ErrorBox error={error} />
        </div>
      )}
    </Modal>
  )
}
