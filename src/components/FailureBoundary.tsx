import { Component, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { Mark } from './Brand'

type Props = { children: ReactNode; screen?: string }

// A tab can outlive its deployment. Keep other sections accessible and let the
// user decide when to reload, so a failed import never triggers a reload loop.
export class FailureBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.screen !== this.props.screen) {
      this.setState({ failed: false })
    }
  }

  render() {
    if (!this.state.failed) return this.props.children
    const cabinet = window.location.pathname.startsWith('/app')
    return (
      <div className={'recovery' + (this.props.screen ? ' embedded' : '')}>
        <section role="alert">
          <Mark />
          <h1>Impossible d’ouvrir cette page</h1>
          <p>
            La connexion a peut-être été interrompue ou une mise à jour est disponible. Vérifiez votre
            connexion, puis actualisez la page.
          </p>
          <div>
            <button type="button" className="btn" onClick={() => window.location.reload()}>
              <RefreshCw size={17} /> Actualiser la page
            </button>
            <a className="btn light" href={cabinet ? '/app' : '/'}>
              {cabinet ? 'Revenir au cabinet' : 'Retour à l’accueil'}
            </a>
          </div>
        </section>
      </div>
    )
  }
}
