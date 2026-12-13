import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  Monitor,
  RotateCcw,
  Smartphone,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { findTopic, topics, type Topic } from '../../shared/guide'
import { stories } from '../lib/guide'
import '../styles/guide.css'

function picture(topic: Topic, mobile: boolean) {
  return '/visite/' + topic.slug + (mobile ? '-mobile' : '') + '.webp'
}
function Zoom({ topic, mobile, onClose }: { topic: Topic; mobile: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [big, magnify] = useState(false)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="guide-zoom"
      aria-label={'Vue agrandie · ' + topic.label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
    >
      <div>
        <header>
          <span>{topic.label}</span>
          <button
            onClick={() => magnify(!big)}
            aria-pressed={big}
            aria-label={big ? 'Ajuster à la fenêtre' : 'Zoomer'}
          >
            {big ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
          </button>
          <button onClick={onClose} aria-label="Fermer">
            <X size={21} />
          </button>
        </header>
        <div className={big ? 'guide-zoomed' : ''}>
          <img
            className={mobile ? 'small-screen' : 'full-screen'}
            key={topic.slug}
            src={picture(topic, mobile)}
            alt={topic.label + ' du Cabinet Azur'}
          />
        </div>
      </div>
    </dialog>
  )
}

export default function GuidePage() {
  const { slug } = useParams()
  const topic = findTopic(slug) ?? topics[0]
  const story = stories[topic.slug]
  const index = topics.indexOf(topic)
  const [params, setParams] = useSearchParams()
  const autoPhone = useRef(window.matchMedia('(max-width:680px)').matches)
  const phone = params.get('ecran') === 'mobile' || (!params.has('ecran') && autoPhone.current)
  const marker = params.get('repere') || ''
  const selected = /^[123]$/.test(marker) ? Number(marker) - 1 : undefined
  const screen = phone ? 'mobile' : 'ordinateur'
  const shareUrl =
    location.origin +
    '/fonctionnalites/' +
    topic.slug +
    '?ecran=' +
    screen +
    (selected === undefined ? '' : '&repere=' + marker)
  function select(index?: number) {
    setParams(
      { ecran: screen, ...(index === undefined ? {} : { repere: String(index + 1) }) },
      { replace: true },
    )
  }
  const [big, enlarge] = useState(false)
  const [copied, mark] = useState(false)
  const [copyFallback, manual] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const navigation = useNavigate()
  const swipe = useRef<[number, number]>(undefined)
  const anchor = selected === undefined ? undefined : story.parts[selected]
  const path = (t: Topic) =>
    '/fonctionnalites/' +
    t.slug +
    (params.has('ecran') ? '?ecran=' + (phone ? 'mobile' : 'ordinateur') : '')
  function page(direction: number) {
    navigation(path(topics[(index + topics.length + direction) % topics.length]))
  }
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  useEffect(() => {
    document.title = topic.label + ' · Visite de Super Orto'
    mark(false)
    manual(false)
    const nav = strip.current
    const focused = nav?.querySelector<HTMLElement>('[aria-current=page]')
    if (nav && focused) {
      const offset = focused.getBoundingClientRect().left - nav.getBoundingClientRect().left
      const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches
      nav.scrollBy({
        left: offset + (focused.offsetWidth - nav.clientWidth) / 2,
        behavior: reduce ? 'instant' : 'smooth',
      })
    }
  }, [topic, phone, selected])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        big ||
        e.defaultPrevented ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.target instanceof HTMLInputElement
      )
        return
      if (e.key === 'Escape' && anchor) select(undefined)
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        page(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      mark(true)
    } catch {
      manual(true)
    }
  }
  function toggle(i: number) {
    select(selected === i ? undefined : i)
  }
  function end(e: TouchEvent) {
    const t = e.changedTouches[0]
    if (!swipe.current || !t) return
    const [x, y] = swipe.current
    swipe.current = undefined
    const dx = t.clientX - x,
      dy = t.clientY - y
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) page(dx < 0 ? 1 : -1)
  }
  const position = (x: number, y: number, mx: number, my: number) => [phone ? mx : x, phone ? my : y]
  const origin = anchor ? position(anchor[2], anchor[3], anchor[4], anchor[5]) : [50, 50]
  return (
    <div className="guide-page">
      <header className="guide-header guide-limit">
        <Brand />
        <span className="guide-breadcrumb">Visite du logiciel</span>
        <div className="guide-share-area">
          <button
            onClick={copy}
            className="guide-share"
            aria-label={copied ? 'Lien copié' : 'Copier le lien'}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied ? 'Lien copié' : 'Copier le lien'}</span>
          </button>
          {copyFallback && (
            <input
              aria-label="Adresse de cet écran"
              autoFocus
              readOnly
              onFocus={(e) => e.target.select()}
              onBlur={() => manual(false)}
              value={shareUrl}
            />
          )}
        </div>
        <Link to="/connexion" className="guide-login">
          Se connecter
        </Link>
        <Link to="/inscription" className="pill dark guide-signup">
          Créer un compte <ArrowUpRight size={16} />
        </Link>
        <Link to={'/demo?module=' + topic.slug} className="pill dark guide-direct">
          Essayer <ArrowUpRight size={16} />
        </Link>
      </header>
      <main className="guide-limit">
        <nav className="guide-shelf" aria-label="Écrans du logiciel">
          <button aria-label="Écran précédent" onClick={() => page(-1)}>
            <ChevronLeft size={20} />
          </button>
          <div ref={strip}>
            {topics.map((t) => (
              <Link aria-current={t.slug === topic.slug ? 'page' : undefined} key={t.slug} to={path(t)}>
                <img src={'/visite/' + t.slug + '-mini.webp'} width={224} height={149} alt="" />
                <span>{t.label}</span>
              </Link>
            ))}
          </div>
          <button aria-label="Écran suivant" onClick={() => page(1)}>
            <ChevronRight size={20} />
          </button>
        </nav>
        <div className="guide-exhibit">
          <div className="guide-intro" key={'intro' + topic.slug} aria-live="polite">
            <small>
              {String(index + 1).padStart(2, '0')} / {topics.length} <i />
              {topic.group}
            </small>
            <h1>
              {story.title[0]} <em>{story.title[1]}</em>
            </h1>
            <p>{story.description}</p>
          </div>
          <section
            className={'guide-display' + (phone ? ' phone' : '')}
            aria-label="Aperçu du cabinet fictif"
          >
            <div className="guide-display-controls">
              <div>
                <button
                  aria-label="Vue ordinateur"
                  aria-pressed={!phone}
                  onClick={() => setParams({ ecran: 'ordinateur' }, { replace: true })}
                >
                  <Monitor size={16} />
                  <span>Ordinateur</span>
                </button>
                <button
                  aria-label="Vue téléphone"
                  aria-pressed={phone}
                  onClick={() => setParams({ ecran: 'mobile' }, { replace: true })}
                >
                  <Smartphone size={16} />
                  <span>Téléphone</span>
                </button>
              </div>
              {anchor && (
                <button
                  aria-label="Voir tout l’écran"
                  title="Voir tout l’écran"
                  onClick={() => select(undefined)}
                >
                  <RotateCcw size={17} />
                </button>
              )}
              <button
                aria-label="Agrandir l’aperçu"
                title="Agrandir l’aperçu"
                onClick={() => enlarge(true)}
              >
                <Maximize2 size={17} />
              </button>
            </div>
            <div
              className="guide-stage"
              onTouchStart={(e) => {
                swipe.current =
                  e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : undefined
              }}
              onTouchEnd={end}
            >
              <div className="guide-frame" key={topic.slug + '-' + phone}>
                <div className="guide-lens">
                  <img
                    alt={topic.label + ' · Cabinet Azur sur ' + (phone ? 'téléphone' : 'ordinateur')}
                    src={picture(topic, phone)}
                    width={phone ? 390 : 1440}
                    height={phone ? 844 : 960}
                    style={{
                      transformOrigin: origin[0] + '% ' + origin[1] + '%',
                      transform: anchor ? 'scale(' + (phone ? 1.26 : 1.55) + ')' : 'scale(1)',
                    }}
                  />
                  {story.parts.map(([label, , x, y, mx, my], i) => {
                    const [a, b] = position(x, y, mx, my)
                    return (
                      <button
                        key={i}
                        style={{ left: a + '%', top: b + '%' }}
                        tabIndex={anchor && i !== selected ? -1 : 0}
                        className={'guide-point' + (anchor && i !== selected ? ' muted' : '')}
                        onClick={() => toggle(i)}
                        aria-pressed={selected === i}
                        aria-label={'Repère ' + (i + 1) + ' · ' + label}
                        title={label}
                      >
                        {i + 1}
                      </button>
                    )
                  })}
                </div>
              </div>
              {anchor && phone && (
                <div role="status" className={'guide-bubble' + (origin[1] > 50 ? ' above' : '')}>
                  <button aria-label="Fermer le détail" onClick={() => select(undefined)}>
                    <X size={17} />
                  </button>
                  <b>{anchor[0]}</b>
                  <p>{anchor[1]}</p>
                </div>
              )}
            </div>
            <div className="guide-caption">
              {anchor ? (
                <button onClick={() => select(undefined)}>
                  <X size={14} />
                  {anchor[0]}
                </button>
              ) : (
                <span>Choisissez un repère pour voir le détail.</span>
              )}
              <span>Données fictives</span>
            </div>
          </section>
          <div className="guide-facts" key={'highlights' + topic.slug}>
            {story.parts.map(([label, text], i) => (
              <div key={label} className={selected === i ? 'open' : ''}>
                <button aria-expanded={selected === i} onClick={() => toggle(i)}>
                  <span>{i + 1}</span>
                  {label}
                  {selected === i ? <X size={16} /> : <ZoomIn size={16} />}
                </button>
                {selected === i && <p>{text}</p>}
              </div>
            ))}
          </div>
          <div className="guide-try">
            <Link className="pill" to={'/demo?module=' + topic.slug}>
              Essayer cet écran <ArrowRight size={18} />
            </Link>
            {topic.slug === 'consultation' ? (
              <Link className="guide-show" to="/consultation">
                Voir l’exemple en grand <ArrowUpRight size={16} />
              </Link>
            ) : (
              <small>Démo gratuite sans inscription</small>
            )}
          </div>
        </div>
      </main>
      {big && <Zoom topic={topic} mobile={phone} onClose={() => enlarge(false)} />}
    </div>
  )
}
