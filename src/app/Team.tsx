import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CalendarRange,
  Check,
  Copy,
  Mail,
  MailCheck,
  ShieldCheck,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { roles, type Member } from '../../shared/models'
import { formatDay } from '../../shared/dates'
import type { IncomingInvitation, Invitation, InviteResponse, Joined } from '../../shared/team'
import { Avatar, Confirm, ErrorBox, Modal } from '../components/Controls'
import { api } from '../lib/api'
import { useAction, useResource, useWorkspace, useWrite } from './context'

const access = {
  owner: 'Tous les droits, y compris les accès de l’équipe, les imports et la gestion du cabinet.',
  practitioner: 'Dossiers, notes cliniques, suivi des traitements et activités du cabinet.',
  assistant:
    'Accueil, planning, tâches, coordonnées, notes administratives et saisie des règlements. Les notes cliniques, objectifs et plans de traitement restent privés.',
}
export const inviteUrl = (id: string) => window.location.origin + '/invitation/' + id
export function useInvitations(verified: boolean) {
  return useQuery({
    queryKey: ['invitations'],
    queryFn: () => api<IncomingInvitation[]>('/invitations'),
    enabled: verified,
    refetchInterval: 60000,
  })
}
export function AcceptInvite({
  invite,
  onDecline,
}: {
  invite: IncomingInvitation
  onDecline?: () => void
}) {
  const { busy, run, error } = useAction()
  const [decline, ask] = useState(false)
  const accept = () =>
    run(async () => {
      const result = await api<Joined>('/invitations/' + invite.id + '/accept', 'POST')
      sessionStorage.setItem('clinic', result.id)
      window.location.replace('/app')
    })
  return (
    <div className="stack">
      <div>
        <h3>{invite.clinicName}</h3>
        <p className="hint">
          {roles[invite.role]} · Invitation valable jusqu’au{' '}
          {formatDay(invite.expiresAt, 'd LLLL yyyy à HH:mm')}
        </p>
      </div>
      <p className="hint">{access[invite.role]}</p>
      <div className="button-row">
        <button className="btn" disabled={busy} onClick={accept}>
          Rejoindre le cabinet
          <ArrowRight size={16} />
        </button>
        {onDecline && (
          <button className="btn plain" onClick={() => ask(true)}>
            Décliner
          </button>
        )}
      </div>
      <ErrorBox error={error} />
      {onDecline && decline && (
        <Confirm
          title="Décliner l’invitation ?"
          label="Décliner"
          onClose={() => ask(false)}
          onConfirm={async () => {
            await api('/invitations/' + invite.id, 'DELETE')
            onDecline()
          }}
        >
          Le responsable devra vous inviter à nouveau si vous changez d’avis.
        </Confirm>
      )}
    </div>
  )
}
function InviteForm({ onClose }: { onClose: () => void }) {
  const {
    identity: { mailAvailable },
  } = useWorkspace()
  const write = useWrite()
  const { run, busy, error } = useAction()
  const [role, setRole] = useState<Invitation['role']>('assistant')
  const [send, setSend] = useState(mailAvailable)
  const [result, setResult] = useState<InviteResponse>()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = new FormData(e.currentTarget).get('email')
    void run(async () => {
      setResult(await write<InviteResponse>('/invitations', 'POST', { role, email, send }))
    })
  }
  async function copy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(inviteUrl(result.invitation.id))
      toast.success('Lien copié')
    } catch {
      document.getElementById('invite-url')?.focus()
      toast.info('Sélectionnez le lien pour le copier.')
    }
  }
  return (
    <Modal title={result ? 'Invitation créée' : 'Inviter un collègue'} icon={UserPlus} onClose={onClose}>
      {result ? (
        <div className="stack">
          <div className="inline-icon">
            <MailCheck size={18} />
            {result.sent
              ? 'Invitation transmise au service d’envoi.'
              : 'Lien disponible pendant sept jours.'}
          </div>
          {send && !result.sent && (
            <ErrorBox error="L’e-mail n’a pas pu être envoyé. Vous pouvez partager le lien directement." />
          )}
          <p className="hint">
            Seul le compte vérifié de {result.invitation.email} peut utiliser ce lien.
          </p>
          <input
            id="invite-url"
            aria-label="Lien d’invitation"
            readOnly
            value={inviteUrl(result.invitation.id)}
            onFocus={(e) => e.target.select()}
          />
          <div className="button-row">
            <button className="btn light" onClick={copy}>
              <Copy size={16} />
              Copier le lien
            </button>
            <button className="btn" onClick={onClose}>
              Fermer
            </button>
          </div>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <label className="field">
            E-mail professionnel
            <input
              data-focus
              required
              name="email"
              type="email"
              maxLength={254}
              autoComplete="off"
              placeholder="collegue@exemple.fr"
            />
          </label>
          <label className="field">
            Rôle
            <select value={role} onChange={(e) => setRole(e.target.value as Invitation['role'])}>
              <option value="assistant">Assistant</option>
              <option value="practitioner">Praticien</option>
            </select>
          </label>
          <p className="hint">{access[role]}</p>
          {mailAvailable && (
            <label className="check-line">
              <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} />
              Envoyer l’invitation par e-mail
            </label>
          )}
          <p className="hint">
            Le lien sera disponible 7 jours. Le destinataire devra confirmer son adresse pour accéder aux
            dossiers fictifs de ce cabinet.
          </p>
          <ErrorBox error={error} />
          <button className="btn" disabled={busy}>
            {send ? <Mail size={17} /> : <Copy size={16} />}
            {send ? 'Envoyer l’invitation' : 'Générer le lien'}
          </button>
        </form>
      )}
    </Modal>
  )
}
function MemberRow({ member: m }: { member: Member }) {
  const { clinic, identity } = useWorkspace()
  const write = useWrite()
  const [dialog, setDialog] = useState<'' | 'change' | 'remove'>('')
  const self = m.id === identity.user.id
  const next = m.role === 'assistant' ? 'practitioner' : 'assistant'
  return (
    <div className="team-row">
      <div className="person">
        <Avatar name={m.name} />
        <div>
          <b>
            {m.name}
            {self ? ' (vous)' : ''}
          </b>
          <small>{m.email}</small>
        </div>
      </div>
      <span className="badge">{roles[m.role]}</span>
      {m.role !== 'owner' && (
        <div className="button-row">
          {clinic.role === 'owner' && (
            <button className="btn light sm" onClick={() => setDialog('change')}>
              Changer le rôle
            </button>
          )}
          {(self || clinic.role === 'owner') && (
            <button className="btn plain sm danger-link" onClick={() => setDialog('remove')}>
              {self ? 'Quitter' : 'Retirer'}
            </button>
          )}
        </div>
      )}
      {dialog && (
        <Confirm
          title={
            dialog === 'change'
              ? 'Modifier le rôle ?'
              : self
                ? 'Quitter ce cabinet ?'
                : 'Retirer cet accès ?'
          }
          label={dialog === 'change' ? 'Changer le rôle' : self ? 'Quitter' : 'Retirer'}
          onClose={() => setDialog('')}
          danger={dialog === 'remove'}
          onConfirm={async () => {
            await write('/members', 'PATCH', {
              userId: m.id,
              previous: m.role,
              role: dialog === 'change' ? next : null,
            })
            if (self) {
              sessionStorage.removeItem('clinic')
              window.location.replace('/app')
              return
            }
            toast.success('Accès mis à jour')
          }}
        >
          {dialog === 'change' ? (
            <p>
              {m.name} aura le rôle « {roles[next]} ». {access[next]}
            </p>
          ) : (
            <p>
              {m.name} n’aura plus accès à {clinic.name}. Les dossiers resteront dans le cabinet et les
              tâches ouvertes seront rendues à l’équipe.
            </p>
          )}
          {m.role === 'practitioner' && (
            <p>Les prochains rendez-vous seront conservés sans attribution de praticien.</p>
          )}
        </Confirm>
      )}
    </div>
  )
}
function InviteRow({ invite }: { invite: Invitation }) {
  const write = useWrite()
  const [remove, setRemove] = useState(false),
    [manual, setManual] = useState(false)
  return (
    <div className="team-row">
      <div className="person">
        <Mail size={19} />
        <div>
          <b>{invite.email}</b>
          <small>
            {roles[invite.role]} · Jusqu’au {formatDay(invite.expiresAt, 'd LLLL à HH:mm')}
          </small>
        </div>
      </div>
      <div className="button-row">
        <button
          className="btn light sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(inviteUrl(invite.id))
              toast.success('Lien copié')
            } catch {
              setManual(true)
            }
          }}
        >
          <Copy size={15} />
          Copier le lien
        </button>
        <button
          className="icon-btn danger-link"
          aria-label="Annuler l’invitation"
          onClick={() => setRemove(true)}
        >
          <X size={17} />
        </button>
      </div>
      {manual && (
        <input
          readOnly
          aria-label="Lien d’invitation"
          value={inviteUrl(invite.id)}
          onFocus={(e) => e.target.select()}
        />
      )}
      {remove && (
        <Confirm
          title="Annuler l’invitation ?"
          label="Invalider le lien"
          danger
          onClose={() => setRemove(false)}
          onConfirm={async () => {
            await write('/invitations/' + invite.id, 'DELETE')
            toast.success('Invitation annulée')
          }}
        >
          L’invitation à {invite.email} cessera immédiatement de fonctionner.
        </Confirm>
      )}
    </div>
  )
}
export function Team() {
  const { clinic, identity } = useWorkspace()
  const admin = clinic.role === 'owner',
    verified = identity.user.emailVerified
  const inbox = useInvitations(verified)
  const invitations = useResource<Invitation[]>('/invitations', admin)
  const [add, setAdd] = useState(false)
  return (
    <div className="stack">
      <Link className="link inline-icon" to="/app/liaison">
        Cahier de liaison <ArrowRight size={15} />
      </Link>
      {inbox.data?.map((i) => (
        <section className="panel pad" key={i.id}>
          <h2>
            <MailCheck size={18} />
            Invitation reçue
          </h2>
          <AcceptInvite invite={i} onDecline={() => void inbox.refetch()} />
        </section>
      ))}
      <section className="panel pad">
        <div className="section-title">
          <h2>
            <UsersRound size={18} />
            Équipe du cabinet
          </h2>
          <div className="button-row">
            <Link to="/app/horaires?vue=equipe" className="btn light">
              <CalendarRange size={16} />
              Présences
            </Link>
            {admin && verified && (
              <button className="btn" onClick={() => setAdd(true)}>
                <UserPlus size={16} />
                Inviter un collègue
              </button>
            )}
          </div>
        </div>
        {!verified && (
          <p className="warning-line">
            <ShieldCheck size={18} />
            <span>
              Confirmez votre adresse depuis{' '}
              <Link to="/app/parametres" className="link">
                votre compte
              </Link>{' '}
              pour accéder aux invitations.
            </span>
          </p>
        )}
        {clinic.members.map((m) => (
          <MemberRow key={m.id} member={m} />
        ))}
      </section>
      {!!invitations.data?.length && (
        <section className="panel pad">
          <h2>Invitations en attente</h2>
          {invitations.data.map((i) => (
            <InviteRow invite={i} key={i.id} />
          ))}
        </section>
      )}
      <ErrorBox error={inbox.error || invitations.error} />
      <section className="panel pad">
        <h2>
          <ShieldCheck size={18} />
          Qui peut faire quoi ?
        </h2>
        <div className="permissions-grid">
          {(['owner', 'practitioner', 'assistant'] as const).map((role) => (
            <div key={role}>
              <b>
                <Check size={15} />
                {roles[role]}
              </b>
              <p className="hint">{access[role]}</p>
            </div>
          ))}
        </div>
      </section>
      {add && <InviteForm onClose={() => setAdd(false)} />}
    </div>
  )
}
