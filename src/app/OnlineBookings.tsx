import '../styles/families.css'
import { useState, useEffect, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarCheck,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Inbox,
  Link2Off,
  QrCode,
  RefreshCw,
  Settings2,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  bookingStates,
  portalSchema,
  slotText,
  windows,
  type BookingPage,
  type BookingRequest,
  type BookingDesk,
} from '../../shared/booking'
import { capitalize, formatDay } from '../../shared/dates'
import { finishes, materials } from '../../shared/crystal'
import { patientName, reference, samePatient } from '../../shared/models'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { PatientPicker } from './PatientPicker'
import { BookingInvitation } from './BookingInvitation'
import '../styles/booking-desk.css'

const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
export function FirstVisitsLink() {
  const count = useLiveResource<{ count: number; first: number }>('/families/count')
  return (
    <Link className="btn light" to="/app/familles/premiere-visite">
      <Globe size={16} />
      Premières visites{!!count.data?.first && <span className="nav-count">{count.data.first}</span>}
    </Link>
  )
}
function Resources({ practitioner, chair }: { practitioner: string; chair: number }) {
  const { clinic } = useWorkspace()
  return (
    <>
      <label className="field">
        Praticien
        <select name="practitionerId" required defaultValue={practitioner}>
          {clinic.members
            .filter((m) => m.role !== 'assistant')
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </select>
      </label>
      <label className="field">
        Fauteuil
        <select name="chair" required defaultValue={chair}>
          {Array.from({ length: clinic.settings.chairs }, (_, i) => (
            <option key={i} value={i + 1}>
              Fauteuil {i + 1}
            </option>
          ))}
        </select>
      </label>
    </>
  )
}
function PageForm({ page, onClose }: { page: BookingPage | null; onClose: () => void }) {
  const { clinic, identity } = useWorkspace()
  const [initial] = useState(page)
  const { settings: s, version = 0 } = initial || {}
  const { busy, run, error } = useAction()
  const write = useWrite()
  const [week, choose] = useState(s?.weekdays || clinic.settings.workdays)
  const [renew, rotate] = useState(false)
  const [cover, setCover] = useState<NonNullable<BookingPage['settings']['cover']>>(
    s?.cover ?? (s ? 'accueil' : 'cristal'),
  )
  function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const f = Object.fromEntries(new FormData(ev.currentTarget))
    void run(async () => {
      const proposal = portalSchema.safeParse({
        ...f,
        cover,
        chair: Number(f.chair),
        length: Number(f.length),
        weekdays: week,
        delay: Number(f.delay),
        horizon: Number(f.horizon),
      })
      if (!proposal.success)
        throw new Error(proposal.error.issues[0]?.message || 'Vérifiez les paramètres.')
      await write('/booking', 'PUT', { version, settings: proposal.data, published: true, renew })
      toast.success('Page de rendez-vous disponible')
      onClose()
    })
  }
  return (
    <Modal
      title="Premiers rendez-vous en ligne"
      wide
      icon={Globe}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose} disabled={busy}>
            Fermer
          </button>
          <button className="btn" form="online-settings" disabled={busy}>
            <Globe size={16} />
            {initial?.published ? 'Mettre à jour la page' : 'Publier la page'}
          </button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit} id="online-settings">
        <p className="hint full">
          Les visiteurs verront le nom, le lieu, le message, le visuel choisi et les créneaux libres.
          L’équipe valide chaque demande.
        </p>
        <label className="field">
          Nom affiché
          <input
            required
            name="label"
            data-focus
            maxLength={80}
            defaultValue={
              s?.label || (identity.user.demoUntil ? 'Cabinet Azur' : 'Cabinet de démonstration')
            }
          />
        </label>
        <label className="field">
          Lieu fictif (facultatif)
          <input name="place" maxLength={200} defaultValue={s?.place} />
        </label>
        <label className="field full">
          Message d’accueil (facultatif)
          <textarea
            rows={2}
            name="introduction"
            maxLength={420}
            placeholder="Ex. Sélectionnez une date pour votre première visite."
            defaultValue={s?.introduction}
          />
        </label>
        <fieldset className="book-theme full">
          <legend>Visuel de la page</legend>
          {(['accueil', ...finishes] as const).map((theme, i) => (
            <button
              key={theme}
              type="button"
              aria-pressed={cover === theme}
              onClick={() => setCover(theme)}
            >
              <img src={theme === 'accueil' ? '/accueil.webp' : '/cartes/' + theme + '.webp'} alt="" />
              {i ? materials[i - 1] : 'Accueil'}
            </button>
          ))}
        </fieldset>
        <Resources practitioner={s?.practitionerId || identity.user.id} chair={s?.chair || 1} />
        <label className="field">
          Durée de visite
          <select name="length" defaultValue={s?.length || 45}>
            {[20, 30, 45, 60].map((n) => (
              <option value={n} key={n}>
                {n} minutes
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Horaires proposés
          <select name="window" defaultValue={s?.window || 'day'}>
            {Object.entries(windows).map(([v, n]) => (
              <option value={v} key={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Premier jour proposé
          <select name="delay" defaultValue={s?.delay || 1}>
            {[1, 2, 3, 7, 14].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'Dès demain' : 'Dans ' + n + ' jours'}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Jusqu’à
          <select name="horizon" defaultValue={s?.horizon || 21}>
            {[7, 14, 21, 28, 42].map((n) => (
              <option key={n} value={n}>
                {n / 7} semaine{n === 7 ? '' : 's'}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="full book-week">
          <legend>Jours proposés</legend>
          {days.map((d, i) => (
            <button
              type="button"
              key={d}
              disabled={!clinic.settings.workdays.includes(i + 1)}
              aria-label={d}
              aria-pressed={week.includes(i + 1)}
              onClick={() =>
                choose(week.includes(i + 1) ? week.filter((n) => n !== i + 1) : [...week, i + 1])
              }
            >
              {d.slice(0, 3)}
            </button>
          ))}
        </fieldset>
        {initial && (
          <label className="check-line full">
            <input type="checkbox" checked={renew} onChange={(ev) => rotate(ev.target.checked)} />
            Générer une nouvelle adresse et invalider l’ancienne, y compris les cartes déjà imprimées
          </label>
        )}
        <label className="check-line full">
          <input type="checkbox" required />
          Je confirme que les informations publiées sont fictives.
        </label>
        {!!error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}

function PageCard({ page, edit }: { page: BookingPage | null; edit: () => void }) {
  const { clinic } = useWorkspace()
  const [disable, ask] = useState(false)
  const write = useWrite()
  const owner = clinic.role === 'owner'
  const href = page?.published ? window.location.origin + '/rdv/' + page.slug : ''
  const [code, setCode] = useState('')
  useEffect(() => {
    setCode('')
    if (!href) return
    let current = true
    void import('qrcode')
      .then((q) =>
        q.toDataURL(href, { width: 380, margin: 2, color: { dark: '#081e43', light: '#ffffff' } }),
      )
      .then((src) => {
        if (current) setCode(src)
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [href])
  return (
    <aside className="panel pad booking-link">
      <h2>
        <QrCode size={18} />
        Page de rendez-vous
      </h2>
      {!page?.published ? (
        <>
          <p>Le cabinet ne propose pas de première visite en ligne actuellement.</p>
          {owner && (
            <button className="btn sm" onClick={edit}>
              <Globe size={16} />
              Configurer la page
            </button>
          )}
        </>
      ) : (
        <>
          <b className="booking-live">
            <i />
            Ouverte · {page.settings.length} minutes
          </b>
          <BookingInvitation page={page} />
          {code && (
            <a
              className="booking-code"
              download="Rendez-vous-Super-Orto.png"
              href={code}
              title="Télécharger le QR code"
            >
              <img src={code} alt="QR code de la page de rendez-vous" />
            </a>
          )}
          {code && (
            <a href={code} className="link" download="Rendez-vous-Super-Orto.png">
              Télécharger le QR code
            </a>
          )}
          <input
            type="text"
            readOnly
            aria-label="Adresse de prise de rendez-vous"
            value={href}
            onFocus={(e) => e.target.select()}
          />
          <div className="button-row">
            <button
              className="btn sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(href)
                  toast.success('Adresse copiée')
                } catch {
                  toast.info('Sélectionnez le lien pour le copier manuellement.')
                }
              }}
            >
              <Copy size={15} />
              Copier
            </button>
            <a className="btn light sm" href={href} target="_blank" rel="noreferrer">
              Ouvrir <ExternalLink size={15} />
            </a>
          </div>
          {page.expiresAt && (
            <p>Page temporaire valable jusqu’à {formatDay(page.expiresAt, 'HH:mm')}.</p>
          )}
          {owner && (
            <button className="link danger-link" onClick={() => ask(true)}>
              <Link2Off size={15} />
              Désactiver la page
            </button>
          )}
          {disable && (
            <Confirm
              title="Fermer la prise de rendez-vous ?"
              label="Désactiver"
              onClose={() => ask(false)}
              onConfirm={async () => {
                await write('/booking', 'PUT', {
                  settings: page.settings,
                  version: page.version,
                  published: false,
                })
                toast.success('Page désactivée')
              }}
            >
              Le lien, les cartes et leurs QR codes ne permettront plus de déposer de demande. Les
              visites déjà demandées et leurs liens de suivi resteront disponibles.
            </Confirm>
          )}
        </>
      )}
    </aside>
  )
}

function Approve({ request: b, onClose }: { request: BookingRequest; onClose: () => void }) {
  const { patients } = useWorkspace()
  const write = useWrite()
  const { run, busy, error } = useAction()
  const matches = patients.filter((p) => !p.archivedAt && samePatient(p, b.applicant))
  const [mode, choose] = useState(matches.length ? 'existing' : 'new')
  const [patientId, select] = useState<string | null>(null)
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      if (mode === 'existing' && !patientId) throw new Error('Choisissez le dossier du patient.')
      await write('/booking/' + b.id, 'PATCH', {
        version: b.version,
        action: 'approve',
        patientId: mode === 'existing' ? patientId : null,
        chair: Number(f.chair),
        practitionerId: f.practitionerId,
      })
      toast.success('Premier bilan confirmé dans l’agenda')
      onClose()
    })
  }
  return (
    <Modal
      title="Confirmer la visite"
      icon={CalendarCheck}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button className="btn light" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          <button form="accept-request" disabled={busy} className="btn">
            <Check size={16} />
            Confirmer le rendez-vous
          </button>
        </>
      }
    >
      <form id="accept-request" className="form-grid" onSubmit={save}>
        <div className="full desk-person">
          <b>{patientName(b.applicant)}</b>
          <span>
            {b.applicant.birthDate && formatDay(b.applicant.birthDate) + ' · '}
            {b.applicant.email}
          </span>
          <p>
            {capitalize(slotText(b))} · {b.length} min
          </p>
        </div>
        <Resources practitioner={b.practitionerId} chair={b.chair} />
        <div className="full">
          <div className="form-tabs">
            <button type="button" className={mode === 'new' ? 'on' : ''} onClick={() => choose('new')}>
              Nouveau dossier
            </button>
            <button
              type="button"
              className={mode === 'existing' ? 'on' : ''}
              onClick={() => choose('existing')}
            >
              Patient existant
            </button>
          </div>
          {matches.length > 0 && (
            <div className="possible-matches">
              <p>Identité similaire · vérifiez avant de créer un dossier.</p>
              {matches.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    choose('existing')
                    select(p.id)
                  }}
                >
                  {reference(p.number)} · {patientName(p)} · {formatDay(p.birthDate)}
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
          )}
          {mode === 'existing' ? (
            <PatientPicker value={patientId} choose={select} />
          ) : (
            <p className="hint">
              La confirmation créera un dossier à partir des informations fictives du formulaire.
            </p>
          )}
        </div>
        <p className="hint full">
          La décision sera visible sur le lien de suivi de la famille. Aucun e-mail ne sera envoyé.
        </p>
        {!!error && (
          <div className="full">
            <ErrorBox error={error} />
          </div>
        )}
      </form>
    </Modal>
  )
}

function RequestRow({ b }: { b: BookingRequest }) {
  const { clinic } = useWorkspace()
  const [action, choose] = useState('')
  const write = useWrite()
  const close = () => choose('')
  const { applicant: p } = b
  return (
    <article className="request-item">
      <div className="person">
        <Avatar name={patientName(p)} size={40} color={2} />
        <div>
          <b>{patientName(p)}</b>
          <small>
            {p.birthDate && formatDay(p.birthDate) + ' · '}
            {p.email}
          </small>
        </div>
      </div>
      <div className="requested-time">
        <CalendarCheck size={16} />
        {capitalize(slotText(b))} · {b.length} min
      </div>
      <div className="request-foot">
        <span>Reçue le {formatDay(b.submittedAt, "d LLL 'à' HH:mm")}</span>
        {b.state === 'pending' ? (
          <div className="button-row">
            <button className="btn sm light" onClick={() => choose('decline')}>
              Refuser
            </button>
            <button className="btn sm" onClick={() => choose('accept')}>
              Confirmer la visite
            </button>
          </div>
        ) : (
          <div className="button-row">
            {b.patientId ? (
              <Link className="link" to={'/app/patients/' + b.patientId + '?onglet=rdv'}>
                Voir le dossier <ArrowUpRight size={15} />
              </Link>
            ) : (
              <b>{bookingStates[b.state]}</b>
            )}
            {clinic.role === 'owner' && (
              <button
                className="icon-btn danger-link"
                aria-label="Effacer la demande"
                onClick={() => choose('delete')}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        )}
      </div>
      {action === 'accept' && <Approve request={b} onClose={close} />}
      {action === 'decline' && (
        <Confirm
          title="Refuser cette demande ?"
          label="Refuser"
          onClose={close}
          onConfirm={() => write('/booking/' + b.id, 'PATCH', { action: 'decline', version: b.version })}
        >
          La famille verra le refus sur son lien de suivi. Aucun rendez-vous ne sera créé.
        </Confirm>
      )}
      {action === 'delete' && (
        <Confirm
          title="Effacer la demande ?"
          danger
          label="Effacer"
          onClose={close}
          onConfirm={() => write('/booking/' + b.id, 'DELETE', { version: b.version })}
        >
          Les coordonnées du formulaire et le lien de suivi seront supprimés définitivement. Le dossier
          et le rendez-vous déjà créés seront conservés.
        </Confirm>
      )}
    </article>
  )
}

export function OnlineBookings() {
  const { clinic } = useWorkspace()
  const { data, error, refetch, isFetching } = useLiveResource<BookingDesk>('/booking', 20_000)
  const [history, past] = useState(false)
  const [config, open] = useState(false)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Working />
  const pending = data.requests.filter((r) => r.state === 'pending')
  const closed = data.requests.filter((r) => r.state !== 'pending').reverse()
  const list = history ? closed : pending
  const owner = clinic.role === 'owner'
  return (
    <>
      <Link to="/app/familles" className="back">
        <ArrowLeft size={16} />
        Familles
      </Link>
      <div className="page-title">
        <div>
          <h1>Premières visites</h1>
          <p>Demandes reçues depuis la page de rendez-vous.</p>
        </div>
        <div className="button-row">
          <button
            className="icon-btn"
            disabled={isFetching}
            aria-label="Actualiser les premières visites"
            onClick={() => void refetch()}
          >
            <RefreshCw className={isFetching ? 'spin' : ''} size={17} />
          </button>
          {owner && (
            <button className="btn" onClick={() => open(true)}>
              <Settings2 size={17} />
              {data.page ? 'Paramétrer la page' : 'Créer la page'}
            </button>
          )}
        </div>
      </div>
      <div className="family-layout booking-desk">
        <section className="panel">
          <div className="tab-row">
            <button aria-pressed={!history} onClick={() => past(false)}>
              À confirmer <span>{pending.length}</span>
            </button>
            <button aria-pressed={history} onClick={() => past(true)}>
              Historique <span>{closed.length}</span>
            </button>
          </div>
          {list.map((r) => (
            <RequestRow key={r.id} b={r} />
          ))}
          {!list.length && (
            <Empty icon={Inbox} title={history ? 'Aucune demande traitée' : 'Aucune demande en attente'}>
              {data.page?.published
                ? 'Partagez le lien ou imprimez une carte 3D. Les demandes de première visite apparaîtront ici.'
                : owner
                  ? 'Activez votre page pour recevoir les premières demandes en ligne.'
                  : 'Le responsable du cabinet peut ouvrir une page de prise de rendez-vous.'}
            </Empty>
          )}
        </section>
        <PageCard page={data.page} edit={() => open(true)} />
      </div>
      {config && <PageForm page={data.page} onClose={() => open(false)} />}
    </>
  )
}
