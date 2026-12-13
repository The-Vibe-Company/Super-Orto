import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { BellRing, Check, Copy, ExternalLink, Monitor, Power, RefreshCw, X } from 'lucide-react'
import { callActive, ticketNumber, type DisplayLink } from '../../shared/reception'
import type { Visit } from '../../shared/planning'
import { formatDay } from '../../shared/dates'
import { Confirm, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import '../styles/reception.css'

export function CallTicket({ visit: v, blocked = false }: { visit: Visit; blocked?: boolean }) {
  const write = useWrite()
  const { run, error, busy } = useAction()
  if (v.status !== 'waiting' || !v.ticket) return null
  const active = callActive(v.calledAt)
  const number = ticketNumber(v.ticket)
  function call(show: boolean) {
    void run(async () => {
      await write('/visits/' + v.id + '/call', 'POST', { version: v.version, active: show })
      toast.success(show ? 'Appel ' + number + ' · Fauteuil ' + v.chair : 'Appel retiré')
    })
  }
  return (
    <>
      <section className={'ticket-row' + (active ? ' active' : '')}>
        <span>
          <b>{number}</b>
          <small>
            {active ? 'Appel en cours' : v.familyArrival ? 'Signalé en ligne' : 'Numéro à remettre'}
          </small>
        </span>
        <div>
          {active && (
            <button
              className="icon-btn"
              disabled={busy}
              onClick={() => call(false)}
              title="Retirer l’appel"
              aria-label="Retirer l’appel"
            >
              <X size={15} />
            </button>
          )}
          <button
            className="btn light sm"
            type="button"
            disabled={busy || blocked}
            onClick={() => call(true)}
          >
            <BellRing size={14} />
            {active ? 'Rappeler' : 'Appeler'}
          </button>
        </div>
      </section>
      <ErrorBox error={error} />
    </>
  )
}

export function ScreenButton() {
  const [open, show] = useState(false)
  const { data, error, isPending } = useLiveResource<{ screen: DisplayLink | null }>('/screen', 60_000)
  const screen = data?.screen
  return (
    <>
      <button className="btn light" type="button" onClick={() => show(true)}>
        <Monitor size={16} />
        Écran d’appel{screen && <i className="screen-indicator" title="Lien actif" />}
      </button>
      {open && (
        <Modal title="Écran de salle d’attente" icon={Monitor} onClose={() => show(false)}>
          {isPending ? (
            <Working />
          ) : error ? (
            <ErrorBox error={error} />
          ) : (
            <ScreenControls current={screen ?? null} onClose={() => show(false)} />
          )}
        </Modal>
      )}
    </>
  )
}
function ScreenControls({ current, onClose }: { current: DisplayLink | null; onClose: () => void }) {
  const { clinic } = useWorkspace()
  const { run, error, busy } = useAction()
  const write = useWrite()
  const [link, set] = useState<DisplayLink & { key: string }>()
  const [action, ask] = useState<'new' | 'revoke'>()
  const [copied, mark] = useState(false)
  const href = link && link.id === current?.id ? location.origin + '/salle#' + link.key : ''
  async function generate() {
    const item = await write<DisplayLink & { key: string }>('/screen', 'POST', {
      previous: current?.id ?? null,
    })
    set(item)
    mark(false)
  }
  return (
    <div className="stack display-settings">
      <div className="display-preview">
        <small>Exemple d’appel</small>
        <span>A01</span>
        <strong>Fauteuil 2</strong>
      </div>
      <p>
        Remettez son numéro au patient dès l’arrivée. Cliquez sur <b>Appeler</b> pour afficher le numéro
        et le fauteuil pendant trois minutes ou jusqu’à l’installation.
      </p>
      {current ? (
        <div className="screen-current">
          <b>
            <i className="screen-indicator" /> Lien actif jusqu’au{' '}
            {formatDay(current.expiresAt, "d LLL 'à' HH:mm")}
          </b>
          {href ? (
            <>
              <p>
                Ouvrez ce lien sur un écran dédié, sans session du cabinet. Copiez-le avant de fermer
                cette fenêtre.
              </p>
              <div className="button-row">
                <a className="btn sm" href={href} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={15} />
                  Ouvrir l’écran
                </a>
                <button
                  className="btn light sm"
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(href)
                      mark(true)
                    })
                  }
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copié' : 'Copier le lien'}
                </button>
              </div>
            </>
          ) : (
            <p>Le lien n’est visible qu’à sa création. Recréez-le si vous changez d’écran.</p>
          )}
          <div className="button-row">
            {!href && (
              <button className="btn light sm" onClick={() => ask('new')}>
                <RefreshCw size={14} />
                Renouveler le lien
              </button>
            )}
            <button className="btn plain sm" onClick={() => ask('revoke')}>
              <Power size={14} />
              Déconnecter
            </button>
          </div>
        </div>
      ) : (
        <button className="btn" onClick={() => run(generate)} disabled={busy}>
          <Monitor size={16} />
          Activer l’écran d’appel
        </button>
      )}
      <p className="hint">
        Aucun nom, motif ni dossier n’apparaît sur l’écran. Le lien expire au plus tard dans 12 h.
      </p>
      <p className="hint">
        {clinic.settings.allowCheckIn
          ? 'Les familles peuvent signaler leur arrivée depuis leur espace.'
          : 'L’arrivée est enregistrée par l’équipe.'}{' '}
        {clinic.role === 'owner' && (
          <Link className="link" to="/app/parametres?onglet=cabinet" onClick={onClose}>
            Régler l’accueil
          </Link>
        )}
      </p>
      <ErrorBox error={error} />
      {action && current && (
        <Confirm
          title={action === 'new' ? 'Remplacer ce lien ?' : 'Déconnecter l’écran ?'}
          label={action === 'new' ? 'Créer le nouveau lien' : 'Couper l’affichage'}
          onClose={() => ask(undefined)}
          onConfirm={async () => {
            if (action === 'new') await generate()
            else {
              await write('/screen/' + current.id, 'DELETE')
              set(undefined)
            }
          }}
        >
          Les écrans utilisant le lien actuel cesseront d’afficher les appels à leur prochaine
          actualisation.
        </Confirm>
      )}
    </div>
  )
}
