import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { X, ArrowUpRight } from 'lucide-react'
import { Brand } from '../components/Brand'
import { useThemeColor } from '../lib/useThemeColor'
import Pavilion from '../maquette/Pavilion'
import { arrival, address } from '../maquette/places'

export { Pavilion as Tour }

export default function PavilionPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const view = arrival(location.search)
  useThemeColor(view.evening ? '#071331' : '#f0f8ff')
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.title = 'Super Orto · Le cabinet en 3D'
  }, [])
  return (
    <main className="pv-world" data-mode={view.evening ? 'soir' : 'jour'}>
      <header className="pv-head">
        <Brand />
        <Link className="pv-launch" to="/demo">
          Voir la démo <ArrowUpRight size={17} />
        </Link>
        <Link to="/#pavillon" className="pv-icon" aria-label="Fermer la visite 3D">
          <X size={20} />
        </Link>
      </header>
      <Pavilion
        choice={view}
        onChange={(v) => navigate(address(v), { replace: true, preventScrollReset: true })}
      />
    </main>
  )
}
