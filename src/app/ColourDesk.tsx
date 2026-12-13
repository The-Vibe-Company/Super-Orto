import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Check,
  ChevronRight,
  Clock3,
  Layers3,
  Palette,
  Plus,
  QrCode,
  Rotate3D,
  Search,
  Send,
  Unlink,
  UsersRound,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  acceptsColour,
  localColour,
  colourEnd,
  colourLabels,
  colourState,
  type ColourWish,
} from '../../shared/colours'
import { formatDay, today } from '../../shared/dates'
import type { FamilyLink } from '../../shared/family'
import { matchesPatient, patientName, reference, type PatientSummary } from '../../shared/models'
import { timeText, type Visit } from '../../shared/planning'
import { Avatar, Confirm, Empty, ErrorBox, Modal, Working } from '../components/Controls'
import { BandStrip, ColourModel, PickColour, paletteName } from '../components/ColourChoice'
import { useAction, useLiveResource, useWorkspace, useWrite } from './context'
import { FamilyShare } from './Families'
import { PatientPicker } from './PatientPicker'
import { useFamilyDesk } from './useCabinet'
import { useNow, useVisits } from './usePlanning'
import '../styles/colour-desk.css'

function when(v: Pick<Visit, 'day' | 'minute'>) {
  return formatDay(v.day, 'd LLLL yyyy') + ' à ' + timeText(v.minute)
}
function who(p: PatientSummary) {
  return patientName(p) + ' · ' + reference(p.number)
}
type DeskItem = { patient: PatientSummary; onClose: () => void }
type Setup = DeskItem & { visit: Visit }
function ChooseVisit({
  patient,
  onClose,
  choose,
}: {
  patient?: PatientSummary
  onClose: () => void
  choose: (v: Visit) => void
}) {
  const [id, select] = useState<string | null>(patient?.id ?? null)
  const { visits } = useVisits()
  const choices = visits.filter((v) => v.patientId && v.patientId === id && localColour(v))
  return (
    <Modal title="Préparer les couleurs" icon={Palette} onClose={onClose}>
      <div className="stack">
        <PatientPicker value={id} choose={select} disabled={!!patient} />
        {id &&
          (choices.length ? (
            <div className="wish-seats">
              <strong>Choisir la séance</strong>
              {choices.map((v) => (
                <button type="button" key={v.id} onClick={() => choose(v)}>
                  <span>
                    <b>{when(v)}</b>
                    <small>
                      {v.kind} · Fauteuil {v.chair}
                    </small>
                  </span>
                  <ChevronRight size={17} />
                </button>
              ))}
            </div>
          ) : (
            <Empty icon={Clock3} title="Aucune séance à venir">
              <Link to={'/app/patients/' + id + '?onglet=rdv'} className="link" onClick={onClose}>
                Ouvrir les rendez-vous
              </Link>
            </Empty>
          ))}
      </div>
    </Modal>
  )
}

function Prepare({ patient, visit, onClose }: Setup) {
  const { links, error: linkError, isPending } = useFamilyDesk()
  const available = links.filter((link) => link.patients.some((p) => p.id === patient.id))
  const [mode, set] = useState<'family' | 'chair' | null>(null)
  const [forLink, select] = useState('')
  const [confirm, approve] = useState(false)
  const [add, show] = useState(false)
  const { run, error, busy } = useAction()
  const write = useWrite()
  useNow()
  const target = available.find((l) => l.id === forLink)
  const alias = (link: FamilyLink) => link.patients.find((p) => p.id === patient.id)?.alias
  const online = acceptsColour(visit)
  async function save(payload: { action: 'ask'; linkId: string } | { action: 'keep'; style: string }) {
    await write('/visits/' + visit.id + '/colours', 'POST', {
      ...payload,
      patientId: patient.id,
      visitVersion: visit.version,
    })
    toast.success(
      payload.action === 'ask'
        ? 'Atelier proposé dans l’espace famille.'
        : 'Palette conservée pour cette séance.',
    )
    onClose()
  }
  if (mode === 'chair')
    return (
      <PickColour
        who={who(patient)}
        when={when(visit)}
        onClose={() => set(null)}
        onSave={(style) => save({ action: 'keep', style })}
      />
    )
  if (add)
    return (
      <FamilyShare
        patient={patient}
        onClose={() => show(false)}
        onCreated={(value) => {
          select(value.id)
          approve(false)
        }}
      />
    )
  return (
    <Modal
      title="Couleurs de la séance"
      icon={Palette}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        mode === 'family' ? (
          <div className="wish-buttons">
            <button type="button" className="btn light" disabled={busy} onClick={() => set(null)}>
              Retour
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy || !target || !confirm || !online || !!linkError}
              onClick={() => run(() => save({ action: 'ask', linkId: forLink }))}
            >
              <Send size={16} />
              Proposer l’atelier
            </button>
          </div>
        ) : null
      }
    >
      <div className="wish-label">
        <strong>{who(patient)}</strong>
        <span>{when(visit)}</span>
      </div>
      {mode === null ? (
        <div className="wish-start">
          <div className="wish-hero">
            <span>
              <Rotate3D size={15} /> Atelier 3D
            </span>
            <strong>
              Un peu de <em>couleur.</em>
            </strong>
          </div>
          <p>Enregistrez une préférence pour ce rendez-vous sur une arcade fictive.</p>
          <button type="button" className="wish-entry" onClick={() => set('chair')}>
            <i>
              <Palette size={20} />
            </i>
            <span>
              <b>Choisir au cabinet</b>
              <small>Composer une palette sur cet écran.</small>
            </span>
            <ChevronRight size={18} />
          </button>
          {online ? (
            <button type="button" className="wish-entry" onClick={() => set('family')}>
              <i>
                <UsersRound size={20} />
              </i>
              <span>
                <b>Proposer à la famille</b>
                <small>Afficher l’atelier sur un lien actif.</small>
              </span>
              <ChevronRight size={18} />
            </button>
          ) : (
            <p className="wish-note">
              La sélection en famille est ouverte avant le rendez-vous et en salle d’attente.
            </p>
          )}
        </div>
      ) : (
        <div className="wish-share">
          <h3>Choisir un lien famille</h3>
          <p>
            L’invitation apparaît sur ce lien uniquement. Les personnes qui le partagent pourront voir et
            modifier la palette jusqu’à sa lecture ou au passage au fauteuil.
          </p>
          {isPending ? (
            <Working />
          ) : linkError ? (
            <ErrorBox error={linkError} />
          ) : !available.length ? (
            <p className="wish-warning">
              Aucun lien actif pour ce dossier. Créez un lien à remettre à la famille, puis revenez
              confirmer l’invitation.
            </p>
          ) : (
            <div className="wish-links">
              {available.map((link, index) => (
                <label key={link.id}>
                  <input
                    type="radio"
                    name="palette-link"
                    value={link.id}
                    checked={forLink === link.id}
                    onChange={() => {
                      select(link.id)
                      approve(false)
                    }}
                  />
                  <span>
                    <strong>
                      {alias(link)} · Lien {index + 1}
                    </strong>
                    <small>{link.patients.map((p) => p.alias).join(' · ')}</small>
                    <small>
                      Créé le {formatDay(link.createdAt, 'dd/LL à HH:mm')} · Jusqu’au{' '}
                      {formatDay(link.expiresAt, 'dd/LL à HH:mm')}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          )}
          <button type="button" className="btn light sm" disabled={busy} onClick={() => show(true)}>
            <QrCode size={16} />
            Créer un lien famille
          </button>
          {target && (
            <label className="wish-accept">
              <input
                type="checkbox"
                checked={confirm}
                onChange={(e) => approve(e.currentTarget.checked)}
              />
              <span>J’ai vérifié le lien et le participant « {alias(target)} » pour cette séance.</span>
            </label>
          )}
          {!online && <p role="status">La séance ne permet plus ce partage.</p>}
          <p className="wish-note">
            Aucun e-mail ou SMS envoyé. Les palettes précédentes restent au cabinet.
          </p>
          <ErrorBox error={error} />
        </div>
      )}
    </Modal>
  )
}

function Status({ item }: { item: ColourWish }) {
  const state = colourState(item)
  return (
    <span className={'wish-state ' + state}>
      {item.reason ? colourEnd[item.reason] : colourLabels[state]}
    </span>
  )
}
function Review({ item, patient, onClose }: DeskItem & { item: ColourWish }) {
  const [closing, close] = useState(false)
  const write = useWrite()
  const { run, busy, error } = useAction()
  const held = colourState(item)
  const live = held !== 'history' && !patient.archivedAt
  async function change(action: 'review' | 'close') {
    await write('/colours/' + item.id, 'PATCH', { action, version: item.version })
    toast.success(
      action === 'review'
        ? 'La préférence est marquée comme lue.'
        : item.style
          ? 'Palette classée.'
          : 'Invitation retirée.',
    )
    onClose()
  }
  if (closing)
    return (
      <Confirm
        title={item.style ? 'Classer la palette ?' : 'Retirer l’invitation ?'}
        label={item.style ? 'Classer la palette' : 'Retirer l’invitation'}
        onClose={() => close(false)}
        onConfirm={() => change('close')}
      >
        {who(patient)} · {when(item)}. {item.linkId && 'L’atelier disparaîtra du lien famille. '}
        {item.style
          ? 'La palette restera visible dans l’historique du cabinet.'
          : 'La famille ne pourra plus répondre.'}
      </Confirm>
    )
  return (
    <Modal
      title={item.style ? 'Palette de la séance' : 'Invitation à l’atelier'}
      icon={Palette}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        live ? (
          <div className="wish-buttons">
            <button type="button" className="btn light" disabled={busy} onClick={() => close(true)}>
              {item.style ? <Layers3 size={15} /> : <Unlink size={15} />}
              {item.style ? 'Classer' : 'Retirer l’invitation'}
            </button>
            {held === 'answer' && (
              <button
                type="button"
                disabled={busy}
                className="btn"
                onClick={() => run(() => change('review'))}
              >
                <Check size={17} />
                Marquer comme lue
              </button>
            )}
          </div>
        ) : null
      }
    >
      <div className="wish-label">
        <strong>{who(patient)}</strong>
        <span>{when(item)}</span>
      </div>
      {item.style ? (
        <ColourModel code={item.style} />
      ) : (
        <div className="wish-hero">
          <span>
            <Rotate3D size={15} /> Atelier 3D
          </span>
          <strong>
            {live ? 'Palette' : 'Invitation'} <em>{live ? 'à venir.' : 'classée.'}</em>
          </strong>
        </div>
      )}
      <div className="wish-footnote">
        <Status item={item} />
        <span>
          {item.linkId ? 'Espace famille' : 'Au cabinet'} ·{' '}
          {formatDay(item.chosenAt ?? item.createdAt, 'dd/LL/yy à HH:mm')}
        </span>
      </div>
      <p className="wish-note">
        {held === 'answer'
          ? 'Marquer cette palette comme lue fige la réponse. Les couleurs et le matériel restent à confirmer en séance.'
          : live && !item.style && item.expiresAt
            ? 'Lien valide jusqu’au ' +
              formatDay(item.expiresAt, 'd LLLL yyyy à HH:mm') +
              ', au plus tard jusqu’au passage au fauteuil.'
            : 'Illustration fictive. Cette préférence ne décrit pas le matériel posé.'}
      </p>
      <ErrorBox error={error} />
    </Modal>
  )
}
// Keep the version that the practitioner opened. An incoming SSE update must
// never change which set of colours their pending acknowledgement will lock.
type Selection = { patient: PatientSummary; visit?: Visit; item?: ColourWish }
function Session({
  chosen,
  all,
  onClose,
}: {
  chosen: Selection
  all: ColourWish[]
  onClose: () => void
}) {
  const { visits, people } = useVisits()
  const patient = people.get(chosen.patient.id)
  const { item, visit } = chosen
  const outdated =
    !patient ||
    patient.version !== chosen.patient.version ||
    (item
      ? !all.some((w) => w.id === item.id && w.version === item.version && w.reason === item.reason)
      : !visit ||
        !visits.some(
          (v) => v.id === visit.id && v.version === visit.version && v.patientId === patient.id,
        ) ||
        all.some((w) => w.visitId === visit.id && !w.reason))
  if (outdated)
    return (
      <Modal title="Séance mise à jour" icon={Palette} onClose={onClose}>
        <p className="hint" role="status">
          Le dossier, le rendez-vous ou la palette a changé. Rouvrez la séance pour vérifier la dernière
          version.
        </p>
      </Modal>
    )
  return item ? (
    <Review item={item} patient={patient} onClose={onClose} />
  ) : (
    <Prepare patient={patient} visit={visit!} onClose={onClose} />
  )
}

function selectSession(visit: Visit, patient: PatientSummary, all: ColourWish[]): Selection {
  const item = all.find((w) => w.visitId === visit.id && w.patientId === patient.id && !w.reason)
  return { visit, patient, item }
}

export function VisitPalette({ patient, visit }: Omit<Setup, 'onClose'>) {
  const {
    data = [],
    isPending,
    error,
  } = useLiveResource<ColourWish[]>('/colours?patient=' + patient.id, 20_000)
  const [chosen, select] = useState<Selection>()
  const current = selectSession(visit, patient, data)
  const label = current.item
    ? colourState(current.item) === 'invited'
      ? 'Couleurs proposées'
      : colourState(current.item) === 'answer'
        ? 'Palette reçue'
        : 'Voir la palette'
    : 'Couleurs'
  if (!chosen && !current.item && !localColour(visit)) return null
  return (
    <>
      <button
        type="button"
        className={
          'btn sm ' + (current.item && colourState(current.item) === 'answer' ? 'light' : 'plain')
        }
        disabled={isPending || !!error}
        onClick={() => select(current)}
      >
        <Palette size={15} />
        {label}
      </button>
      {chosen && <Session chosen={chosen} all={data} onClose={() => select(undefined)} />}
    </>
  )
}

type StatusFilter = 'active' | ReturnType<typeof colourState>
const tabs: Record<StatusFilter, string> = {
  active: 'En cours',
  answer: 'À découvrir',
  invited: 'En attente',
  seen: 'Consultées',
  history: 'Historique',
}
export default function ColourDesk({ patient }: { patient?: PatientSummary }) {
  useNow()
  const { identity } = useWorkspace()
  const { people } = useVisits()
  const [params, setParams] = useSearchParams()
  const sample = !patient && !!identity.user.demoUntil && params.get('exemple') === '1'
  const {
    isPending,
    isFetching,
    error,
    data = [],
  } = useLiveResource<ColourWish[]>('/colours' + (patient ? '?patient=' + patient.id : ''), 20_000)
  const [term, search] = useState('')
  const [filter, set] = useState<StatusFilter>('active')
  const [adding, add] = useState(false)
  const [chosen, select] = useState<Selection>()
  const day = today()
  useEffect(() => {
    const id = params.get('palette')
    if (!patient || !id || isPending || isFetching || error) return
    const next = new URLSearchParams(params)
    next.delete('palette')
    setParams(next, { replace: true })
    const item = data.find((w) => w.id === id && w.patientId === patient.id && w.style)
    if (!item) {
      toast.error('Cette palette n’est plus disponible.')
      return
    }
    set(colourState(item) === 'history' ? 'history' : 'active')
    select({ item, patient })
  }, [params, setParams, patient, isPending, isFetching, error, data])
  function matches(w: ColourWish, tab: StatusFilter) {
    const state = colourState(w, day)
    return tab === 'active' ? state !== 'history' : state === tab
  }
  const list = data.filter(
    (w) =>
      matches(w, filter) && people.has(w.patientId) && matchesPatient(people.get(w.patientId)!, term),
  )
  const priority = { answer: 0, invited: 1, seen: 2, history: 3 }
  if (filter !== 'history')
    list.sort(
      (a, b) =>
        priority[colourState(a, day)] - priority[colourState(b, day)] ||
        a.day.localeCompare(b.day) ||
        a.minute - b.minute,
    )
  const illustration =
    sample && list.find((w) => w.style && !w.linkId && !w.reason && people.get(w.patientId)?.isExample)
  // Closing a native dialog can render before the router has removed the query.
  const openedSample = useRef(false)
  useEffect(() => {
    if (!sample) openedSample.current = false
    if (!illustration || openedSample.current || chosen || adding || isFetching) return
    const example = people.get(illustration.patientId)
    if (!example) return
    openedSample.current = true
    select({ patient: example, item: illustration })
  }, [sample, illustration, people, chosen, adding, isFetching])
  function dismiss() {
    select(undefined)
    if (sample) {
      const next = new URLSearchParams(params)
      next.delete('exemple')
      setParams(next, { replace: true })
    }
  }
  function choose(visit: Visit) {
    const who = people.get(visit.patientId ?? '')
    if (!who) return
    add(false)
    select(selectSession(visit, who, data))
  }
  return (
    <div className="wish-desk">
      <div className="wish-banner">
        <div>
          <small>
            <Rotate3D size={17} /> Atelier 3D
          </small>
          <h2>
            Les palettes <em>du cabinet.</em>
          </h2>
          <p>Essayez les couleurs des élastiques au fauteuil ou invitez la famille à les choisir.</p>
          {!patient?.archivedAt && (
            <button
              type="button"
              className="btn sm light"
              disabled={isPending || !!error}
              onClick={() => add(true)}
            >
              <Plus size={16} />
              Préparer les couleurs
            </button>
          )}
        </div>
        <div className="wish-globe" aria-hidden="true">
          <img src="/galerie/couleurs-bis.webp" alt="" width="896" height="896" />
        </div>
      </div>
      <div className="wish-filters">
        <div role="group" aria-label="Filtrer les palettes">
          {(Object.keys(tabs) as StatusFilter[]).map((k) => (
            <button type="button" key={k} aria-pressed={filter === k} onClick={() => set(k)}>
              {tabs[k]} <b>{data.filter((w) => matches(w, k)).length}</b>
            </button>
          ))}
        </div>
        {!patient && (
          <label className="wish-filter">
            <Search size={16} />
            <input
              type="search"
              aria-label="Rechercher un patient dans les palettes"
              value={term}
              onChange={(e) => search(e.target.value)}
              placeholder="Rechercher un patient…"
            />
          </label>
        )}
      </div>
      {isPending ? (
        <Working />
      ) : error ? (
        <ErrorBox error={error} />
      ) : !list.length ? (
        <div className="panel">
          <Empty
            icon={Palette}
            title={data.length ? 'Aucune palette dans cette sélection' : 'Première palette'}
          >
            {data.length
              ? 'Essayez une autre vue ou une autre recherche.'
              : 'Choisissez une séance à venir pour ouvrir l’atelier ou inviter une famille.'}
          </Empty>
        </div>
      ) : (
        <div className="wish-items">
          {list.map((w) => {
            const p = people.get(w.patientId)!
            const label = patientName(p)
            return (
              <button
                type="button"
                key={w.id}
                className="wish-item"
                onClick={() => select({ item: w, patient: p })}
              >
                <span className="wish-name">
                  <Avatar name={label} color={p.number} portrait={p.portrait} size={39} />
                  <span>
                    <strong>{label}</strong>
                    <small>
                      {reference(p.number)} · {w.linkId ? 'Famille' : 'Cabinet'}
                    </small>
                  </span>
                </span>
                <span className="wish-when">
                  <b>{formatDay(w.day, 'd LLL yyyy')}</b>
                  <small>{timeText(w.minute)}</small>
                </span>
                <span className="wish-set">
                  {w.style ? (
                    <>
                      <b>{paletteName(w.style)}</b>
                      <BandStrip code={w.style} />
                    </>
                  ) : (
                    <small>{w.reason ? 'Sans réponse' : 'Invitation déposée'}</small>
                  )}
                </span>
                <Status item={w} />
                <ChevronRight size={17} />
              </button>
            )
          })}
        </div>
      )}
      {adding && <ChooseVisit patient={patient} onClose={() => add(false)} choose={choose} />}
      {chosen && <Session chosen={chosen} all={data} onClose={dismiss} />}
    </div>
  )
}
