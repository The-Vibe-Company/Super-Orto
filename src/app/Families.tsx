import { useFamilyDesk } from './useCabinet'
import { covers, periodsOn } from '../../shared/hours'
import { HouseholdDesk, HouseholdForm } from './Households'
import { homeRef, type Household } from '../../shared/households'
import { Questionnaires } from './Questionnaires'
import { ColourDesk } from './screens'
import { FirstVisitsLink } from './OnlineBookings'
import { OfferList, useOffers } from './Offers'
import { Suspense, useEffect, useState, useRef, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarClock,
  ArrowUpRight,
  House,
  ClipboardCheck,
  ChevronRight,
  Check,
  Copy,
  ExternalLink,
  History,
  Inbox,
  Link2,
  Link2Off,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  UsersRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  familyActions,
  lifetimes,
  preferenceLabels,
  requestStates,
  type CreatedLink,
  type FamilyLink,
  type FamilyRequest,
  type ShareInput,
} from '../../shared/family'
import { matchesPatient, patientName, plain, type PatientSummary } from '../../shared/models'
import { at, formatDay, now, today } from '../../shared/dates'
import { isFree, timeText, type EventDraft, type Visit } from '../../shared/planning'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useLiveResource, useSectionView, useWorkspace, useWrite } from './context'
import { useVisits } from './usePlanning'
import { VisitForm } from './Visits'
import { PatientPicker } from './PatientPicker'
import '../styles/families.css'

function PublicLink({ link, onClose }: { link: CreatedLink; onClose: () => void }) {
  const url = window.location.origin + '/famille#' + link.key
  const [qr, show] = useState('')
  const [copied, mark] = useState(false)
  const { error, run } = useAction()
  useEffect(() => {
    let cancelled = false
    void import('qrcode')
      .then((qr) =>
        qr.toDataURL(url, {
          errorCorrectionLevel: 'M',
          width: 360,
          margin: 3,
          color: { dark: '#081e43', light: '#ffffff' },
        }),
      )
      .then((src) => {
        if (!cancelled) show(src)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [url])
  return (
    <Modal title="Lien famille prêt" icon={QrCode} onClose={onClose}>
      <div className="stack ready-link">
        <p className="hint">
          Valable jusqu’au {formatDay(link.expiresAt, "d LLL yyyy 'à' HH:mm")} pour{' '}
          {link.patients.map((p) => p.alias).join(', ')}.
        </p>
        {qr && (
          <img
            className="share-qr"
            width="188"
            height="188"
            src={qr}
            alt="QR code de l’espace famille"
          />
        )}
        <label className="field">
          Lien à usage privé
          <input
            aria-label="Lien à usage privé"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <p className="warning-line">
          <ShieldCheck size={18} />
          Toute personne disposant du lien peut consulter les rendez-vous et agir sur cet espace. Copiez
          le lien avant de fermer, il ne sera plus affiché.
        </p>
        <div className="button-row">
          <button
            className="btn"
            onClick={() =>
              run(async () => {
                try {
                  await navigator.clipboard.writeText(url)
                  mark(true)
                } catch {
                  throw new Error('Sélectionnez le lien pour le copier manuellement.')
                }
              })
            }
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Lien copié' : 'Copier le lien'}
          </button>
          <a className="btn light" href={url} target="_blank" rel="noopener noreferrer">
            Ouvrir <ExternalLink size={16} />
          </a>
        </div>
        <ErrorBox error={error} />
      </div>
    </Modal>
  )
}
export function FamilyShare({
  household,
  patient,
  onClose,
  onCreated,
}: {
  household?: Household
  patient?: PatientSummary
  onClose: () => void
  onCreated?: (link: CreatedLink) => void
}) {
  const { patients, identity } = useWorkspace()
  const alias = (p: PatientSummary, n: number) =>
    p.isExample ? p.firstName.slice(0, 38) : 'Patient ' + n
  const available =
    household?.patientIds.flatMap((id) => patients.find((p) => p.id === id && !p.archivedAt) ?? []) ?? []
  const [chosen, setChosen] = useState<ShareInput['patients']>(() =>
    (household ? available : patient ? [patient] : []).map((p, i) => ({
      id: p.id,
      alias: alias(p, i + 1),
    })),
  )
  const [add, adding] = useState(!patient && !household),
    [result, setResult] = useState<CreatedLink>()
  const { run, error, setError, busy } = useAction()
  const write = useWrite()
  function choose(id: string | null) {
    if (!id) return
    if (chosen.some((x) => x.id === id)) {
      setError('Ce patient figure déjà sur ce lien.')
      return
    }
    const p = patients.find((p) => p.id === id)
    if (!p) return
    setChosen([
      ...chosen,
      {
        id,
        alias: alias(p, household ? available.findIndex((x) => x.id === p.id) + 1 : chosen.length + 1),
      },
    ])
    adding(false)
    setError('')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const days = Number(new FormData(e.currentTarget).get('days'))
    void run(async () => {
      const link = await write<CreatedLink>('/families', 'POST', {
        days,
        patients: chosen,
        household: household ? homeRef(household) : undefined,
      })
      setResult(link)
      onCreated?.(link)
    })
  }
  if (result) return <PublicLink link={result} onClose={onClose} />
  return (
    <Modal
      title="Partager l’agenda famille"
      icon={UsersRound}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn light" onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            type="submit"
            form="family-share"
            disabled={!chosen.length || add || busy}
          >
            <Link2 size={16} />
            Créer le lien privé
          </button>
        </>
      }
    >
      <form className="stack" id="family-share" onSubmit={submit}>
        <p className="hint">
          Les personnes réunies sur un même lien voient les rendez-vous à venir de tout le groupe. Les
          dossiers, motifs, photos et règlements restent masqués.
        </p>
        {household && <h3>{household.label}</h3>}
        {chosen.map(({ id, alias }, i) => {
          const p = patients.find((p) => p.id === id)
          return p ? (
            <div className="family-share-row" key={id}>
              <div className="person">
                <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={34} />
                <b>{patientName(p)}</b>
              </div>
              <label className="field">
                Nom visible par la famille
                <input
                  value={alias}
                  required
                  maxLength={38}
                  onChange={(e) =>
                    setChosen(chosen.map((x) => (x.id === id ? { ...x, alias: e.target.value } : x)))
                  }
                />
              </label>
              {(!patient || i > 0) && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Retirer ' + patientName(p)}
                  onClick={() => {
                    setChosen(chosen.filter((p) => p.id !== id))
                    if (!household && chosen.length === 1) adding(true)
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
          ) : null
        })}
        {household ? (
          <div className="button-row">
            {available
              .filter((p) => !chosen.some((q) => q.id === p.id))
              .map((p) => (
                <button type="button" className="btn sm light" onClick={() => choose(p.id)} key={p.id}>
                  <Plus size={14} />
                  {patientName(p)}
                </button>
              ))}
          </div>
        ) : add ? (
          <div className="stack">
            <PatientPicker value={null} choose={choose} />
            {!!chosen.length && (
              <button type="button" className="link" onClick={() => adding(false)}>
                Ne pas ajouter d’autre patient
              </button>
            )}
          </div>
        ) : (
          chosen.length < 6 && (
            <button type="button" className="link inline-icon" onClick={() => adding(true)}>
              <Plus size={16} />
              Ajouter un membre de la famille
            </button>
          )
        )}
        {identity.user.demoUntil ? (
          <>
            <input type="hidden" name="days" value="1" />
            <p className="hint">
              Ce lien expirera à la fin de votre démo, au plus tard à{' '}
              {formatDay(identity.user.demoUntil, 'HH:mm')}.
            </p>
          </>
        ) : (
          <label className="field">
            Durée de validité
            <select name="days" defaultValue="7">
              {lifetimes.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? '24 heures' : n + ' jours'}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="family-consent">
          <input type="checkbox" required />
          Je confirme que les dossiers sont fictifs et que ce groupe peut partager le même agenda.
        </label>
        <ErrorBox error={error} />
      </form>
    </Modal>
  )
}
function ActiveLink({ link: l }: { link: FamilyLink }) {
  const { clinic, patients } = useWorkspace()
  const write = useWrite()
  const [confirm, setConfirm] = useState(false)
  const names = l.patients
    .map((p) => patients.find((item) => item.id === p.id))
    .filter((p): p is PatientSummary => !!p)
    .map(patientName)
    .join(', ')
  return (
    <div className="family-link-row">
      <i>
        <Link2 size={18} />
      </i>
      <div>
        <b>{names}</b>
        <small>
          Créé le {formatDay(l.createdAt, 'dd/LL/yyyy')} ·{' '}
          {clinic.members.find((m) => m.id === l.createdBy)?.name || 'Ancien membre'}
        </small>
        <small>
          {l.householdId && 'Lien du foyer · '}Expire le {formatDay(l.expiresAt, "dd/LL/yyyy 'à' HH:mm")}
        </small>
      </div>
      <button className="btn light sm" onClick={() => setConfirm(true)}>
        <Link2Off size={15} />
        Désactiver
      </button>
      {confirm && (
        <Confirm
          title="Désactiver cet accès ?"
          label="Désactiver le lien"
          danger
          onClose={() => setConfirm(false)}
          onConfirm={async () => {
            await write('/families/' + l.id, 'DELETE')
            toast.success('Accès désactivé')
          }}
        >
          L’agenda de {names} ne sera plus accessible avec ce lien ou son QR code. Les demandes déjà
          reçues restent dans la liste.
        </Confirm>
      )}
    </div>
  )
}
function RequestCard({
  item: r,
  patient: p,
  visit: v,
  visits,
}: {
  item: FamilyRequest
  patient: PatientSummary
  visit?: Visit
  visits: Visit[]
}) {
  const { clinic } = useWorkspace()
  const write = useWrite()
  const [confirm, setConfirm] = useState(''),
    [draft, setDraft] = useState<EventDraft>()
  const [snapshot, capture] = useState<Visit>()
  const pending = r.state === 'pending'
  function respond(action: string) {
    setConfirm(action)
    capture(v)
  }
  function move() {
    if (!v) return
    const target =
      r.preferredDay && r.preferredDay >= today()
        ? r.preferredDay
        : at(v.day < today() ? today() : v.day)
            .plus({ days: 1 })
            .toISODate()!
    const t = now()
    const start = Math.max(
      clinic.settings.open * 60,
      r.preference === 'pm' ? 720 : r.preference === 'late' ? 960 : 0,
      target === today() ? Math.ceil((t.hour * 60 + t.minute + 1) / 5) * 5 : 0,
    )
    const end = Math.min(clinic.settings.close * 60, r.preference === 'am' ? 720 : 1320)
    const date = at(target)
    if (clinic.settings.workdays.includes(date.weekday)) {
      const periods = periodsOn(clinic.settings, target, v.practitionerId)
      for (let minute = start; minute + v.length <= end; minute += 5) {
        if (!covers(periods, minute, minute + v.length)) continue
        if (target === v.day && v.minute === minute) continue
        const slot = { ...v, minute, day: target }
        if (visits.every((other) => other.id === v.id || isFree(slot, other))) {
          setDraft({ visit: v, minute, day: target })
          return
        }
      }
    }
    setDraft({ visit: v, day: target })
  }
  const action =
    confirm === 'cancel'
      ? 'Annuler le rendez-vous'
      : confirm === 'called'
        ? 'Marquer le rappel effectué'
        : 'Refuser la demande'
  const phone = p.guardianPhone || p.phone
  return (
    <article className="family-request">
      <div className="case-head">
        <Link className="person" to={'/app/patients/' + p.id + '?onglet=famille'}>
          <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={38} />
          <div>
            <b>{patientName(p)}</b>
            <small>Reçue le {formatDay(r.createdAt, "dd/LL/yyyy 'à' HH:mm")}</small>
          </div>
        </Link>
        <span
          className={
            'badge ' +
            (pending ? 'status-waiting' : r.state === 'handled' ? 'status-confirmed' : 'status-done')
          }
        >
          {requestStates[r.state]}
        </span>
      </div>
      <div>
        <h3>
          {familyActions[r.kind]}
          {r.day ? ' · ' + formatDay(r.day) + ' à ' + timeText(r.minute!) : ''}
        </h3>
        {r.kind !== 'cancel' && (
          <p>
            Souhait · {r.preferredDay ? formatDay(r.preferredDay) + ' · ' : ''}
            {preferenceLabels[r.preference]}
          </p>
        )}
        {pending && phone && (
          <p className="inline-icon">
            <Phone size={14} />
            {phone}
            {p.guardianPhone ? ' · Responsable' : ''}
          </p>
        )}
        {!pending && r.answeredAt && (
          <p>
            Le {formatDay(r.answeredAt, "dd/LL/yyyy 'à' HH:mm")}{' '}
            {clinic.members.find((m) => m.id === r.answeredBy)?.name}
          </p>
        )}
      </div>
      {pending && (
        <div className="button-row">
          {r.kind === 'move' && v && (
            <button className="btn sm" onClick={move}>
              <CalendarClock size={15} />
              Déplacer le rendez-vous
            </button>
          )}
          {r.kind === 'cancel' && v && (
            <button className="btn sm" onClick={() => respond('cancel')}>
              Accepter l’annulation
            </button>
          )}
          {r.kind === 'call' && (
            <button className="btn sm" onClick={() => respond('called')}>
              <Check size={15} />
              Rappel effectué
            </button>
          )}
          <button className="btn light sm" onClick={() => respond('decline')}>
            Refuser
          </button>
        </div>
      )}
      {draft && <VisitForm draft={draft} requestId={r.id} onClose={() => setDraft(undefined)} />}
      {confirm && (
        <Confirm
          title={action + ' ?'}
          label={action}
          danger={confirm !== 'called'}
          onClose={() => setConfirm('')}
          onConfirm={async () => {
            await write('/family-requests/' + r.id, 'PATCH', {
              action: confirm,
              version: snapshot?.version,
            })
            toast.success('Demande traitée')
            setConfirm('')
          }}
        >
          {confirm === 'cancel' ? 'Le créneau sera libéré dans l’agenda. ' : ''}La réponse sera visible
          dans l’espace famille. Aucun message externe ne sera envoyé.
        </Confirm>
      )}
    </article>
  )
}
export function Families({ patient }: { patient?: PatientSummary }) {
  const { links, requests, isPending, error } = useFamilyDesk()
  const { refresh, identity, clinic } = useWorkspace()
  const professional = clinic.role !== 'assistant'
  const { people, visits } = useVisits()
  const [tab, setTab] = useSectionView([
    'pending',
    'homes',
    'links',
    'forms',
    'offers',
    'history',
    ...(professional ? ['couleurs'] : []),
  ])
  const households = useLiveResource<Household[]>('/households')
  const homes = (households.data ?? []).filter((h) => !patient || h.patientIds.includes(patient.id))
  const [creating, create] = useState(false)
  const [selected, select] = useState('')
  const [sharing, share] = useState<Household>()
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const nav = strip.current,
      target = nav?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (!nav || !target) return
    const align = () => {
      if (nav.scrollWidth <= nav.clientWidth) return
      const d = target.getBoundingClientRect().left - nav.getBoundingClientRect().left
      if (d < 0 || d + target.offsetWidth > nav.clientWidth)
        nav.scrollLeft += d - (nav.clientWidth - target.offsetWidth) / 2
    }
    align()
    const size = new ResizeObserver(align)
    size.observe(nav)
    size.observe(target)
    return () => size.disconnect()
  }, [tab])
  const { data: inbox } = useLiveResource<{
    count: number
    first: number
    forms: number
    colours: number
  }>('/families/count')
  const { data: offers = [] } = useOffers()
  const [add, open] = useState(false),
    [term, search] = useState('')
  const filtered = requests.filter((r) => !patient || r.patientId === patient.id)
  const active = links.filter((l) => !patient || l.patients.some((p) => p.id === patient.id))
  const pending = filtered.filter((r) => r.state === 'pending')
  const closed = filtered.filter((r) => r.state !== 'pending')
  const matches = (id: string) => {
    const p = people.get(id)
    return !!p && matchesPatient(p, term)
  }
  const results = (tab === 'pending' ? pending : closed).filter(
    (r) => matches(r.patientId) || plain(familyActions[r.kind]).includes(plain(term)),
  )
  const shown = active.filter((l) => l.patients.some((p) => matches(p.id)))
  const [loading, setLoading] = useState(false)
  async function reload() {
    setLoading(true)
    try {
      await refresh()
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <div className={patient ? 'section-title' : 'page-title'}>
        <div>
          {patient ? <h2>Famille</h2> : <h1>Familles</h1>}
          <p className="hint">Foyers, rendez-vous et échanges avec les familles.</p>
        </div>
        <div className="button-row">
          <button
            className="icon-btn"
            aria-label="Actualiser les demandes"
            title="Actualiser"
            disabled={loading}
            onClick={reload}
          >
            <RefreshCw size={17} className={loading ? 'spin' : ''} />
          </button>
          {!patient && <FirstVisitsLink />}
          {!patient?.archivedAt &&
            (tab === 'homes' ? (
              <button className="btn" onClick={() => create(true)}>
                <Plus size={17} />
                Nouveau foyer
              </button>
            ) : (
              <button className="btn" onClick={() => open(true)}>
                <QrCode size={17} />
                Créer un lien famille
              </button>
            ))}
        </div>
      </div>
      <div className="tab-row family-tabs" ref={strip}>
        {[
          ['pending', 'Demandes', pending.length],
          ['homes', 'Foyers', homes.length],
          ['links', 'Liens actifs', active.length],
          ['forms', 'Questionnaires', patient ? null : (inbox?.forms ?? 0)],
          ...(professional ? [['couleurs', 'Couleurs', patient ? null : (inbox?.colours ?? 0)]] : []),
          [
            'offers',
            'Propositions',
            offers.filter((o) => o.status === 'open' && (!patient || o.patientId === patient.id)).length,
          ],
          ['history', 'Historique', closed.length],
        ].map(([key, title, n]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              search('')
              setTab(String(key))
            }}
          >
            {title}
            {n !== null && <span>{n}</span>}
          </button>
        ))}
      </div>
      {tab === 'couleurs' && professional ? (
        <Suspense fallback={<Working />}>
          <ColourDesk patient={patient} />
        </Suspense>
      ) : tab === 'homes' ? (
        households.isPending ? (
          <Working />
        ) : households.error ? (
          <ErrorBox error={households.error} />
        ) : (
          <HouseholdDesk
            term={term}
            search={search}
            homes={homes}
            links={active}
            patient={patient}
            selected={selected}
            select={select}
            onShare={share}
            onLinks={() => {
              search('')
              setTab('links')
            }}
            onAdd={() => create(true)}
          />
        )
      ) : (
        <div className="family-layout">
          <section className="panel">
            {!patient && (
              <div className="list-filters">
                <label className="search-field">
                  <Search size={16} />
                  <input
                    aria-label="Rechercher une famille"
                    type="search"
                    value={term}
                    onChange={(e) => search(e.target.value)}
                    placeholder="Nom, prénom, téléphone…"
                  />
                </label>
              </div>
            )}
            {isPending ? (
              <Working />
            ) : error ? (
              <ErrorBox error={error} />
            ) : tab === 'forms' ? (
              <Questionnaires patient={patient} links={active} term={term} />
            ) : tab === 'offers' ? (
              <OfferList patient={patient} term={term} />
            ) : tab === 'links' ? (
              shown.length ? (
                shown.map((l) => <ActiveLink link={l} key={l.id} />)
              ) : (
                <Empty icon={Link2} title="Aucun lien actif">
                  Créez un accès pour un ou plusieurs patients fictifs.
                </Empty>
              )
            ) : results.length ? (
              results.map(
                (r) =>
                  people.has(r.patientId) && (
                    <RequestCard
                      key={r.id}
                      item={r}
                      patient={people.get(r.patientId)!}
                      visit={visits.find((v) => v.id === r.visitId)}
                      visits={visits}
                    />
                  ),
              )
            ) : (
              <Empty
                icon={tab === 'pending' ? Inbox : History}
                title={tab === 'pending' ? 'Aucune demande en attente' : 'Aucune demande dans cette vue'}
              >
                Les familles peuvent demander à déplacer ou annuler un rendez-vous, ou à être rappelées.
              </Empty>
            )}
          </section>
          <aside className="panel family-instructions">
            <img src="/famille.webp" alt="" width="760" height="504" />
            <div>
              <h2>En famille</h2>
              <button className="family-side-action" onClick={() => setTab('homes')}>
                <i>
                  <House size={18} />
                </i>
                <span>
                  <b>Réunir les dossiers</b>
                  <small>
                    {homes.length
                      ? homes.length + (homes.length === 1 ? ' foyer associé' : ' foyers associés')
                      : 'Créer un foyer'}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
              {tab !== 'forms' && (
                <button className="family-side-action" onClick={() => setTab('forms')}>
                  <i>
                    <ClipboardCheck size={18} />
                  </i>
                  <span>
                    <b>Préparer une visite</b>
                    <small>Questionnaire à remplir</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              )}
              {tab !== 'links' && (
                <button className="family-side-action" onClick={() => setTab('links')}>
                  <i>
                    <Link2 size={18} />
                  </i>
                  <span>
                    <b>Gérer les accès</b>
                    <small>
                      {active.length
                        ? active.length + (active.length > 1 ? ' liens privés' : ' lien privé')
                        : 'Aucun lien actif'}
                    </small>
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              )}
              <details>
                <summary>
                  <ShieldCheck size={16} />
                  Comment partager un agenda ?
                </summary>
                <ol>
                  <li>Choisissez les dossiers à regrouper et les noms visibles par la famille.</li>
                  <li>Copiez le lien ou scannez son QR code avant de fermer la fenêtre.</li>
                  <li>
                    Les confirmations s’inscrivent dans l’agenda. L’équipe garde la main sur les
                    déplacements et annulations.
                  </li>
                </ol>
                <p>
                  {identity.user.demoUntil
                    ? 'Les liens expirent à la fin de cette démo.'
                    : 'Les liens expirent après 1, 7 ou 30 jours.'}{' '}
                  Vous pouvez les désactiver dans « Liens actifs ».
                </p>
              </details>
            </div>
          </aside>
        </div>
      )}
      {creating && (
        <HouseholdForm
          patient={patient}
          onSaved={(h) => {
            select(h.id)
            search('')
            setTab('homes')
          }}
          onClose={() => create(false)}
        />
      )}
      {sharing && <FamilyShare household={sharing} onClose={() => share(undefined)} />}
      {add && (
        <FamilyShare patient={patient} onClose={() => open(false)} onCreated={() => setTab('links')} />
      )}
    </>
  )
}
