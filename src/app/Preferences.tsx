import { DataArchive } from './DataArchive'
import { TwoFactorSettings, DevicePanel, refreshDevices } from './AccountSafety'
import { EndTrial } from './Discovery'
import { TemplateLibrary } from './NoteTemplates'
import { Team } from './Team'
import '../styles/team.css'
import { useSearchParams } from 'react-router-dom'
import { ExampleButton } from './examples'
import { useState, type FormEvent } from 'react'
import { Building2, Check, LockKeyhole, LogOut, MailCheck, ShieldCheck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { api, signOut, clearLocalSession } from '../lib/api'
import { Avatar, ErrorBox, PasswordInput, Modal, Confirm } from '../components/Controls'
import { roles, type Activity } from '../../shared/models'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import { Log } from './PatientPage'

function SessionControls() {
  const { identity } = useWorkspace()
  const [dialog, setDialog] = useState('')
  const close = () => setDialog('')
  const { run, busy, error } = useAction()
  const owned = identity.clinics.find((c) => c.role === 'owner')
  return (
    <>
      <div className="settings-extra">
        <DevicePanel />
        <button className="btn light sm" onClick={() => setDialog('sessions')}>
          Déconnecter les autres appareils
        </button>
      </div>
      <div className="settings-extra">
        <h3>Supprimer mon compte</h3>
        <p className="hint">
          Cette opération efface aussi votre propre cabinet et ses dossiers fictifs, pour toute l’équipe.
        </p>
        <button className="btn light sm danger-link" onClick={() => setDialog('delete')}>
          Supprimer mon compte
        </button>
      </div>
      {dialog === 'sessions' && (
        <Confirm
          title="Déconnecter les autres appareils ?"
          label="Déconnecter"
          onClose={close}
          onConfirm={async () => {
            await api('/auth/revoke-other-sessions', 'POST')
            await refreshDevices()
            toast.success('Les autres sessions ont été fermées')
          }}
        >
          Votre compte restera ouvert sur cet appareil.
        </Confirm>
      )}
      {dialog === 'delete' && (
        <Modal title="Supprimer mon compte" onClose={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const password = new FormData(e.currentTarget).get('password')
              void run(async () => {
                await api('/auth/delete-user', 'POST', { password })
                clearLocalSession('/')
              })
            }}
          >
            <p className="warning-line">
              La suppression du compte et de « {owned?.name} » est définitive. Les autres cabinets
              auxquels vous participez seront conservés.
            </p>
            <label className="field">
              Mot de passe actuel
              <PasswordInput required autoComplete="current-password" name="password" />
            </label>
            <label className="check-line">
              <input required type="checkbox" />
              Je confirme l’effacement de mon cabinet et de ses dossiers.
            </label>
            <ErrorBox error={error} />
            <div className="button-row">
              <button type="button" className="btn light" onClick={close}>
                Annuler
              </button>
              <button disabled={busy} className="btn danger">
                Supprimer définitivement
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
function MyAccount() {
  const {
    identity: { user, mailAvailable },
    refresh,
  } = useWorkspace()
  const profile = useAction(),
    password = useAction(),
    mail = useAction()
  function update(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name')).trim()
    void profile.run(async () => {
      await api('/auth/update-user', 'POST', { name })
      await refresh()
      toast.success('Nom mis à jour')
    })
  }
  function change(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const values = Object.fromEntries(new FormData(form))
    void password.run(async () => {
      if (values.newPassword !== values.confirm)
        throw new Error('Les mots de passe ne correspondent pas.')
      await api('/auth/change-password', 'POST', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        revokeOtherSessions: true,
      })
      await refreshDevices()
      form.reset()
      toast.success('Mot de passe modifié')
    })
  }
  return (
    <div className="settings-grid">
      <section className="panel pad">
        <h2>
          <UserRound size={18} />
          Mon profil
        </h2>
        <div className="person profile-ident">
          <Avatar name={user.name} size={49} color={1} />
          <div>
            <b>{user.name}</b>
            <small>{user.email}</small>
          </div>
        </div>
        <form className="stack" onSubmit={update}>
          <label className="field">
            Nom complet
            <input defaultValue={user.name} name="name" required maxLength={90} />
          </label>
          <ErrorBox error={profile.error} />
          <div>
            <button className="btn" disabled={profile.busy}>
              Enregistrer
            </button>
          </div>
        </form>
        <div className="setting-status">
          {user.emailVerified ? (
            <div className="inline-icon">
              <ShieldCheck size={18} />
              Adresse e-mail confirmée
            </div>
          ) : (
            <>
              <p>Confirmez votre adresse e-mail pour collaborer avec votre équipe.</p>
              {mailAvailable && (
                <button
                  className="btn light"
                  disabled={mail.busy}
                  onClick={() =>
                    mail.run(async () => {
                      await api('/auth/send-verification-email', 'POST', {
                        email: user.email,
                        callbackURL: window.location.origin + '/verification',
                      })
                      toast.success('Vérifiez votre boîte de réception.')
                    })
                  }
                >
                  <MailCheck size={17} />
                  Renvoyer le lien
                </button>
              )}
              <ErrorBox error={mail.error} />
            </>
          )}
        </div>
        <TwoFactorSettings />
      </section>
      <section className="panel pad">
        <h2>
          <LockKeyhole size={18} />
          Sécurité
        </h2>
        <form className="stack" onSubmit={change}>
          <div className="field">
            <label htmlFor="currentPassword">Mot de passe actuel</label>
            <PasswordInput
              id="currentPassword"
              name="currentPassword"
              required
              autoComplete="current-password"
            />
          </div>
          <div className="field">
            <label htmlFor="newPassword">Nouveau mot de passe</label>
            <PasswordInput
              id="newPassword"
              name="newPassword"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              required
              placeholder="10 caractères minimum"
            />
          </div>
          <div className="field">
            <label htmlFor="confirm">Confirmer le mot de passe</label>
            <PasswordInput
              id="confirm"
              name="confirm"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              required
            />
          </div>
          <p className="hint">Les autres appareils seront déconnectés.</p>
          <ErrorBox error={password.error} />
          <div>
            <button className="btn light" disabled={password.busy}>
              Modifier le mot de passe
            </button>
          </div>
        </form>
        <SessionControls />
      </section>
    </div>
  )
}

function ClinicSettings() {
  const { clinic, refresh } = useWorkspace()
  const { settings } = clinic
  const { busy, run, error } = useAction()
  const write = useWrite()
  const [days, setDays] = useState(settings.workdays)
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    void run(async () => {
      if (!days.length) throw new Error('Choisissez au moins un jour d’ouverture.')
      if (Number(f.open) >= Number(f.close))
        throw new Error('L’heure de fermeture doit suivre celle d’ouverture.')
      await write('', 'PATCH', {
        name: f.name,
        version: clinic.version,
        settings: {
          address: f.address,
          phone: f.phone,
          chairs: Number(f.chairs),
          workdays: days,
          open: Number(f.open),
          close: Number(f.close),
          lunch: !!f.lunch,
          allowCheckIn: !!f.allowCheckIn,
        },
      })
      await refresh()
      toast.success('Cabinet mis à jour')
    })
  }
  return (
    <div className="settings-grid">
      {clinic.role === 'owner' && (
        <section className="panel pad">
          <h2>
            <Building2 size={18} />
            Mon cabinet
          </h2>
          <form className="form-grid" onSubmit={save}>
            <label className="field full">
              Nom du cabinet
              <input name="name" defaultValue={clinic.name} maxLength={100} required />
            </label>
            <label className="field full">
              Adresse
              <input name="address" defaultValue={settings.address} maxLength={250} />
            </label>
            <label className="field">
              Téléphone
              <input name="phone" type="tel" defaultValue={settings.phone} maxLength={35} />
            </label>
            <label className="field">
              Fauteuils
              <select name="chairs" defaultValue={settings.chairs}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <div className="field full">
              Jours d’ouverture
              <div className="days">
                {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day, i) => (
                  <button
                    type="button"
                    aria-pressed={days.includes(i + 1)}
                    key={day}
                    onClick={() =>
                      setDays(days.includes(i + 1) ? days.filter((n) => n !== i + 1) : [...days, i + 1])
                    }
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              Ouverture
              <select name="open" defaultValue={settings.open}>
                {Array.from({ length: 13 }, (_, i) => (
                  <option value={i + 6} key={i}>
                    {i + 6} h
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Fermeture
              <select name="close" defaultValue={settings.close}>
                {Array.from({ length: 14 }, (_, i) => (
                  <option value={i + 9} key={i}>
                    {i + 9} h
                  </option>
                ))}
              </select>
            </label>
            <label className="full check-line">
              <input type="checkbox" name="lunch" defaultChecked={settings.lunch} />
              Réserver la pause de 12 h à 14 h dans les suggestions
            </label>
            <label className="full check-line">
              <input type="checkbox" name="allowCheckIn" defaultChecked={settings.allowCheckIn} />
              Autoriser les familles à signaler leur arrivée de 30 min avant à 20 min après le
              rendez-vous
            </label>
            <div className="full">
              <ErrorBox error={error} />
            </div>
            <div className="full">
              <button className="btn" disabled={busy}>
                <Check size={16} />
                Enregistrer
              </button>
            </div>
          </form>
        </section>
      )}
      <section className="panel pad">
        {clinic.role === 'owner' && (
          <div className="stack" style={{ marginBottom: 28 }}>
            <h2>Cabinet de démonstration</h2>
            <p className="hint">Les patients fictifs sont identifiés par la mention « Exemple ».</p>
            <div>
              <ExampleButton />
            </div>
          </div>
        )}
        <h2>Équipe</h2>
        {clinic.members.map((m) => (
          <div key={m.id} className="person profile-ident">
            <Avatar name={m.name} />
            <div>
              <b>{m.name}</b>
              <small>
                {roles[m.role]}
                {m.email && ' · ' + m.email}
              </small>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}

export function Preferences() {
  const [params, setParams] = useSearchParams()
  const { clinic, identity } = useWorkspace()
  const demo = identity.user.demoUntil
  const tabs = [
    ...(demo ? [] : [['compte', 'Compte']]),
    ['cabinet', 'Cabinet'],
    ...(demo ? [] : [['equipe', 'Équipe']]),
    ...(clinic.role !== 'assistant' ? [['modeles', 'Modèles']] : []),
    ...(clinic.role === 'owner'
      ? [
          ['donnees', 'Données'],
          ['journal', 'Journal'],
        ]
      : []),
  ]
  const tab = tabs.find(([key]) => key === params.get('onglet'))?.[1] ?? tabs[0][1]
  const items = useResource<Activity[]>('/activity', tab === 'Journal')
  return (
    <>
      <div className="page-title">
        <div>
          <h1>Paramètres</h1>
          <p>Votre profil et les préférences du cabinet.</p>
        </div>
        {demo ? (
          <EndTrial />
        ) : (
          <button className="btn light" onClick={() => signOut().catch((e) => toast.error(e.message))}>
            <LogOut size={16} />
            Se déconnecter
          </button>
        )}
      </div>
      <div className="tab-row detail-tabs">
        {tabs.map(([key, t]) => (
          <button
            key={key}
            aria-pressed={t === tab}
            onClick={() => setParams({ onglet: key }, { replace: true })}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 'Compte' && <MyAccount />}
      {tab === 'Cabinet' && <ClinicSettings />}
      {tab === 'Équipe' && <Team />}
      {tab === 'Modèles' && <TemplateLibrary />}
      {tab === 'Données' && <DataArchive />}
      {tab === 'Journal' && (
        <section className="panel pad">
          <h2>Dernières actions du cabinet</h2>
          <ErrorBox error={items.error} />
          {items.data && <Log items={items.data} links />}
        </section>
      )}
    </>
  )
}
