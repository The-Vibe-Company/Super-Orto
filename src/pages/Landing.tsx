import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Play,
  ArrowRight,
  ArrowUpRight,
  CalendarCheck2,
  Check,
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
import { Showcase } from '../components/Showcase'
import '../styles/landing.css'

const features = [
  [
    CalendarCheck2,
    'Un agenda qui suit le rythme du cabinet',
    'Passez du planning à la salle d’attente en un clic. L’équipe sait qui arrive, qui patiente et qui peut être pris en charge.',
  ],
  [
    Users,
    'Chaque patient, en un coup d’œil',
    'Retrouvez les rendez-vous et les étapes du traitement au même endroit, du premier bilan à la contention.',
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
    'Sélectionnez un rendez-vous dans la démo, puis « Signaler l’arrivée ». Le patient rejoint la salle d’attente. Vous pouvez aussi consulter la liste des patients et cocher des tâches. Rechargez la page pour revenir au début.',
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
  }, [])
  const [menu, setMenu] = useState(false)
  const [feature, setFeature] = useState(0)
  return (
    <div className="landing">
      <a className="skip" href="#principal">
        Aller au contenu
      </a>
      <div className="land-top">
        <div className="ocean" aria-hidden="true">
          <img src="/aligneur.webp" alt="" width="1536" height="1024" fetchPriority="high" />
        </div>
        <header className="land-header land-width">
          <Brand />
          <nav
            className={menu ? 'open' : ''}
            aria-label="Navigation principale"
            onClick={() => setMenu(false)}
          >
            <a href="#fonctionnalites">Fonctionnalités</a>
            <a href="#apercu">Démo interactive</a>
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
              <a href="#apercu" className="pill light">
                <Play size={16} fill="currentColor" /> Voir la démo
              </a>
            </div>
          </div>
          <a className="tracker" href="#fonctionnalites" onClick={() => setFeature(1)}>
            <span className="ring">
              <svg viewBox="0 0 42 42" aria-hidden="true">
                <circle cx="21" cy="21" r="18" stroke="#d7e8ff" />
                <circle
                  cx="21"
                  cy="21"
                  r="18"
                  stroke="currentColor"
                  strokeDasharray="68 114"
                  strokeLinecap="round"
                />
              </svg>
              <Check size={17} />
            </span>
            <span>
              <strong>Suivi des aligneurs</strong>
              <small>Étape 8 sur 14</small>
            </span>
          </a>
        </main>
        <Showcase />
        <p className="show-caption">
          <CirclePlay size={17} /> Sélectionnez un rendez-vous pour essayer la démo.
        </p>
      </div>
      <section id="fonctionnalites" className="feature-section land-width">
        <div className="land-photo">
          <img
            loading="lazy"
            src="/cabinet.webp"
            alt="Orthodontiste échangeant avec une patiente au cabinet"
            width="1122"
            height="1402"
          />
        </div>
        <div className="feature-copy">
          <span className="land-label">Fonctionnalités</span>
          <h2>
            Moins de clics,
            <br />
            <em>plus de présence.</em>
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
      <section className="end-cta">
        <h2>
          Bienvenue au <em>cabinet.</em>
        </h2>
        <a href="#apercu" className="pill">
          Explorer la démo <ArrowRight size={19} />
        </a>
      </section>
      <footer className="land-width">
        <Brand small />
        <span>© {new Date().getFullYear()} Super Orto</span>
        <a href="#faq">Questions fréquentes</a>
        <a href="#principal">Retour en haut ↑</a>
      </footer>
    </div>
  )
}
