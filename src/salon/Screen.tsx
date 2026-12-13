import { useEffect, useState, type CSSProperties } from 'react'
import { Box, Monitor, Smartphone, ZoomIn } from 'lucide-react'
import { stories } from '../lib/guide'
import { lookup, type RoomName } from '../maquette/places'
import { roomSlide } from './sequence'
import type { Edition } from './edition'
import type { Topic } from '../../shared/guide'

type Props = {
  edition: Edition
  room: RoomName
  topic: Topic
  automatic: boolean
  phone: boolean
  toggle: () => void
  visit: (step: number) => void
  stop: () => void
}
export function Screen({ edition, room, topic, automatic, phone, toggle, visit, stop }: Props) {
  const story = stories[topic.slug]
  const [highlight, set] = useState<number | null>(null)
  const [zoom, magnify] = useState(false)
  const filter = highlight !== null ? story.parts[highlight] : null
  const url = edition.asset('/visite/' + topic.slug + (phone ? '-mobile' : '') + '.webp')
  useEffect(() => {
    if (!automatic) return
    set(null)
    magnify(false)
    const timers = story.parts.map((_, i) => window.setTimeout(() => set(i), 1200 + i * 3500))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [automatic, story])
  function select(i: number) {
    stop()
    set(highlight === i ? null : i)
    magnify(false)
  }
  const coords = (item: (typeof story.parts)[number]) =>
    ({
      '--x': item[phone ? 4 : 2] + '%',
      '--y': item[phone ? 5 : 3] + '%',
    }) as CSSProperties
  return (
    <div className="sh-screen" data-size={phone ? 'phone' : 'wide'}>
      <div className="sh-copy">
        <button className="sh-over sh-return" onClick={() => visit(roomSlide(room))}>
          <Box size={17} />
          {lookup(room)?.label}
        </button>
        <h1>
          {story.title[0]} <em>{story.title[1]}</em>
        </h1>
        <p>{story.description}</p>
      </div>
      <div className="sh-scenes">
        {story.parts.map(([title, text], i) => (
          <button key={title} aria-expanded={highlight === i} onClick={() => select(i)}>
            <b>{i + 1}</b>
            <span>
              {title}
              {highlight === i && <small>{text}</small>}
            </span>
          </button>
        ))}
      </div>
      <div className="sh-exhibit">
        <div className="sh-display">
          <div
            className="sh-lit"
            data-focus={filter !== null}
            data-zoom={zoom && !!filter}
            style={filter ? coords(filter) : undefined}
          >
            <img
              src={url}
              alt={
                topic.label +
                (phone ? ' sur téléphone' : ' sur ordinateur') +
                ' avec des données fictives'
              }
              draggable={false}
            />
            <div className="sh-spot" aria-hidden="true" />
            {filter && zoom ? (
              <div className="sh-magnifier" aria-hidden="true">
                <img src={url} draggable={false} alt="" />
              </div>
            ) : null}
            {story.parts.map((item, i) => (
              <button
                className="sh-pin"
                key={i}
                style={coords(item)}
                aria-label={'Repère ' + (i + 1) + ' · ' + item[0]}
                aria-pressed={i === highlight}
                onClick={() => select(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </div>
        <div className="sh-device">
          <button
            className="sh-glass"
            onClick={() => {
              stop()
              toggle()
            }}
          >
            {phone ? <Monitor size={15} /> : <Smartphone size={15} />}
            {phone ? 'Ordinateur' : 'Téléphone'}
          </button>
          <button
            className="sh-glass"
            aria-pressed={zoom}
            onClick={() => {
              stop()
              if (!filter) set(0)
              magnify(!zoom)
            }}
          >
            <ZoomIn size={16} />
            Loupe
          </button>
        </div>
      </div>
    </div>
  )
}
