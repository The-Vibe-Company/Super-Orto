import { Link } from 'react-router-dom'
export function Mark() {
  return (
    <svg viewBox="0 0 44 38" className="brand-mark" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="5.6" strokeLinecap="round">
        <path d="M3.5 10.5a18.5 18.5 0 0 0 37 0" transform="translate(0 3)" />
        <path d="M12.5 7.5a9.5 9.5 0 0 0 19 0" transform="translate(0 3)" />
      </g>
    </svg>
  )
}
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
