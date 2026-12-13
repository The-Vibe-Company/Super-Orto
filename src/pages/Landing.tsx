import { useNear } from '../lib/useNear'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Play,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  ChevronDown,
  CirclePlay,
  ListChecks,
  Menu,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { DayTour } from '../components/DayTour'
import { AlignerTracker, Panorama } from '../components/Aligner'
import { SearchDemo } from '../components/SearchDemo'
import { Showcase } from '../components/Showcase'
import { ImagingDemo } from '../components/ImagingDemo'
import '../styles/landing.css'

const features = [
  [
    CalendarCheck2,
    'Un agenda qui suit le rythme du cabinet',
    'Passez du planning à la salle d’attente en un clic. L’équipe sait qui arrive, qui patiente et qui peut être pris en charge.',
  ],
  [
    Users,
    'Un accès direct aux dossiers',
    'Un parent appelle pour deux enfants ? Son nom ou son numéro suffit pour retrouver les deux dossiers. Essayez avec « Martin ».',
  ],
  [
    ListChecks,
    'Des rappels au bon moment',
    'Gardez sous les yeux les contrôles à programmer et les familles à rappeler. Cochez une tâche dès qu’elle est terminée.',
  ],
] as const
const questions = [
  [
    'À qui s’adresse Super Orto ?',
    'Aux orthodontistes, aux assistants et aux secrétaires qui se partagent le planning et le suivi des patients d’un cabinet.',
  ],
  [
    'Comment essayer le logiciel ?',
    'Cliquez sur « Voir la démo » pour ouvrir votre propre cabinet fictif pendant deux heures, sans inscription. Pour retrouver votre travail d’un jour à l’autre, créez un compte séparé. Les dossiers de la démo ne sont pas transférés.',
  ],
  [
    'Que peut faire une famille depuis son téléphone ?',
    'Avec le lien temporaire ou le QR code du cabinet, elle retrouve les rendez-vous de la fratrie, confirme sa venue, demande un changement ou choisit parmi les horaires proposés. Les notes et documents restent au cabinet.',
  ],
  [
    'Comment suivre la gestion du cabinet ?',
    'Suivez les devis, les échéances et les encaissements, vérifiez les commandes du laboratoire et anticipez les ruptures de stock. Le bilan d’activité se filtre par période et par praticien.',
  ],
  [
    'Faut-il installer une application ?',
    'Super Orto s’ouvre dans votre navigateur sur ordinateur, tablette ou téléphone. Une connexion à Internet suffit.',
  ],
  [
    'Puis-je utiliser de vrais dossiers ?',
    'Cette version est réservée aux essais avec des patients fictifs. L’hébergement de données de santé réelles n’a pas été validé. La démonstration n’est connectée à aucun service de l’Assurance Maladie.',
  ],
]
export function Landing() {
  useEffect(() => {
    document.title = 'Super Orto • Logiciel pour cabinets d’orthodontie'
    const target = document.getElementById(location.hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'instant' })
  }, [])
  const [closing, near] = useNear<HTMLElement>()
  const [menu, setMenu] = useState(false)
  const [step, setStep] = useState(8)
  const [feature, setFeature] = useState(1)
  return (
    <div className="landing">
      <a className="skip" href="#principal">
        Aller au contenu
      </a>
      <div className="land-top">
        <Panorama />
        <header className="land-header land-width">
          <Brand />
          <nav
            className={menu ? 'open' : ''}
            aria-label="Navigation principale"
            onClick={() => setMenu(false)}
          >
            <Link to="/fonctionnalites">Fonctionnalités</Link>
            <a href="#fonctionnalites">Visite guidée</a>
            <a href="#imagerie">Démo 3D</a>
            <a href="#faq">FAQ</a>
            <Link to="/inscription" className="mobile-signup">
              Créer un compte
            </Link>
          </nav>
          <div className="land-nav-actions">
            <Link className="nav-login" to="/connexion">
              Se connecter
            </Link>
            <Link className="pill dark" to="/inscription">
              Créer un compte <ArrowUpRight size={17} />
            </Link>
            <button
              className="menu-toggle icon-btn"
              aria-expanded={menu}
              aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </header>
        <main id="principal" className="hero land-width">
          <div className="hero-copy">
            <div className="overline">
              <Sparkles size={16} /> Logiciel pour orthodontistes
            </div>
            <h1>
              Votre cabinet,
              <br />
              <em>en toute fluidité.</em>
            </h1>
            <p>
              Agenda, dossiers patients et suivi des traitements réunis dans un seul espace, pensé pour
              l’orthodontie.
            </p>
            <div className="hero-actions">
              <Link to="/inscription" className="pill">
                Créer mon espace <ArrowRight size={19} />
              </Link>
              <Link to="/demo" className="pill light">
                <Play size={16} fill="currentColor" /> Voir la démo
              </Link>
            </div>
          </div>
          <AlignerTracker step={step} setStep={setStep} />
        </main>
        <Showcase />
        <p className="show-caption">
          <CirclePlay size={17} /> Sélectionnez un rendez-vous pour essayer le planning.{' '}
          <Link to="/fonctionnalites">
            Découvrir tous les écrans <ArrowRight size={15} />
          </Link>
        </p>
      </div>
      <DayTour step={step} setStep={setStep} />
      <section id="outils" className="feature-section land-width">
        <SearchDemo />
        <div className="feature-copy">
          <span className="land-label">La recherche rapide</span>
          <h2>
            Un nom,
            <br />
            <em>toute la famille.</em>
          </h2>
          <div>
            {features.map(([Icon, title, desc], i) => (
              <div key={title} className={'feature-row ' + (feature === i ? 'open' : '')}>
                <button aria-expanded={feature === i} onClick={() => setFeature(feature === i ? -1 : i)}>
                  <Icon size={22} />
                  <span>{title}</span>
                  <ChevronDown size={18} />
                </button>
                {feature === i && <p>{desc}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>
      <ImagingDemo />
      <section id="faq" className="faq land-width">
        <div>
          <span className="land-label">FAQ</span>
          <h2>
            Une question<em> ?</em>
          </h2>
        </div>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={21} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section ref={closing} className={near ? 'end-cta near' : 'end-cta'}>
        <h2>
          À vous de <em>jouer.</em>
        </h2>
        <p>Ouvrez votre espace et explorez un cabinet fictif à votre rythme.</p>
        <Link to="/inscription" className="pill">
          Créer mon espace <ArrowRight size={19} />
        </Link>
      </section>
      <footer className="land-width">
        <Brand small />
        <span>© {new Date().getFullYear()} Super Orto</span>
        <Link to="/fonctionnalites">Fonctionnalités</Link>
        <Link to="/demo">Cabinet de démonstration</Link>
        <a href="#faq">Questions fréquentes</a>
        <a
          href="#principal"
          onClick={(e) => {
            e.preventDefault()
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        >
          Retour en haut ↑
        </a>
      </footer>
    </div>
  )
}
