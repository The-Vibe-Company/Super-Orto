import { lazy, Suspense, useState, useEffect } from 'react'
import { useNear } from '../lib/useNear'
import { Link, useLocation } from 'react-router-dom'
import { Box, Images, Palette, CirclePlay, ArrowUpRight, ArrowLeft, ScanLine } from 'lucide-react'
import { backToGallery, alternateView } from '../galerie/collection'
import type { Style } from '../attaches/palette'
import { ModelView } from './ModelView'
import { ComparePhotos } from './ComparePhotos'
import bare from '../../server/assets/modele.webp'
import fitted from '../../server/assets/modele-aligneur.webp'

const Colours = lazy(() => import('../attaches/Studio'))
const Playground = lazy(() => import('../odontogram/Playground'))
const options = [
  {
    id: 'model',
    label: 'Modèle 3D',
    short: 'Modèle',
    icon: Box,
    detail:
      'Faites glisser l’arcade pour la tourner. Utilisez le curseur pour voir l’aligneur se poser sur les dents.',
  },
  {
    id: 'schema',
    label: 'Schéma 3D',
    short: 'Schéma',
    icon: ScanLine,
    detail:
      'Posez des repères sur le modèle. Dans le dossier, vous pouvez revoir chaque version du schéma et comparer les changements.',
  },
  {
    id: 'photo',
    label: 'Photos comparées',
    short: 'Photos',
    icon: Images,
    detail:
      'Déplacez la séparation pour voir le modèle avec et sans aligneur, puis affichez les deux photos côte à côte.',
  },
  {
    id: 'colours',
    label: 'Couleurs',
    short: 'Couleurs',
    icon: Palette,
    detail:
      'Choisissez les couleurs des élastiques avec le patient. Dans l’atelier, il peut emporter sa palette en scannant un QR code.',
  },
] as const
const initial = () =>
  location.hash === '#attaches' ? options[3] : location.hash === '#schema-3d' ? options[1] : options[0]

export function ImagingDemo() {
  const gallery = backToGallery(useLocation().state)
  const [section, approaching] = useNear<HTMLElement>(380)
  const [choice, select] = useState<(typeof options)[number]>(initial)
  const [palette, setPalette] = useState<Style>()
  const [visited, remember] = useState(false)
  useEffect(() => {
    function focus() {
      if (['#imagerie', '#schema-3d', '#attaches'].includes(location.hash)) select(initial())
    }
    window.addEventListener('hashchange', focus)
    return () => window.removeEventListener('hashchange', focus)
  }, [])
  const schema = choice.id === 'schema'
  useEffect(() => {
    if (schema && approaching) remember(true)
  }, [approaching, schema])
  return (
    <div className="imaging-room" id="schema-3d">
      <span id="attaches" aria-hidden="true" />
      <section
        className="imaging-demo land-width"
        id="imagerie"
        aria-label="Imagerie interactive"
        ref={section}
      >
        <div className="imaging-choose">
          {gallery ? (
            <Link replace to={gallery} className="return-gallery">
              <ArrowLeft size={17} /> Retour à la galerie
            </Link>
          ) : (
            <span className="land-label">L’imagerie interactive</span>
          )}
          <h2>
            Un sourire,
            <br />
            <em>sous tous les angles.</em>
          </h2>
          <p>{choice.detail}</p>
          <div className="imaging-switch" role="group" aria-label="Choisir la démonstration d’imagerie">
            {options.map(({ id, icon: Icon, label, short }, i) => (
              <button
                type="button"
                aria-label={label}
                key={id}
                aria-pressed={choice.id === id}
                onClick={() => select(options[i])}
              >
                <Icon size={18} />
                <span>
                  {short}
                  <span>{label.slice(short.length)}</span>
                </span>
              </button>
            ))}
          </div>
          <Link className="consult-sample" to={schema ? '/demo?module=schema' : '/consultation'}>
            <CirclePlay size={19} />
            {schema ? 'Essayer dans un dossier fictif' : 'Voir une consultation'}
            <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="imaging-stage">
          {(visited || (schema && approaching)) && (
            <Suspense fallback={schema ? <div className="model-scene" /> : null}>
              <Playground active={schema} spread={alternateView(gallery, 'schema')} />
            </Suspense>
          )}
          {choice.id === 'photo' ? (
            <ComparePhotos
              a={{ src: bare, caption: 'Modèle seul' }}
              b={{ src: fitted, caption: 'Avec aligneur' }}
              initial="slider"
            />
          ) : !approaching ? (
            <div className="model-scene" />
          ) : choice.id === 'colours' ? (
            <Suspense fallback={<div className="model-scene" />}>
              <Colours preview initial={palette} onChange={setPalette} />
            </Suspense>
          ) : schema ? null : (
            <ModelView embedded withTray={alternateView(gallery, 'aligneur') ? 'fitted' : true} />
          )}
        </div>
      </section>
    </div>
  )
}
