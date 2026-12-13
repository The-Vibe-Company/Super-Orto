import { GroupPlanner } from './GroupPlanner'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  ContactRound,
  House,
  Link2,
  Mail,
  PenLine,
  Phone,
  Plus,
  QrCode,
  ReceiptText,
  Search,
  ShieldCheck,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatDay } from '../../shared/dates'
import { preferenceLabels, stillFuture, type FamilyLink } from '../../shared/family'
import { matchesPatient, patientName, plain, reference, type PatientSummary } from '../../shared/models'
import { householdSchema, type Household } from '../../shared/households'
import { timeText } from '../../shared/planning'
import { summarize } from '../../shared/finance'
import { statements } from '../../shared/statements'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { useAction, useWorkspace, useWrite } from './context'
import { useVisits } from './usePlanning'
import { PatientPicker } from './PatientPicker'
import { VisitForm } from './Visits'
import { useFinance } from './Finance'
import { StatementDialog } from './Statements'
import { QuoteDetails } from './QuoteDetails'
import '../styles/households.css'

type Close = { onClose: () => void }
export function HouseholdForm({
  initial,
  patient,
  onClose,
  onSaved,
}: Close & { initial?: Household; patient?: PatientSummary; onSaved: (home: Household) => void }) {
  const { patients } = useWorkspace()
  const write = useWrite()
  const { run, busy, error, setError } = useAction()
  const [patientIds, setIds] = useState(initial?.patientIds ?? (patient ? [patient.id] : []))
  const [adding, add] = useState(!patientIds.length)
  const [label, setLabel] = useState(initial?.label ?? (patient ? 'Famille ' + patient.lastName : ''))
  const [contact, name] = useState(initial?.contact ?? patient?.guardianName ?? '')
  const [phone, number] = useState(initial?.phone ?? patient?.guardianPhone ?? '')
  function choose(id: string | null) {
    if (!id) return
    if (patientIds.includes(id)) {
      setError('Ce dossier est déjà dans le foyer.')
      return
    }
    const p = patients.find((p) => p.id === id)
    if (!initial && p && !patientIds.length) {
      if (!label) setLabel('Famille ' + p.lastName)
      if (!contact) name(p.guardianName)
      if (!phone) number(p.guardianPhone)
    }
    setIds([...patientIds, id])
    add(false)
    setError('')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const input = householdSchema.safeParse({
      patientIds,
      label,
      contact,
      phone,
      email: String(form.get('email')).trim(),
      preference: form.get('preference'),
    })
    if (!input.success) {
      setError('Vérifiez les coordonnées et ajoutez au moins un dossier.')
      return
    }
    void run(async () => {
      const saved = initial
        ? await write<Household>('/households/' + initial.id, 'PUT', {
            ...input.data,
            version: initial.version,
          })
        : await write<Household>('/households', 'POST', input.data)
      toast.success(initial ? 'Foyer mis à jour' : 'Foyer créé')
      onSaved(saved)
      onClose()
    })
  }
  return (
    <Modal
      title={initial ? 'Modifier le foyer' : 'Nouveau foyer'}
      icon={House}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn light" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn" form="household-form" disabled={busy || !patientIds.length || adding}>
            {initial ? 'Enregistrer les modifications' : 'Créer le foyer'}
          </button>
        </>
      }
    >
      <form id="household-form" className="stack" onSubmit={submit}>
        <p className="hint">
          Les coordonnées restent dans le cabinet. Un patient peut appartenir à plusieurs foyers. Chaque
          lien de partage se crée séparément.
        </p>
        <div className="household-edit">
          {patientIds.map((id) => {
            const p = patients.find((p) => p.id === id)
            return (
              p && (
                <div className="person" key={id}>
                  <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={32} />
                  <div>
                    <b>{patientName(p)}</b>
                    <small>
                      {reference(p.number)}
                      {p.archivedAt ? ' · Archivé' : ''}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={'Détacher ' + patientName(p)}
                    onClick={() => {
                      setIds(patientIds.filter((item) => item !== id))
                      if (patientIds.length === 1) add(true)
                    }}
                  >
                    <X size={15} />
                  </button>
                </div>
              )
            )
          })}
        </div>
        {adding ? (
          <>
            <PatientPicker value={null} choose={choose} />
            {!!patientIds.length && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  add(false)
                  setError('')
                }}
              >
                Terminer la sélection
              </button>
            )}
          </>
        ) : (
          patientIds.length < 6 && (
            <button type="button" className="link inline-icon" onClick={() => add(true)}>
              <Plus size={16} />
              Ajouter un dossier
            </button>
          )
        )}
        <div className="form-grid">
          <label className="field">
            Nom du foyer *
            <input
              required
              maxLength={100}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Famille Martin"
            />
          </label>
          <label className="field">
            Contact principal
            <input
              maxLength={120}
              value={contact}
              onChange={(e) => name(e.target.value)}
              placeholder="Camille Martin"
            />
          </label>
          <label className="field">
            Téléphone du foyer
            <input
              type="tel"
              maxLength={35}
              value={phone}
              onChange={(e) => number(e.target.value)}
              placeholder="00 00 00 00 00"
            />
          </label>
          <label className="field">
            E-mail du foyer
            <input
              type="email"
              name="email"
              maxLength={254}
              defaultValue={initial?.email}
              placeholder="contact@example.com"
            />
          </label>
          <label className="field full">
            Disponibilité préférée
            <select name="preference" defaultValue={initial?.preference || 'any'}>
              {Object.entries(preferenceLabels).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {initial && (
          <p className="warning-line">
            <ShieldCheck size={18} />
            Enregistrer désactivera les liens créés depuis ce foyer. Les liens créés séparément resteront
            actifs.
          </p>
        )}
        <ErrorBox error={error} />
      </form>
    </Modal>
  )
}

function HomeAccounts({
  home,
  members,
  onClose,
}: Close & { home: Household; members: PatientSummary[] }) {
  const { ledger, isPending, error } = useFinance()
  const [quote, select] = useState('')
  const entries = statements(summarize(ledger).lines, members)
  const line = entries.flatMap((e) => e.lines).find((l) => l.quote.id === quote)
  const person = members.find((p) => p.id === line?.quote.patientId)
  if (line && person)
    return <QuoteDetails line={line} person={person} onClose={() => select('')} onSelect={select} />
  if (!entries.length || error || isPending)
    return (
      <Modal title={home.label} icon={ReceiptText} onClose={onClose}>
        {isPending ? (
          <Working />
        ) : error ? (
          <ErrorBox error={error} />
        ) : (
          <Empty icon={ReceiptText} title="Aucun devis accepté">
            Le relevé réunit les devis acceptés des dossiers actifs du foyer et les règlements
            correspondants.
          </Empty>
        )}
      </Modal>
    )
  return <StatementDialog entries={entries} onClose={onClose} onSelect={select} source={home.label} />
}

function PeopleStack({ members }: { members: PatientSummary[] }) {
  return (
    <div className="household-avatars">
      {members.slice(0, 3).map((p) => (
        <Avatar key={p.id} name={patientName(p)} portrait={p.portrait} color={p.number} size={33} />
      ))}
    </div>
  )
}

type Actions = { onShare: (home: Household) => void; onLinks: () => void }
function HouseholdFile({
  home,
  links,
  onShare,
  onLinks,
}: Actions & { home: Household; links: FamilyLink[] }) {
  const write = useWrite()
  const { people, visits } = useVisits()
  const [editing, edit] = useState<Household>()
  const [removing, remove] = useState<Household>()
  const [report, showReport] = useState<Household>()
  const [visiting, visit] = useState<PatientSummary>()
  const [group, plan] = useState<{ home: Household; members: PatientSummary[] }>()
  const members = home.patientIds.flatMap((id) => people.get(id) ?? [])
  const active = members.filter((p) => !p.archivedAt)
  const n = links.filter((l) => l.householdId === home.id).length
  return (
    <article className="panel household-file">
      <div className="household-photo">
        <div className="household-id">
          <small>
            <House size={14} />
            Foyer · {members.length} dossier{members.length > 1 ? 's' : ''}
          </small>
          <h2>{home.label}</h2>
          <span>
            <Clock3 size={15} />
            {home.preference === 'any' ? 'Tous les horaires' : preferenceLabels[home.preference]}
          </span>
        </div>
      </div>
      <div className="household-contact">
        <div>
          <b>
            <ContactRound size={17} />
            {home.contact || 'Contact à préciser'}
          </b>
          {home.phone && (
            <a href={'tel:' + home.phone.replace(/[^+0-9]/g, '')}>
              <Phone size={15} />
              {home.phone}
            </a>
          )}
          {home.email && (
            <a href={'mailto:' + home.email}>
              <Mail size={15} />
              {home.email}
            </a>
          )}
        </div>
        <button
          className="icon-btn"
          title="Modifier le foyer"
          aria-label="Modifier le foyer"
          onClick={() => edit(home)}
        >
          <PenLine size={17} />
        </button>
        <button
          className="icon-btn"
          title="Supprimer le foyer"
          aria-label="Supprimer le foyer"
          onClick={() => remove(home)}
        >
          <Trash2 size={17} />
        </button>
      </div>
      <div className="household-actions">
        {active.length > 1 && (
          <button className="btn" onClick={() => plan({ home, members: active })}>
            <CalendarDays size={16} />
            Planifier ensemble
          </button>
        )}
        <button
          className={active.length > 1 ? 'btn light' : 'btn'}
          disabled={!active.length}
          onClick={() => onShare(home)}
        >
          <QrCode size={16} />
          Partager l’agenda
        </button>
        <button className="btn light" disabled={!active.length} onClick={() => showReport(home)}>
          <ReceiptText size={16} />
          Relevé du foyer
        </button>
      </div>
      <div className="home-members">
        {members.map((p) => {
          const next = visits.find(
            (v) =>
              v.patientId === p.id && ['confirmed', 'scheduled'].includes(v.status) && stillFuture(v),
          )
          return (
            <div key={p.id}>
              <Link className="person" to={'/app/patients/' + p.id}>
                <Avatar name={patientName(p)} portrait={p.portrait} color={p.number} size={44} />
                <div>
                  <b>
                    {patientName(p)} <ArrowUpRight size={13} />
                  </b>
                  <small>
                    {reference(p.number)}
                    {p.archivedAt ? ' · Archivé' : ''}
                  </small>
                </div>
              </Link>
              {!p.archivedAt && (
                <button
                  className="home-next"
                  onClick={() => visit(p)}
                  aria-label={'Planifier pour ' + patientName(p)}
                >
                  <span>
                    {next ? (
                      <>
                        <small>{next.kind}</small>
                        <b>
                          {formatDay(next.day, 'ccc d LLL')} · {timeText(next.minute)}
                        </b>
                      </>
                    ) : (
                      <>
                        <small>Sans rendez-vous à venir</small>
                        <b>Planifier</b>
                      </>
                    )}
                  </span>
                  <CalendarDays size={18} />
                </button>
              )}
            </div>
          )
        })}
      </div>
      <div className="household-foot">
        <ShieldCheck size={17} />
        <span>Les coordonnées et les comptes restent privés.</span>
        {n > 0 ? (
          <button className="link inline-icon" onClick={onLinks}>
            <Link2 size={15} />
            {n} lien{n > 1 ? 's actifs' : ' actif'} du foyer
          </button>
        ) : (
          <span>Aucun lien du foyer</span>
        )}
      </div>
      {group && (
        <GroupPlanner
          home={group.home}
          members={group.members}
          onClose={() => plan(undefined)}
          onShare={onShare}
        />
      )}
      {editing && <HouseholdForm initial={editing} onClose={() => edit(undefined)} onSaved={() => {}} />}
      {visiting && <VisitForm draft={{ patientId: visiting.id }} onClose={() => visit(undefined)} />}
      {report &&
        (report.version === home.version ? (
          <HomeAccounts home={report} members={active} onClose={() => showReport(undefined)} />
        ) : (
          <Modal title="Foyer modifié" onClose={() => showReport(undefined)}>
            Rouvrez le relevé pour consulter les dossiers actuels.
          </Modal>
        ))}
      {removing && (
        <Confirm
          title="Supprimer ce foyer ?"
          danger
          label="Supprimer le foyer"
          onClose={() => remove(undefined)}
          onConfirm={async () => {
            await write('/households/' + removing.id, 'DELETE', { version: removing.version })
            toast.success('Foyer supprimé')
          }}
        >
          Les liens créés depuis « {removing.label} » seront désactivés. Chaque patient conservera son
          dossier, ses rendez-vous et ses règlements.
        </Confirm>
      )}
    </article>
  )
}

export function HouseholdDesk({
  term,
  search,
  homes,
  links,
  patient,
  onShare,
  onLinks,
  onAdd,
  selected,
  select,
}: Actions & {
  term: string
  search: (term: string) => void
  homes: Household[]
  links: FamilyLink[]
  patient?: PatientSummary
  onAdd: () => void
  selected: string
  select: (id: string) => void
}) {
  const { patients } = useWorkspace()
  const people = new Map(patients.map((p) => [p.id, p]))
  const matches = homes.filter((h) => {
    const digits = term.replace(/\D/g, '')
    return (
      plain([h.label, h.contact, h.phone, h.email].join(' ')).includes(plain(term)) ||
      (digits.length > 2 && h.phone.replace(/\D/g, '').includes(digits)) ||
      h.patientIds.some((id) => {
        const p = people.get(id)
        return p && matchesPatient(p, term)
      })
    )
  })
  const focus = matches.find((h) => h.id === selected) || matches[0]
  if (!homes.length)
    return (
      <section className="panel no-household">
        <img alt="" src="/famille.webp" />
        <div>
          <h2>Un point de contact pour toute la famille.</h2>
          <p>
            Réunissez jusqu’à six dossiers pour organiser les visites et préparer les relevés. Un même
            patient peut être rattaché à plusieurs foyers.
          </p>
          {!patient?.archivedAt && (
            <button className="btn light" onClick={onAdd}>
              <Plus size={16} />
              Ajouter un premier foyer
            </button>
          )}
        </div>
      </section>
    )
  return (
    <div className="household-desk">
      <section className="panel household-index">
        <header>
          <h2>
            <UsersRound size={18} />
            {patient ? 'Foyers associés' : 'Mes foyers'}
          </h2>
          <span>{matches.length}</span>
        </header>
        <label className="search-field">
          <Search size={16} />
          <input
            type="search"
            aria-label="Rechercher un foyer"
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder="Foyer, patient, téléphone…"
          />
        </label>
        <div className="household-list">
          {matches.map((home) => {
            const members = home.patientIds.flatMap((id) => people.get(id) ?? [])
            return (
              <button key={home.id} aria-pressed={home.id === focus?.id} onClick={() => select(home.id)}>
                <PeopleStack members={members} />
                <span>
                  <strong>{home.label}</strong>
                  <small>{members.map((p) => p.firstName).join(', ')}</small>
                </span>
                <ChevronRight size={15} />
              </button>
            )
          })}
        </div>
        {focus && (
          <select
            aria-label="Foyer sélectionné"
            value={focus.id}
            onChange={(e) => select(e.target.value)}
          >
            {matches.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label} · {h.patientIds.flatMap((id) => people.get(id)?.firstName ?? []).join(', ')}
              </option>
            ))}
          </select>
        )}
        <p className="hint">
          Chaque foyer est créé par l’équipe. Vous pouvez associer un dossier à plusieurs foyers.
        </p>
      </section>
      {focus ? (
        <HouseholdFile home={focus} key={focus.id} links={links} onLinks={onLinks} onShare={onShare} />
      ) : (
        <div className="panel">
          <Empty
            title="Aucun foyer trouvé"
            icon={Search}
            action={
              <button className="btn light" onClick={() => search('')}>
                Effacer la recherche
              </button>
            }
          />
        </div>
      )}
    </div>
  )
}
