import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  LocateFixed,
  RotateCcw,
  Route,
  X,
} from 'lucide-react'
import { Modal } from '../components/Controls'
import {
  exercisePath,
  initialProgress,
  rememberWorkshop,
  savedWorkshop,
  workshops,
  type Progress,
} from '../lib/workshops'
import { useWorkspace } from './context'
import '../styles/workshop.css'

export function useWorkshop() {
  const {
    identity: { user },
    patients,
  } = useWorkspace()
  const until = user.demoUntil
  const [stored, change] = useState(() => savedWorkshop(until))
  const state = until ? stored : null
  const navigate = useNavigate()
  const here = useLocation()
  const step = state?.course.steps[state.index]
  const path = step ? exercisePath(step, patients) : ''
  function update(next: Progress | null) {
    rememberWorkshop(until, next)
    change(next)
  }
  function go(next: Progress) {
    update(next)
    navigate(exercisePath(next.course.steps[next.index], patients))
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const stop = () => update(null)
  const click =
    state && step && !state.done[state.index]
      ? (e: MouseEvent<HTMLElement>) => {
          const button =
            e.target instanceof Element
              ? e.target.closest<HTMLButtonElement>('button[data-exercise]')
              : null
          if (
            !button ||
            button.disabled ||
            button.dataset.exercise !== step.target ||
            here.pathname !== path.split('?')[0]
          )
            return
          const done = [...state.done]
          done[state.index] = true
          update({ ...state, done })
        }
      : undefined
  return {
    active: !!state,
    stop,
    click,
    bar: state ? (
      <WorkshopBar
        key={state.course.slug + '-' + state.index}
        path={path}
        state={state}
        go={go}
        stop={stop}
      />
    ) : null,
  }
}
function WorkshopBar({
  path,
  state,
  go,
  stop,
}: {
  path: string
  state: Progress
  go: (next: Progress) => void
  stop: () => void
}) {
  const { index, course, done } = state
  const current = course.steps[index]
  const completed = done[index]
  const last = index === course.steps.length - 1
  const bar = useRef<HTMLElement>(null)
  const here = useLocation()
  const [finished, finish] = useState(false)
  const [away, fold] = useState(false)
  const [request, point] = useState(0)
  const [missing, warn] = useState(false)
  const next = () => (last ? finish(true) : go({ ...state, index: index + 1 }))
  const backToGuide = () => {
    bar.current?.scrollIntoView({ block: 'center' })
    bar.current?.focus({ preventScroll: true })
  }
  function show() {
    warn(false)
    if (path !== here.pathname + here.search) go(state)
    point((n) => n + 1)
  }
  useEffect(() => {
    if (!bar.current) return
    bar.current.focus({ preventScroll: true })
    if (!('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      ([entry]) => fold(!entry.isIntersecting && entry.boundingClientRect.bottom <= 72),
      {
        rootMargin: '-72px 0px 0px',
      },
    )
    observer.observe(bar.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!request || completed || !bar.current) return
    const main = bar.current.closest('main')!
    let focus: HTMLElement | null = null
    let clear: number | undefined
    const find = () => {
      focus =
        Array.from(
          main.querySelectorAll<HTMLElement>('[data-exercise="' + current.target + '"]:not(:disabled)'),
        ).find((el) => el.offsetWidth > 0) ?? null
      if (!focus) return
      observer.disconnect()
      window.clearTimeout(limit)
      focus.focus({ preventScroll: true })
      focus.scrollIntoView({
        block: 'center',
        inline: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
      focus.dataset.exerciseHint = 'true'
      clear = window.setTimeout(() => {
        if (focus) delete focus.dataset.exerciseHint
      }, 5500)
    }
    const observer = new MutationObserver(find)
    observer.observe(main, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'data-exercise'],
    })
    const limit = window.setTimeout(() => {
      observer.disconnect()
      warn(true)
    }, 4500)
    find()
    return () => {
      window.clearTimeout(clear)
      window.clearTimeout(limit)
      observer.disconnect()
      if (focus) delete focus.dataset.exerciseHint
    }
  }, [request, current, completed])
  return (
    <>
      <section
        className="workshop"
        data-scene={course.slug}
        aria-label="Visite guidée"
        data-step={index + 1}
        data-completed={completed}
        tabIndex={-1}
        ref={bar}
      >
        <div className="workshop-panel">
          <div className="workshop-mark">
            <span>{course.label}</span>
            <span>
              {index + 1} / {course.steps.length}
            </span>
            <span aria-hidden="true">
              {course.steps.map((s, i) => (
                <i key={s.target} className={done[i] ? 'done' : i === index ? 'here' : ''} />
              ))}
            </span>
          </div>
          <div aria-live="polite" aria-atomic="true">
            <h2>
              {completed && <CircleCheck size={20} aria-hidden="true" />}
              {current.title}
            </h2>
            <p>
              {missing && !completed ? (
                'Cette commande n’est pas disponible dans ce cabinet de démo. Vous pouvez réessayer ou passer cette étape.'
              ) : completed ? (
                <>
                  <span className="sr-only">Geste effectué. </span>
                  {current.result}
                </>
              ) : (
                current.instruction
              )}
            </p>
          </div>
        </div>
        <div className="workshop-actions">
          <button
            className="workshop-back"
            aria-label="Étape précédente"
            disabled={index === 0}
            onClick={() => go({ ...state, index: index - 1 })}
          >
            <ChevronLeft size={18} />
          </button>
          {!completed && (
            <button className="workshop-main" onClick={show}>
              <LocateFixed size={16} /> Me montrer
            </button>
          )}
          <button className={completed ? 'workshop-main' : 'workshop-skip'} onClick={next}>
            {completed ? (last ? 'Terminer' : 'Suite') : 'Passer'}{' '}
            {completed && last ? <Check size={16} /> : <ChevronRight size={16} />}
          </button>
        </div>
        <button className="workshop-close" aria-label="Arrêter la visite" onClick={stop}>
          <X size={17} />
        </button>
      </section>
      {away && !finished && (
        <div className="workshop-float">
          <button onClick={backToGuide} aria-label="Revenir à la visite">
            {completed ? <CircleCheck size={17} /> : <Route size={17} />}
            {completed ? 'Geste effectué' : 'Visite ' + (index + 1) + ' / ' + course.steps.length}
          </button>
          {completed && (
            <button onClick={next} aria-label={last ? 'Terminer la visite' : 'Suite de la visite'}>
              {last ? 'Terminer' : 'Suite'}
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}
      {finished && (
        <WorkshopSummary
          state={state}
          go={(next) => {
            finish(false)
            go(next)
          }}
          close={() => {
            finish(false)
            backToGuide()
          }}
          stop={stop}
        />
      )}
    </>
  )
}
function WorkshopSummary({
  state,
  go,
  close,
  stop,
}: {
  state: Progress
  go: (next: Progress) => void
  close: () => void
  stop: () => void
}) {
  const { course, done } = state
  const count = done.filter(Boolean).length
  return (
    <Modal
      title="Votre visite"
      icon={Route}
      onClose={close}
      footer={
        <button className="btn" onClick={stop}>
          Explorer librement <ArrowRight size={17} />
        </button>
      }
    >
      <div className="workshop-summary">
        <div data-scene={course.slug} className="workshop-trophy">
          <span>{course.label}</span>
          <strong>
            {count} {count > 1 ? 'gestes effectués' : 'geste effectué'} sur {course.steps.length}
          </strong>
        </div>
        <div className="workshop-results">
          {course.steps.map((step, index) => (
            <button key={step.target} onClick={() => go({ ...state, index })}>
              {done[index] ? <CircleCheck size={18} /> : <RotateCcw size={17} />}
              <span>{step.title}</span>
              <small>{done[index] ? 'Effectué' : 'Passé'}</small>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        <h3>Un autre moment de la journée</h3>
        <div className="workshop-other">
          {workshops
            .filter((w) => w !== course)
            .map((w) => (
              <button data-scene={w.slug} key={w.slug} onClick={() => go(initialProgress(w))}>
                <i aria-hidden="true" />
                <span>{w.label}</span>
                <ArrowRight size={16} />
              </button>
            ))}
        </div>
      </div>
    </Modal>
  )
}
