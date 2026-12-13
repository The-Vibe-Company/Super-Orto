import { Link } from 'react-router-dom'
import { Mark } from './Mark'
export { Mark }
export function Brand({ small = false }: { small?: boolean }) {
  return (
    <Link
      to="/"
      className={'brand' + (small ? ' brand-small' : '')}
      onClick={() => window.scrollTo({ top: 0, behavior: 'instant' })}
      aria-label="Super Orto, accueil"
    >
      <Mark />
      <span>Super Orto</span>
    </Link>
  )
}
