import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { X, ArrowUpRight } from 'lucide-react'
import { Brand } from '../components/Brand'
import { useThemeColor } from '../lib/useThemeColor'
import Pavilion from '../maquette/Pavilion'
import { arrival, address } from '../maquette/places'
import { preview } from '../../shared/azur'
import { backToGallery } from '../galerie/collection'

export { Pavilion as Tour }

export default function PavilionPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const view = arrival(location.search)
  const gallery = backToGallery(location.state)
  useThemeColor(view.evening ? '#071331' : '#f0f8ff')
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  const { title } = preview(view)
  useEffect(() => {
    document.title = title
  }, [title])
  return (
    <main className="pv-world" data-mode={view.evening ? 'soir' : 'jour'}>
      <header className="pv-head">
        <Brand />
        <Link className="pv-launch" to="/demo">
          Voir la démo <ArrowUpRight size={17} />
        </Link>
        <Link
          to={gallery ?? '/#pavillon'}
          replace={!!gallery}
          className="pv-icon"
          aria-label={gallery ? 'Retour à la galerie' : 'Fermer la visite 3D'}
        >
          <X size={20} />
        </Link>
      </header>
      <Pavilion
        choice={view}
        onChange={(v) =>
          navigate(address(v), {
            replace: true,
            preventScrollReset: true,
            state: gallery ? { gallery } : null,
          })
        }
      />
    </main>
  )
}
