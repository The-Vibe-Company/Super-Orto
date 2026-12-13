import { useNear } from '../lib/useNear'
import { useThemeColor } from '../lib/useThemeColor'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Play, ArrowRight, ArrowUpRight, Menu, Plus, ArrowDown, ArrowUp, X } from 'lucide-react'
import { Brand } from '../components/Brand'
import { DayTour } from '../components/DayTour'
import { Sculpture } from '../prism/Sculpture'
import { Signature, type Scene } from '../prism/Signature'
import { AlignerTracker } from '../components/Aligner'
import { SearchDemo } from '../components/SearchDemo'
import { CabinetPreview } from '../components/CabinetPreview'
import { ImagingDemo } from '../components/ImagingDemo'
import type { Child } from '../../shared/relay'
import '../styles/prism.css'
import '../styles/landing.css'

const Relay = lazy(() => import('../relay/Relay'))
const Pavilion = lazy(() => import('./PavilionPage').then((m) => ({ default: m.Tour })))

const questions = [
  [
    'À qui s’adresse Super Orto ?',
    'Aux orthodontistes, aux assistants et aux secrétaires qui se partagent le planning et le suivi des patients d’un cabinet.',
  ],
  [
    'Comment essayer le logiciel ?',
    'Cliquez sur « Voir la démo » pour ouvrir un cabinet fictif pendant deux heures, sans inscription. Pour retrouver votre travail d’un jour à l’autre, créez un compte séparé. Les dossiers de la démo ne sont pas transférés.',
  ],
  [
    'Que peut faire une famille depuis son téléphone ?',
    'Avec le lien temporaire ou le QR code du cabinet, elle retrouve les rendez-vous de la fratrie, confirme sa venue, demande un changement ou choisit parmi les horaires proposés. Les notes et documents restent au cabinet.',
  ],
  [
    'Comment suivre la gestion du cabinet ?',
    'Suivez les devis, les échéances et les encaissements, vérifiez les commandes du laboratoire et anticipez les ruptures de stock. Le bilan d’activité se filtre par période et par praticien.',
  ],
  [
    'Faut-il installer une application ?',
    'Super Orto s’ouvre dans votre navigateur sur ordinateur, tablette ou téléphone. Une connexion à Internet suffit.',
  ],
  [
    'Puis-je utiliser de vrais dossiers ?',
    'Cette version est réservée aux essais avec des patients fictifs. L’hébergement de données de santé réelles n’a pas été validé. La démonstration n’est connectée à aucun service de l’Assurance Maladie.',
  ],
]
export function Landing() {
  useThemeColor('#060d21')
  useEffect(() => {
    document.title = 'Super Orto • Logiciel pour cabinets d’orthodontie'
    const target = document.getElementById(location.hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
  }, [])
  const [closing, near] = useNear<HTMLElement>(480)
  const [scene, setScene] = useState<Scene>({ finish: 0, playing: true })
  const [menu, setMenu] = useState(false)
  const keyboardMenu = useRef(false)
  useEffect(() => {
    if (!menu) return
    if (keyboardMenu.current) document.querySelector<HTMLAnchorElement>('#links a')?.focus()
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenu(false)
        document.querySelector<HTMLButtonElement>('.menu-toggle')?.focus()
      }
    }
    function outside(e: PointerEvent | FocusEvent) {
      if (!(e.target as HTMLElement).closest('.land-header')) setMenu(false)
    }
    window.addEventListener('keydown', close)
    window.addEventListener('pointerdown', outside)
    window.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('keydown', close)
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('focusin', outside)
    }
  }, [menu])
  const [step, setStep] = useState(8)
  const [pavilion, nearPavilion] = useNear<HTMLDivElement>(270)
  const [family, nearFamily] = useNear<HTMLDivElement>(380)
  const [selection, selectChild] = useState<{ child: Child }>()
  const [tracker, nearTracker] = useNear<HTMLElement>()
  return (
    <div className="landing" id="haut" data-finish={scene.finish}>
      <a className="skip" href="#principal">
        Aller au contenu
      </a>
      <div className="nightfall">
        <header className="land-header">
          <Brand />
          <nav
            id="links"
            className={menu ? 'open' : ''}
            aria-label="Navigation principale"
            onClick={() => setMenu(false)}
          >
            <Link to="/fonctionnalites">Fonctionnalités</Link>
            <a href="#fonctionnalites">Visite guidée</a>
            <a href="#pavillon">Cabinet 3D</a>
            <Link to="/film" state={{ play: true }}>
              Le film
            </Link>
            <Link to="/galerie" className="nav-galerie">
              <i aria-hidden="true" />
              Galerie 3D
            </Link>
            <a href="#faq">FAQ</a>
            <Link to="/inscription" className="mobile-signup">
              Créer un compte <ArrowUpRight size={17} />
            </Link>
          </nav>
          <div className="land-nav-actions">
            <Link className="nav-login" to="/connexion">
              Se connecter
            </Link>
            <Link className="pill" to="/inscription">
              Créer un compte <ArrowUpRight size={17} />
            </Link>
            <button
              type="button"
              className="menu-toggle"
              aria-controls="links"
              aria-expanded={menu}
              aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'}
              onClick={(event) => {
                keyboardMenu.current = event.detail === 0
                setMenu(!menu)
              }}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <main id="principal" className="hero land-width">
          <div className="hero-copy">
            <div className="overline">
              <i /> Logiciel d’orthodontie
            </div>
            <h1>
              Votre cabinet,
              <br />
              <em>bien aligné.</em>
            </h1>
            <p>
              Un seul espace pour vos rendez‑vous, vos dossiers patients et le suivi de chaque
              traitement.
            </p>
            <div className="hero-actions">
              <Link to="/demo" className="pill launch">
                <Play size={16} fill="currentColor" /> Voir la démo
              </Link>
              <Link to="/inscription" className="pill create">
                Créer mon espace <ArrowUpRight size={18} />
              </Link>
            </div>
          </div>
          <Sculpture report={setScene} />
          <a className="discover" href="#cabinet">
            <span>
              <ArrowDown size={18} />
            </span>{' '}
            Explorer le cabinet
          </a>
        </main>
      </div>
      <CabinetPreview />
      <div className="pavilion-bay" id="pavillon" ref={pavilion}>
        {nearPavilion && (
          <Suspense fallback={null}>
            <Pavilion />
          </Suspense>
        )}
      </div>
      <section aria-label="Outils du cabinet" id="outils" className="features-grid land-width">
        <article className="feature-family">
          <div className="feature-intro">
            <h2>
              Un nom, <em>toute la famille.</em>
            </h2>
            <p>
              Un parent appelle pour deux enfants ? Retrouvez leurs dossiers avec un seul nom. Essayez
              avec « Martin ».
            </p>
          </div>
          <SearchDemo step={step} open={(child) => selectChild({ child })} />
        </article>
        <article ref={tracker} className={'feature-treatment' + (nearTracker ? ' ready' : '')}>
          <div className="feature-intro">
            <h2>
              Chaque étape <em>compte.</em>
            </h2>
            <p>Jade vient de recevoir un nouvel aligneur. Ouvrez le suivi pour passer au suivant.</p>
          </div>
          <AlignerTracker step={step} setStep={setStep} />
        </article>
        <div className="relay-bay" ref={family} id="famille">
          <Suspense
            fallback={
              <Link className="relay-hold" to="/fonctionnalites/familles">
                Découvrir l’espace famille
              </Link>
            }
          >
            {nearFamily && <Relay selection={selection} />}
          </Suspense>
        </div>
      </section>
      <DayTour step={step} setStep={setStep} />
      <ImagingDemo />
      <section aria-label="Questions fréquentes" id="faq" className="faq land-width">
        <div>
          <span className="land-label">Questions fréquentes</span>
          <h2>
            Avant de
            <br />
            <em>commencer.</em>
          </h2>
          <Link to="/galerie" className="gallery-card">
            <img
              src="/galerie/apercu.webp"
              alt=""
              loading="lazy"
              decoding="async"
              width="216"
              height="114"
            />
            <span>
              La galerie 3D<small>5 scènes à explorer</small>
            </span>
            <ArrowUpRight size={19} />
          </Link>
        </div>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <span>
                  <Plus size={19} />
                </span>
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="night-end">
        <section
          id="signature"
          aria-label="Essayer Super Orto"
          ref={closing}
          className={near ? 'end-cta near' : 'end-cta'}
        >
          <div className="land-width">
            <Signature near={near} scene={scene} />
            <div className="end-invite">
              <h2>
                À votre <em>tour.</em>
              </h2>
              <p>
                Deux heures pour explorer un cabinet fictif, sans inscription. Créez un compte pour
                conserver vos propres essais.
              </p>
              <div className="hero-actions">
                <Link to="/demo" className="pill launch">
                  Ouvrir la démo <ArrowRight size={18} />
                </Link>
                <Link to="/inscription" className="pill create">
                  Créer un compte <ArrowUpRight size={18} />
                </Link>
              </div>
            </div>
          </div>
        </section>
        <footer className="land-width">
          <div className="foot-brand">
            <Brand small />
            <span>© {new Date().getFullYear()} Super Orto</span>
          </div>
          <nav aria-label="Découvrir Super Orto">
            <Link to="/fonctionnalites">Fonctionnalités</Link>
            <Link to="/consultation">En consultation</Link>
            <a href="#faq">FAQ</a>
            <Link to="/connexion">Connexion</Link>
            <Link to="/cabinet-3d">Le cabinet en 3D</Link>
            <Link to="/immersion?vue=2000.0.0.0.0">Sculptures 3D</Link>
            <Link to="/film" state={{ play: true }}>
              Le film
            </Link>
            <Link to="/presentation">Présentation</Link>
            <Link to="/carte">Carte 3D</Link>
          </nav>
          <a className="rise" aria-label="Retour en haut" href="#haut">
            <ArrowUp size={18} />
          </a>
        </footer>
      </div>
    </div>
  )
}
