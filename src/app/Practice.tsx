import { NetworkNotice } from '../components/NetworkNotice'
import { FailureBoundary } from '../components/FailureBoundary'
import '../styles/clinical.css'
import {
  Briefing,
  Departures,
  PracticeMap,
  Liaison,
  Letters,
  Directory,
  OnlineBookings,
  Families,
  Insights,
  Lab,
  Stock,
  CoveragePanel,
  Finance,
  Patients,
  PatientPage,
  Preferences,
  Agenda,
  Passages,
  Availability,
  WaitingRoom,
  QuickFind,
} from './screens'
import { useInvitations } from './useCabinet'
import { signInFor } from '../lib/returnRoute'
import { stockTarget } from '../lib/stockRoute'
import { useAppearance } from './Appearance'
import { LiaisonButton } from './LiaisonButton'
import { Sync } from './Sync'
import { BookUser } from 'lucide-react'
import { useWalkthrough, EndTrial, TrialBar } from './Discovery'
import { MessagesSquare } from 'lucide-react'
import { ChartNoAxesCombined } from 'lucide-react'
import { Boxes, Truck } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Fragment, useEffect, useRef, useState, lazy, Suspense } from 'react'
import { NavLink, Navigate, Route, Routes, Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarDays,
  Armchair,
  ClipboardCheck,
  NotepadText,
  FileCheck2,
  Wallet,
  Building2,
  ChevronsUpDown,
  CircleHelp,
  Command,
  LogOut,
  Mail,
  Menu,
  Search,
  Settings,
  UsersRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { roles, type Clinic, type Identity, type PatientSummary } from '../../shared/models'
import { api, ApiError, keepLoaded, queries, signOut, leavingSession } from '../lib/api'
import { Brand } from '../components/Brand'
import { Avatar, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { WorkspaceContext, useWorkspace, useLiveResource } from './context'
import { PatientForm } from './PatientForm'
import { Home } from './Home'
import { Tasks } from './Tasks'
import { useTasks, useVisits } from './usePlanning'
import { today } from '../../shared/dates'
import '../styles/practice.css'
import '../styles/planning.css'
import '../styles/studio.css'
import '../styles/dashboard.css'
import '../styles/patient-studio.css'

const OfficeHours = lazy(() => import('./OfficeHours'))
const HelpDesk = lazy(() => import('./HelpDesk'))
const Migration = lazy(() => import('./Migration'))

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

const titles: Record<string, string> = {
  '/app/plan': 'Le cabinet en 3D',
  '/app/disponibilites': 'Disponibilités',
  '/app/passages': 'Passages du praticien',
  '/app/aide': 'Guide du cabinet',
  '/app/horaires': 'Horaires du cabinet',
  '/app/reprise': 'Assistant de reprise',
  '/app/briefing': 'Briefing d’équipe',
  '/app/departs': 'Départs',
  '/app/liaison': 'Cahier de liaison',
  '/app/correspondants/courriers': 'Courriers',
  '/app/familles/premiere-visite': 'Premières visites',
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
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeMenu = useRef<HTMLButtonElement>(null)
  const [mobile, setMobile] = useState(false),
    [switcher, setSwitcher] = useState(false),
    [help, setHelp] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const showGuide = () => {
    setMobile(false)
    setHelp(true)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.repeat ||
        (e.key !== 'F1' && e.key !== '?') ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element &&
          e.target.closest('input, textarea, select, [role=combobox], [contenteditable=true]'))
      )
        return
      e.preventDefault()
      setMobile(false)
      setHelp(true)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    const pageTitle =
      titles[location.pathname] ??
      navigation.find((i) => location.pathname.startsWith(i.to))?.label ??
      'Mon cabinet'
    document.title = pageTitle + ' · Super Orto'
    window.scrollTo({ top: 0, behavior: 'instant' })
    setMobile(false)
  }, [location.pathname])
  useEffect(() => {
    if (!mobile) return
    const origin = menuButton.current
    const media = window.matchMedia('(min-width:851px)')
    const grow = () => {
      if (media.matches) setMobile(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setMobile(false)
    }
    closeMenu.current?.focus()
    media.addEventListener('change', grow)
    window.addEventListener('keydown', key)
    return () => {
      media.removeEventListener('change', grow)
      window.removeEventListener('keydown', key)
      if (!document.querySelector('dialog[open]')) origin?.focus({ preventScroll: true })
    }
  }, [mobile])
  return (
    <div
      className={'practice studio' + (mobile ? ' mobile-nav' : '') + (look.narrow ? ' rail-only' : '')}
      data-scene={look.theme}
    >
      {!mobile && (
        <a className="skip-to-main" href="#espace-cabinet">
          Aller au contenu
        </a>
      )}
      {look.picker}
      {mobile && (
        <button
          className="nav-veil"
          tabIndex={-1}
          aria-label="Masquer la navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className="app-sidebar" id="navigation-cabinet" aria-label="Menu du cabinet">
        <div className="sidebar-brand">
          <Brand small />
          <button
            ref={closeMenu}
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
          aria-haspopup="dialog"
          onClick={() => setSwitcher(true)}
        >
          <span className="clinic-symbol">
            <Building2 size={18} />
          </span>
          <span>
            {clinic.name} <small>{roles[clinic.role]}</small>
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
              <NavLink to={to} title={label} onClick={() => setMobile(false)}>
                <Icon size={19} />
                <span className="nav-label">{label}</span>{' '}
                {!!alerts[to] && <span className="nav-count">{alerts[to]}</span>}
              </NavLink>
            </Fragment>
          ))}
        </nav>
        <div className="sidebar-end">
          <button
            className="sandbox-tag"
            title="Aide du cabinet · Patients fictifs uniquement"
            aria-label="Aide · Version d’essai Patients fictifs uniquement"
            aria-haspopup="dialog"
            onClick={showGuide}
          >
            <CircleHelp size={17} />
            <span>
              Aide · Version d’essai <small>Patients fictifs uniquement</small>
            </span>
          </button>
          <div className="account-line">
            <button title={user.name} onClick={() => navigate('/app/parametres')}>
              <Avatar name={user.name} size={35} color={1} />
              <span>
                <span className="sr-only">Paramètres de </span>
                {user.name} <small>{user.demoUntil ? 'Visiteur' : user.email}</small>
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
      <div className="main-area" inert={mobile}>
        <header className="tool-bar">
          <button
            ref={menuButton}
            aria-controls="navigation-cabinet"
            aria-expanded={mobile}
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
            <NavLink
              to="/app/briefing"
              className="icon-btn briefing-trigger"
              aria-label="Briefing d’équipe"
              title="Préparer la journée"
            >
              <NotepadText size={19} />
            </NavLink>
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
            <button
              className="icon-btn help-trigger"
              aria-label="Aide"
              title="Aide sur cet écran (F1)"
              aria-haspopup="dialog"
              aria-keyshortcuts="F1 ?"
              onClick={showGuide}
            >
              <CircleHelp size={20} />
            </button>
            <button className="account-trigger" onClick={() => navigate('/app/parametres')}>
              <span className="sr-only">Mon compte</span>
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
        <main className="app-main" id="espace-cabinet" tabIndex={-1} onClickCapture={tour.click}>
          <NetworkNotice />
          {tour.bar}
          <FailureBoundary screen={location.pathname + location.search}>
            <Suspense fallback={<Working label="Ouverture de la rubrique…" />}>
              <Routes>
                <Route index element={<Navigate to="aujourdhui" replace />} />
                <Route
                  path="aujourdhui"
                  element={
                    <Home theme={look.theme} customize={look.customize} shortcuts={look.shortcuts} />
                  }
                />
                <Route path="aide" element={<HelpDesk tour={tour.start} />} />
                <Route path="agenda" element={<Agenda />} />
                <Route path="disponibilites" element={<Availability />} />
                <Route path="passages" element={<Passages />} />
                <Route path="horaires" element={<OfficeHours />} />
                <Route path="accueil" element={<WaitingRoom />} />
                <Route path="plan" element={<PracticeMap />} />
                <Route path="briefing" element={<Briefing />} />
                <Route path="departs" element={<Departures />} />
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
                {clinic.role === 'owner' && <Route path="reprise" element={<Migration />} />}
                <Route path="parametres" element={<Preferences />} />
                <Route path="*" element={<Navigate to="/app" replace />} />
              </Routes>
            </Suspense>
          </FailureBoundary>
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
        <FailureBoundary screen="aide">
          <Suspense fallback={<Working label="Ouverture du guide…" />}>
            <HelpDesk onClose={() => setHelp(false)} tour={tour.start} />
          </Suspense>
        </FailureBoundary>
      )}
    </div>
  )
}
function Cabinet({ identity, id }: { identity: Identity; id: string }) {
  const url = '/clinics/' + id
  const [search, setSearch] = useState(false),
    [create, setCreate] = useState(false)
  const navigate = useNavigate()
  const clinic = keepLoaded(
    useQuery({
      queryKey: [url, ''],
      queryFn: () => api<Clinic>(url),
      refetchInterval: 60_000,
    }),
  )
  const patients = keepLoaded(
    useQuery({
      queryKey: [url, '/patients'],
      queryFn: () => api<PatientSummary[]>(url + '/patients'),
      refetchInterval: 60_000,
    }),
  )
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
  if (!clinic.data || !patients.data)
    return (
      <>
        <NetworkNotice />
        <Working label="Ouverture du cabinet…" />
      </>
    )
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
      {search && (
        <Suspense fallback={<Working />}>
          <QuickFind navigation={navigation} onClose={() => setSearch(false)} />
        </Suspense>
      )}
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
  const route = useLocation()
  const login = signInFor(route.pathname, route.search)
  const lot = route.pathname === '/app/stock' ? stockTarget(new URLSearchParams(route.search)) : null
  const identity = keepLoaded(
    useQuery({
      queryKey: ['me'],
      queryFn: () => api<Identity>('/me'),
      refetchInterval: 60_000,
    }),
  )
  useEffect(() => {
    const reset = (event?: Event) => {
      if (leavingSession) return
      queries.clear()
      const recover = event?.type === 'session-ended'
      window.location.replace(
        identity.data?.user.demoUntil
          ? '/demo'
          : recover
            ? signInFor(window.location.pathname, window.location.search)
            : '/connexion',
      )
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
  const scanned = identity.data?.clinics.find((c) => c.id === lot?.clinic)?.id
  useEffect(() => {
    if (scanned) sessionStorage.setItem('clinic', scanned)
  }, [scanned])
  if (identity.error instanceof ApiError && identity.error.status === 401)
    return <Navigate to={identity.data?.user.demoUntil ? '/demo' : login} replace />
  if (identity.error) return <Failure error={identity.error} />
  if (!identity.data)
    return (
      <>
        <NetworkNotice />
        <Working label="Connexion au cabinet…" />
      </>
    )
  const clinic =
    identity.data.clinics.find((c) => c.id === (scanned ?? sessionStorage.getItem('clinic'))) ??
    identity.data.clinics[0]
  return (
    <Cabinet
      key={identity.data.user.id + clinic.id + clinic.role}
      id={clinic.id}
      identity={identity.data}
    />
  )
}
