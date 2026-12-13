import { lazy, Suspense, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Armchair,
  CalendarDays,
  ChartNoAxesCombined,
  CirclePlay,
  ContactRound,
  PanelsTopLeft,
  WalletCards,
} from 'lucide-react'
import { Showcase } from './Showcase'
const TwoChairs = lazy(() => import('../passages/TwoChairs'))

const previews = [
  {
    icon: CalendarDays,
    label: 'Planning',
    screen: 'agenda',
    alt: 'Une semaine au cabinet',
    caption: 'Cliquez sur le rendez-vous de Jade Martin pour signaler son arrivée.',
  },
  {
    icon: Armchair,
    label: 'Fauteuils',
    screen: 'passages',
    alt: 'Vue des passages du praticien sur un ou deux fauteuils',
    caption: 'Lancez la lecture et comparez la journée sur un ou deux fauteuils.',
  },
  {
    icon: PanelsTopLeft,
    label: 'Journée',
    screen: 'journee',
    alt: 'Vue de la journée avec les patients attendus et la séance en cours',
    caption: 'Retrouvez les arrivées du jour, les patients au fauteuil et les tâches à suivre.',
  },
  {
    icon: ContactRound,
    label: 'Dossier',
    screen: 'dossier',
    alt: 'Dossier de démonstration de Louise avec son traitement et ses rendez-vous',
    caption: 'Passez du dernier compte rendu aux photos et aux prochaines étapes du traitement.',
  },
  {
    icon: WalletCards,
    label: 'Finances',
    screen: 'finances',
    alt: 'Vue des encaissements et des échéances du cabinet',
    caption: 'Repérez les échéances, répartissez les règlements et préparez la clôture du jour.',
  },
  {
    icon: ChartNoAxesCombined,
    label: 'Activité',
    screen: 'bilan',
    alt: 'Graphiques de suivi du cabinet fictif par période',
    caption: 'Filtrez le bilan par période et par praticien pour préparer la réunion d’équipe.',
  },
] as const

const activePreview = () =>
  location.hash === '#fauteuils' ? previews.findIndex((v) => v.screen === 'passages') : 0
export function CabinetPreview() {
  const [index, select] = useState(activePreview)
  const [step, advance] = useState(0)
  const screen = previews[index]
  const chairs = screen.screen === 'passages'
  useEffect(() => {
    const focus = () => {
      if (['#cabinet', '#fauteuils'].includes(location.hash)) select(activePreview())
    }
    window.addEventListener('hashchange', focus)
    return () => window.removeEventListener('hashchange', focus)
  }, [])
  const interim =
    step === 1
      ? 'Jade est en salle d’attente. Sélectionnez son nom pour la prendre en charge.'
      : step === 2
        ? 'Jade est au fauteuil. Ouvrez « À faire » pour découvrir les rappels.'
        : screen.caption
  return (
    <section className="preview-stage" id="cabinet" aria-labelledby="preview-title">
      <canvas className="prism-stream" width={1} height={1} aria-hidden="true" />
      <div className="window-title">
        <div className="watch-duo">
          <Link
            className="watch-film"
            to="/film"
            state={{ play: true }}
            aria-label="Regarder le film 32 s"
          >
            <CirclePlay size={18} /> Le film <span>32 s</span>
          </Link>
          <Link
            className="watch-film watch-trailer"
            to="/bande-annonce"
            state={{ play: true }}
            aria-label="Regarder la bande-annonce 3D 16 s"
          >
            <CirclePlay size={18} /> Bande-annonce 3D <span>16 s</span>
          </Link>
        </div>
        <h2 id="preview-title">
          Le cabinet <em>en action.</em>
        </h2>
        <div role="group" id="fauteuils" aria-label="Écrans du cabinet" className="screen-switch">
          {previews.map(({ icon: Icon, label, screen }, i) => (
            <button key={screen} aria-pressed={i === index} onClick={() => select(i)}>
              {screen !== 'passages' && <Icon size={16} />}
              {label}
              {screen === 'passages' && (
                <span className="chair-gem">
                  <Icon size={16} />
                  <small>3D</small>
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="window-wrap" data-screen={screen.screen}>
        <div className="window-bar">
          <span className="window-lights" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span aria-live="polite">{index === 0 ? interim : screen.caption}</span>
          <Link to={'/fonctionnalites/' + screen.screen} aria-label="Explorer cet écran">
            <ArrowUpRight size={19} />
          </Link>
        </div>
        <div hidden={index !== 0}>
          <Showcase onJade={advance} />
        </div>
        {chairs ? (
          <Suspense
            fallback={
              <div className="duo-loading" role="status">
                Ouverture des fauteuils…
              </div>
            }
          >
            <TwoChairs />
          </Suspense>
        ) : (
          index > 0 && (
            <Link
              to={'/fonctionnalites/' + screen.screen}
              className="window-capture"
              key={screen.screen}
            >
              <picture>
                <source
                  media="(max-width: 640px)"
                  srcSet={'/visite/' + screen.screen + '-mobile.webp'}
                />
                <img
                  alt={screen.alt}
                  width={1440}
                  height={960}
                  src={'/visite/' + screen.screen + '.webp'}
                />
              </picture>
              <span>
                Explorer cet écran <ArrowUpRight size={19} />
              </span>
            </Link>
          )
        )}
      </div>
      <div className="preview-more">
        <Link to={'/demo?module=' + screen.screen}>
          <CirclePlay size={19} /> Essayer avec des patients fictifs
        </Link>
        <Link to="/fonctionnalites">
          Toutes les fonctionnalités <ArrowRight size={17} />
        </Link>
      </div>
    </section>
  )
}
