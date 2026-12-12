import { useEffect, useRef, useState } from 'react'
import { Box, Images } from 'lucide-react'
import { ModelView } from './ModelView'
import { ComparePhotos } from './ComparePhotos'
import bare from '../../server/assets/modele.webp'
import fitted from '../../server/assets/modele-aligneur.webp'

export function ImagingDemo() {
  const section = useRef<HTMLElement>(null)
  const [approaching, show] = useState(false)
  const [photo, photos] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        show(true)
        observer.disconnect()
      },
      { rootMargin: '380px 0px' },
    )
    observer.observe(section.current!)
    return () => observer.disconnect()
  }, [])
  return (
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
  )
}
