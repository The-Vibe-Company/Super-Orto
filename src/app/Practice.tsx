import { useAppearance } from './Appearance'
import { Liaison, LiaisonButton } from './Liaison'
import { Sync } from './Sync'
import { Letters } from './Letters'
import { Directory } from './Directory'
import { BookUser } from 'lucide-react'
import { OnlineBookings } from './OnlineBookings'
import { useWalkthrough, EndTrial, TrialBar } from './Discovery'
import { MessagesSquare } from 'lucide-react'
import { Families } from './Families'
import { ChartNoAxesCombined } from 'lucide-react'
import { Insights } from './Insights'
import { Boxes, Truck } from 'lucide-react'
import { Lab } from './Lab'
import { Stock } from './Inventory'
import { CoveragePanel } from './Coverage'
import { Finance } from './Finance'
import { useQuery } from '@tanstack/react-query'
import { Fragment, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  LayoutDashboard,
  CalendarDays,
  Armchair,
  ClipboardCheck,
  FileCheck2,
  Wallet,
  CalendarPlus,
  ListPlus,
  Building2,
  ChevronsUpDown,
  CircleHelp,
  Command,
  FlaskConical,
  LogOut,
  Mail,
  Menu,
  Search,
  Settings,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  matchesPatient,
  patientName,
  reference,
  roles,
  type Clinic,
  type Identity,
  type PatientSummary,
} from '../../shared/models'
import { formatDay } from '../../shared/dates'
import { api, ApiError, queries, signOut, leavingSession } from '../lib/api'
import { Brand } from '../components/Brand'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { WorkspaceContext, useWorkspace, useLiveResource } from './context'
import { PatientForm } from './PatientForm'
import { Patients } from './Patients'
import { PatientPage } from './PatientPage'
import { Preferences } from './Preferences'
import { Agenda } from './Agenda'
import { Home, WaitingRoom } from './Home'
import { TaskForm, Tasks } from './Tasks'
import { VisitForm } from './Visits'
import { useInvitations } from './Team'
import { useTasks, useVisits } from './usePlanning'
import { today } from '../../shared/dates'
import '../styles/practice.css'
import '../styles/planning.css'
import '../styles/studio.css'
import '../styles/dashboard.css'
import '../styles/patient-studio.css'

const navigation = [
  { group: 'Au quotidien', icon: LayoutDashboard, label: 'Aujourd’hui', to: '/app/aujourdhui' },
  { icon: CalendarDays, label: 'Agenda', to: '/app/agenda' },
  { icon: Armchair, label: 'Salle d’attente', to: '/app/accueil' },
  { icon: UsersRound, label: 'Patients', to: '/app/patients' },
  { icon: ClipboardCheck, label: 'Tâches', to: '/app/taches' },
  { group: 'Relations', icon: MessagesSquare, label: 'Familles', to: '/app/familles' },
  { icon: BookUser, label: 'Correspondants', to: '/app/correspondants' },
  { group: 'Gestion', icon: Wallet, label: 'Finances', to: '/app/finances' },
  { icon: FileCheck2, label: 'Prise en charge', to: '/app/accords' },
  { icon: Truck, label: 'Laboratoire', to: '/app/laboratoire' },
  { icon: Boxes, label: 'Stock', to: '/app/stock' },
  { icon: ChartNoAxesCombined, label: 'Activité', to: '/app/activite' },
  { icon: Settings, label: 'Paramètres', to: '/app/parametres' },
]

function QuickFind({ onClose, onAdd }: { onClose: () => void; onAdd: (type: string) => void }) {
  const { patients, newPatient } = useWorkspace()
  const [text, setText] = useState('')
  const [index, setIndex] = useState(0)
  const navigate = useNavigate()
  const found = patients
    .filter((p) => matchesPatient(p, text) && (!p.archivedAt || text.trim()))
    .slice(0, 7)
  const actions = [
    { label: 'Nouveau patient', icon: UserPlus, go: newPatient },
    { label: 'Nouveau rendez-vous', icon: CalendarPlus, go: () => onAdd('visit') },
    { label: 'Cahier de liaison', icon: MessagesSquare, go: () => navigate('/app/liaison') },
    { label: 'Nouvelle tâche', icon: ListPlus, go: () => onAdd('task') },
    {
      label: 'Premières visites en ligne',
      icon: CalendarPlus,
      go: () => navigate('/app/familles/premiere-visite'),
    },
    ...navigation.map((n) => ({ ...n, go: () => navigate(n.to) })),
  ].filter((a) => !text || a.label.toLowerCase().includes(text.toLowerCase()))
  const choices = [
    ...found.map((p) => ({
      label: patientName(p),
      icon: UsersRound,
      go: () => navigate('/app/patients/' + p.id),
    })),
    ...actions,
  ]
  function go(i: number) {
    if (choices[i]) {
      onClose()
      choices[i].go()
    }
  }
  return (
    <Modal title="Recherche rapide" onClose={onClose} icon={Search}>
      <input
        data-focus
        placeholder="Nom, téléphone, dossier ou action…"
        aria-label="Recherche rapide"
        value={text}
        onChange={(e) => {
          setIndex(0)
          setText(e.target.value)
        }}
        onKeyDown={(e) => {
          if (!choices.length) return
          if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault()
            const n = (index + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
            setIndex(n)
            document.getElementById('choice-' + n)?.scrollIntoView({ block: 'nearest' })
          }
          if (e.key === 'Enter') {
            e.preventDefault()
            go(index)
          }
        }}
      />
      <div className="quick-results">
        {!choices.length && <p className="hint">Aucun résultat pour cette recherche.</p>}
        {choices.map(({ label, icon: Icon }, i) => {
          const p = found[i]
          return (
            <button
              id={'choice-' + i}
              key={i}
              className={index === i ? 'on' : ''}
              onClick={() => go(i)}
              onPointerMove={() => setIndex(i)}
            >
              {p ? (
                <Avatar name={label} portrait={p.portrait} color={p.number} size={33} />
              ) : (
                <Icon size={18} />
              )}
              <span>
                {label}
                {p && (
                  <small>
                    {reference(p.number)}
                    {p.birthDate && ' · ' + formatDay(p.birthDate)}
                    {p.archivedAt ? ' · Archivé' : ''}
                  </small>
                )}
              </span>
              {i === index && <ArrowRight size={16} />}
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function Shell() {
  const { identity, clinic, openSearch } = useWorkspace()
  const { user } = identity
  const tour = useWalkthrough()
  const look = useAppearance()
  const invites = useInvitations(user.emailVerified)
  const { visits } = useVisits(),
    { tasks } = useTasks()
  const day = today()
  const count = useLiveResource<{ count: number }>('/families/count')
  const alerts: Record<string, number> = {
    '/app/familles': count.data?.count || 0,
    '/app/accueil': visits.filter((v) => v.day === day && v.status === 'waiting').length,
    '/app/taches': tasks.filter((t) => !t.doneAt && t.dueOn <= day).length,
  }
  const [mobile, setMobile] = useState(false),
    [switcher, setSwitcher] = useState(false),
    [help, setHelp] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    document.title =
      (location.pathname === '/app/liaison'
        ? 'Cahier de liaison'
        : (navigation.find((i) => location.pathname.startsWith(i.to))?.label ?? 'Mon cabinet')) +
      ' · Super Orto'
    window.scrollTo({ top: 0, behavior: 'instant' })
    setMobile(false)
  }, [location.pathname])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobile(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <div
      className={'practice studio' + (mobile ? ' mobile-nav' : '') + (look.narrow ? ' rail-only' : '')}
      data-scene={look.theme}
    >
      {look.picker}
      {mobile && (
        <button
          className="nav-veil"
          aria-label="Masquer la navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <Brand small />
          <button
            aria-label="Fermer le menu"
            className="icon-btn app-mobile"
            onClick={() => setMobile(false)}
          >
            <X size={20} />
          </button>
        </div>
        <button
          className="clinic-switch"
          title={clinic.name + ' · ' + roles[clinic.role]}
          aria-label={clinic.name + ' · ' + roles[clinic.role]}
          onClick={() => setSwitcher(true)}
        >
          <span className="clinic-symbol">
            <Building2 size={18} />
          </span>
          <span>
            {clinic.name}
            <small>{roles[clinic.role]}</small>
          </span>
          <ChevronsUpDown size={16} />
        </button>
        <nav aria-label="Cabinet">
          {navigation.map(({ icon: Icon, label, to, group }) => (
            <Fragment key={to}>
              {group && (
                <span className="nav-group" aria-hidden="true">
                  {group}
                </span>
              )}
              <NavLink
                to={to}
                title={label}
                aria-label={label + (alerts[to] ? ' · ' + alerts[to] : '')}
                onClick={() => setMobile(false)}
              >
                <Icon size={19} />
                <span className="nav-label">{label}</span>
                {!!alerts[to] && <span className="nav-count">{alerts[to]}</span>}
              </NavLink>
            </Fragment>
          ))}
        </nav>
        <div className="sidebar-end">
          <button
            className="sandbox-tag"
            title="Patients fictifs uniquement"
            aria-label="Version d’essai · Patients fictifs uniquement"
            onClick={() => setHelp(true)}
          >
            <FlaskConical size={17} />
            <span>
              Version d’essai<small>Patients fictifs uniquement</small>
            </span>
          </button>
          <div className="account-line">
            <button
              title={user.name}
              aria-label={'Paramètres de ' + user.name}
              onClick={() => navigate('/app/parametres')}
            >
              <Avatar name={user.name} size={35} color={1} />
              <span>
                {user.name}
                <small>{user.demoUntil ? 'Visiteur' : user.email}</small>
              </span>
            </button>
            {user.demoUntil ? (
              <EndTrial compact />
            ) : (
              <button
                className="icon-btn"
                title="Se déconnecter"
                aria-label="Se déconnecter"
                onClick={() => signOut().catch((e) => toast.error(e.message))}
              >
                <LogOut size={18} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <div className="main-area">
        <header className="tool-bar">
          <button
            aria-label="Ouvrir le menu"
            className="icon-btn app-mobile"
            onClick={() => setMobile(true)}
          >
            <Menu size={23} />
          </button>
          {look.toggle}
          <button className="search-trigger" onClick={openSearch}>
            <Search size={18} />
            <span>
              Rechercher un patient<span className="search-extra">, une action</span>…
            </span>
            <kbd>
              <Command size={12} /> K
            </kbd>
          </button>
          <div className="tool-end">
            <Sync />
            <LiaisonButton />
            {!!invites.data?.length && (
              <Link
                className="btn light sm"
                aria-label="Invitations reçues"
                to="/app/parametres?onglet=equipe"
              >
                <Mail size={16} />
                {invites.data.length}
              </Link>
            )}
            <button className="icon-btn help-trigger" aria-label="Aide" onClick={() => setHelp(true)}>
              <CircleHelp size={20} />
            </button>
            <button
              className="account-trigger"
              onClick={() => navigate('/app/parametres')}
              aria-label="Mon compte"
            >
              <Avatar name={user.name} size={34} color={1} />
            </button>
          </div>
        </header>
        {user.demoUntil && (
          <TrialBar
            until={user.demoUntil}
            tour={location.pathname === '/app/aujourdhui' && !tour.active ? tour : undefined}
          />
        )}
        <main className="app-main">
          {tour.bar}
          <Routes>
            <Route index element={<Navigate to="aujourdhui" replace />} />
            <Route
              path="aujourdhui"
              element={<Home theme={look.theme} customize={look.customize} shortcuts={look.shortcuts} />}
            />
            <Route path="agenda" element={<Agenda />} />
            <Route path="accueil" element={<WaitingRoom />} />
            <Route path="liaison" element={<Liaison />} />
            <Route path="taches" element={<Tasks />} />
            <Route path="familles" element={<Families />} />
            <Route path="familles/premiere-visite" element={<OnlineBookings />} />
            <Route path="correspondants/courriers" element={<Letters />} />
            <Route path="correspondants" element={<Directory />} />
            <Route path="finances" element={<Finance />} />
            <Route path="accords" element={<CoveragePanel />} />
            <Route path="laboratoire" element={<Lab />} />
            <Route path="stock" element={<Stock />} />
            <Route path="activite" element={<Insights />} />
            <Route path="patients" element={<Patients />} />
            <Route path="patients/:id" element={<PatientPage />} />
            <Route path="parametres" element={<Preferences />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        </main>
      </div>
      {switcher && (
        <Modal title="Mes cabinets" icon={Building2} onClose={() => setSwitcher(false)}>
          <div className="quick-results">
            {identity.clinics.map((c) => (
              <button
                key={c.id}
                className={c.id === clinic.id ? 'on' : ''}
                onClick={() => {
                  if (c.id !== clinic.id) {
                    sessionStorage.setItem('clinic', c.id)
                    window.location.replace('/app')
                  } else setSwitcher(false)
                }}
              >
                <Building2 size={18} />
                <span>
                  {c.name}
                  <small>{roles[c.role]}</small>
                </span>
              </button>
            ))}
          </div>
          <div className="button-row" style={{ marginTop: 18 }}>
            <Link
              className="btn light"
              to="/app/parametres?onglet=cabinet"
              onClick={() => setSwitcher(false)}
            >
              <Settings size={16} />
              Paramètres du cabinet
            </Link>
            {!user.demoUntil && (
              <Link
                className="btn light"
                to="/app/parametres?onglet=equipe"
                onClick={() => setSwitcher(false)}
              >
                <UsersRound size={16} />
                Équipe
              </Link>
            )}
          </div>
        </Modal>
      )}
      {help && (
        <Modal title="Découvrir Super Orto" onClose={() => setHelp(false)} icon={CircleHelp}>
          <div className="guide">
            <p className="warning-line">
              <FlaskConical size={18} />
              Utilisez exclusivement des dossiers fictifs. L’hébergement de données de santé n’est pas
              validé.
            </p>
            <p>
              Créez un patient, puis ouvrez son dossier pour noter une séance ou mettre à jour le
              traitement.
            </p>
            <p>
              Avec <kbd>Ctrl</kbd> ou <kbd>⌘</kbd> + <kbd>K</kbd>, retrouvez un patient ou une action
              depuis n’importe quel écran.
            </p>
            <p>
              Utilisez <kbd>Échap</kbd> pour fermer une fenêtre.
            </p>
            <button
              className="btn"
              onClick={() => {
                setHelp(false)
                tour.start()
              }}
            >
              Commencer la visite <ArrowRight size={17} />
            </button>
            <Link className="link" to="/">
              Revoir la démo interactive →
            </Link>
          </div>
        </Modal>
      )}
    </div>
  )
}
function Cabinet({ identity, id }: { identity: Identity; id: string }) {
  const url = '/clinics/' + id
  const [add, setAdd] = useState('')
  const [search, setSearch] = useState(false),
    [create, setCreate] = useState(false)
  const navigate = useNavigate()
  const clinic = useQuery({
    queryKey: [url, ''],
    queryFn: () => api<Clinic>(url),
    refetchInterval: 60_000,
  })
  const patients = useQuery({
    queryKey: [url, '/patients'],
    queryFn: () => api<PatientSummary[]>(url + '/patients'),
    refetchInterval: 60_000,
  })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]') || search) setSearch(!search)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [search])
  const role = identity.clinics.find((c) => c.id === id)?.role
  const roleChanged = !!clinic.data && clinic.data.role !== role
  useEffect(() => {
    if (roleChanged) {
      queries.clear()
      window.location.reload()
    }
  }, [roleChanged])
  if (roleChanged) return <Working />
  if (clinic.error || patients.error) return <Failure error={clinic.error || patients.error} />
  if (!clinic.data || !patients.data) return <Working label="Ouverture du cabinet…" />
  return (
    <WorkspaceContext.Provider
      key={clinic.data.role}
      value={{
        identity,
        clinic: clinic.data,
        patients: patients.data,
        url,
        openSearch: () => setSearch(true),
        newPatient: () => setCreate(true),
        refresh: () => queries.invalidateQueries(),
      }}
    >
      <Shell />
      {search && <QuickFind onAdd={setAdd} onClose={() => setSearch(false)} />}
      {add === 'visit' && <VisitForm draft={{}} onClose={() => setAdd('')} />}
      {add === 'task' && <TaskForm draft={{}} onClose={() => setAdd('')} />}
      {create && (
        <PatientForm
          onClose={() => setCreate(false)}
          onSaved={(p) => {
            setCreate(false)
            navigate('/app/patients/' + p.id)
          }}
        />
      )}
    </WorkspaceContext.Provider>
  )
}
function Failure({ error }: { error: Error | null }) {
  return (
    <Empty
      icon={Building2}
      title="Cabinet indisponible"
      action={
        <button
          className="btn"
          onClick={() => {
            sessionStorage.removeItem('clinic')
            window.location.replace('/app')
          }}
        >
          Réessayer
        </button>
      }
    >
      <ErrorBox error={error} />
    </Empty>
  )
}
export default function Practice() {
  const identity = useQuery({
    queryKey: ['me'],
    queryFn: () => api<Identity>('/me'),
    refetchInterval: 60_000,
  })
  useEffect(() => {
    const reset = () => {
      if (leavingSession) return
      queries.clear()
      window.location.replace(identity.data?.user.demoUntil ? '/demo' : '/connexion')
    }
    const channel = new BroadcastChannel('super-orto-session')
    channel.onmessage = (e) => {
      if (e.data === 'signed-in') window.location.replace('/app')
      else reset()
    }
    window.addEventListener('session-ended', reset)
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => {
      channel.close()
      window.removeEventListener('session-ended', reset)
      window.removeEventListener('pageshow', restore)
    }
  }, [identity.data?.user.demoUntil])
  if (identity.error instanceof ApiError && identity.error.status === 401)
    return <Navigate to={identity.data?.user.demoUntil ? '/demo' : '/connexion'} replace />
  if (identity.error) return <Failure error={identity.error} />
  if (!identity.data) return <Working label="Connexion au cabinet…" />
  const clinic =
    identity.data.clinics.find((c) => c.id === sessionStorage.getItem('clinic')) ??
    identity.data.clinics[0]
  return (
    <Cabinet
      key={identity.data.user.id + clinic.id + clinic.role}
      id={clinic.id}
      identity={identity.data}
    />
  )
}
