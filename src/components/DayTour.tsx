import { Link, useLocation } from 'react-router-dom'
import { useNear } from '../lib/useNear'
import { useState, useRef } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Check,
  Sunrise,
  Sun,
  Sunset,
  Plus,
  Minus,
  Clock3,
  CheckCheck,
} from 'lucide-react'
import '../styles/tour.css'

const moments = [
  {
    time: '08h45',
    workshop: 'accueil',
    title: 'À l’accueil',
    picture: 'accueil',
    icon: Sunrise,
    copy: 'Jade vient d’arriver. En un clic, le secrétariat prévient le reste de l’équipe.',
  },
  {
    time: '09h00',
    workshop: 'soins',
    title: 'Au fauteuil',
    picture: 'cabinet',
    icon: Sun,
    copy: 'Le dossier de Jade est déjà prêt. Retrouvez son dernier passage et avancez dans le suivi des aligneurs.',
  },
  {
    time: '18h30',
    workshop: 'gestion',
    title: 'Avant de partir',
    picture: 'soir',
    icon: Sunset,
    copy: 'Un dernier coup d’œil aux tâches de l’équipe. Vous savez ce qui reste à faire demain.',
  },
] as const
const todos = [
  'Vérifier la livraison du labo',
  'Rappeler la famille Robin',
  'Préparer le bilan de demain',
]
type Progress = { step: number; setStep: (step: number) => void }
export function StepsDemo({ step, setStep }: Progress) {
  return (
    <div className="steps-demo">
      <div className="seg-progress">
        {Array.from({ length: 14 }, (_, i) => (
          <i
            key={i}
            style={{ transitionDelay: Math.abs(step - i) * 12 + 'ms' }}
            className={i < step ? 'filled' : ''}
          />
        ))}
      </div>
      <div>
        <button
          type="button"
          aria-label="Aligneur précédent"
          onClick={() => setStep(step - 1)}
          disabled={step === 1}
        >
          <Minus size={16} />
        </button>
        <span aria-live="polite">
          Aligneur <b>{step}</b> sur 14
        </span>
        <button
          type="button"
          aria-label="Aligneur suivant"
          onClick={() => setStep(step + 1)}
          disabled={step === 14}
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  )
}
export function DayTour({ step, setStep }: Progress) {
  const { state } = useLocation()
  const [chapter, setChapter] = useState(() =>
    Math.max(
      0,
      moments.findIndex((m) => m.workshop === state?.workshop),
    ),
  )
  const [arrived, setArrived] = useState(false)
  const [done, setDone] = useState([0])
  const startX = useRef<number | null>(null)
  const [stage, near] = useNear<HTMLDivElement>(230)
  const scene = moments[chapter]
  return (
    <section id="fonctionnalites" aria-label="Visite guidée" className="tour land-width">
      <div className="tour-head">
        <div>
          <span className="land-label">La visite guidée</span>
          <h2>
            Une journée <em>au cabinet.</em>
          </h2>
        </div>
        <div className="tour-arrows">
          <button aria-label="Moment précédent" onClick={() => setChapter((chapter + 2) % 3)}>
            <ArrowLeft size={21} />
          </button>
          <button aria-label="Moment suivant" onClick={() => setChapter((chapter + 1) % 3)}>
            <ArrowRight size={21} />
          </button>
        </div>
      </div>
      <div
        ref={stage}
        className="tour-stage"
        onTouchStart={(e) => {
          startX.current = e.touches[0].clientX
        }}
        onTouchEnd={(e) => {
          if (startX.current === null) return
          const delta = startX.current - e.changedTouches[0].clientX
          if (Math.abs(delta) > 65) setChapter((chapter + (delta > 0 ? 1 : 2)) % 3)
          startX.current = null
        }}
      >
        {moments.map(({ picture }, i) => (
          <img
            key={i}
            fetchPriority={i === chapter ? 'auto' : 'low'}
            decoding="async"
            src={near ? '/' + picture + '.webp' : undefined}
            alt=""
            className={'scene-photo ' + (i === chapter ? 'current' : '')}
          />
        ))}
        <div className="scene-nav">
          {moments.map(({ time, title, icon: Icon }, i) => (
            <button
              key={i}
              onClick={() => setChapter(i)}
              aria-pressed={i === chapter}
              aria-label={time + ' · ' + title}
            >
              <Icon size={17} />
              {time}
            </button>
          ))}
        </div>
        <div className="scene-story" key={chapter}>
          <div className="scene-text" aria-live="polite">
            <div className="scene-clock" aria-hidden="true">
              {scene.time.slice(0, 2)}
              <i>:</i>
              {scene.time.slice(-2)}
            </div>
            <h3>{scene.title}</h3>
            <p>{scene.copy}</p>
            <Link
              to={'/demo?visite=' + scene.workshop}
              className="scene-try"
              aria-label={'Essayer les 4 gestes · ' + scene.title}
            >
              Essayer les 4 gestes <ArrowRight size={17} />
            </Link>
          </div>
          <div className="scene-widget">
            {chapter < 2 ? (
              <>
                <div className="mini-patient">
                  <span>JM</span>
                  <div>
                    <b>Jade Martin</b>
                    <small>{chapter ? 'Suivi du traitement' : 'Contrôle · 09h00'}</small>
                  </div>
                </div>
                {chapter === 0 ? (
                  <>
                    {arrived ? (
                      <div className="mini-ready">
                        <CheckCheck size={18} /> En salle d’attente
                        <button onClick={() => setArrived(false)}>Annuler</button>
                      </div>
                    ) : (
                      <button className="pill" onClick={() => setArrived(true)}>
                        <Clock3 size={17} />
                        Signaler son arrivée
                      </button>
                    )}
                  </>
                ) : (
                  <StepsDemo step={step} setStep={setStep} />
                )}
              </>
            ) : (
              <>
                <div className="mini-tasks">
                  <b>Fin de journée</b>
                  <span>{done.length} / 3</span>
                </div>
                {todos.map((t, i) => (
                  <button
                    key={t}
                    className={'mini-todo' + (done.includes(i) ? ' checked' : '')}
                    aria-pressed={done.includes(i)}
                    onClick={() =>
                      setDone(done.includes(i) ? done.filter((j) => i !== j) : [...done, i])
                    }
                  >
                    <i>{done.includes(i) && <Check size={13} />}</i>
                    {t}
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
