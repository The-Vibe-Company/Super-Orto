import { useState } from 'react'
import { useNear } from '../lib/useNear'
import { Link } from 'react-router-dom'
import { Box, Images, CirclePlay, ArrowUpRight } from 'lucide-react'
import { ModelView } from './ModelView'
import { ComparePhotos } from './ComparePhotos'
import bare from '../../server/assets/modele.webp'
import fitted from '../../server/assets/modele-aligneur.webp'

export function ImagingDemo() {
  const [section, approaching] = useNear<HTMLElement>(380)
  const [photo, photos] = useState(false)
  return (
    <div className="imaging-room">
      <section className="imaging-demo land-width" id="imagerie" ref={section}>
        <div>
          <span className="land-label">L’imagerie interactive</span>
          <h2>
            Un sourire,
            <br />
            <em>sous tous les angles.</em>
          </h2>
          <p>
            Montrez à une famille ce que vous voyez. Faites tourner une arcade en 3D ou faites glisser le
            curseur pour comparer deux clichés.
          </p>
          <div className="imaging-switch" role="group" aria-label="Choisir la démonstration d’imagerie">
            <button aria-pressed={!photo} onClick={() => photos(false)}>
              <Box size={18} />
              Modèle 3D
            </button>
            <button aria-pressed={photo} onClick={() => photos(true)}>
              <Images size={18} />
              Photos comparées
            </button>
          </div>
          <Link className="consult-sample" to="/consultation">
            <CirclePlay size={19} />
            Voir une consultation
            <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="imaging-stage">
          {photo ? (
            <ComparePhotos
              a={{ src: bare, caption: 'Modèle seul' }}
              b={{ src: fitted, caption: 'Avec aligneur' }}
              initial="slider"
            />
          ) : approaching ? (
            <ModelView embedded />
          ) : (
            <div className="model-scene" />
          )}
        </div>
      </section>
    </div>
  )
}
