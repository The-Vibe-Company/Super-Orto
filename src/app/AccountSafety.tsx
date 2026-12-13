import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Laptop,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AccountDevice } from '../../shared/models'
import { formatDay } from '../../shared/dates'
import { api, queries } from '../lib/api'
import { ErrorBox, PasswordInput, Modal, Confirm } from '../components/Controls'
import { useAction, useWorkspace } from './context'
import '../styles/access.css'

type Action = 'enable' | 'disable' | 'generate-backup-codes'
const titles = {
  enable: 'Activer la double authentification',
  disable: 'Désactiver la double authentification',
  'generate-backup-codes': 'Remplacer les codes de secours',
}
const instructions = {
  enable:
    'Prévoyez une application d’authentification sur votre téléphone. Confirmez d’abord votre mot de passe.',
  disable: 'Les prochaines connexions ne demanderont plus de code. Vos codes de secours seront annulés.',
  'generate-backup-codes':
    'Les anciens codes seront invalidés immédiatement. Conservez les nouveaux dès leur affichage.',
}
function FactorSetup({ action, onClose }: { action: Action; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const { run, busy, error } = useAction()
  const [setup, setSetup] = useState<{ manual: string; qr: string }>()
  const [codes, setCodes] = useState<string[]>([])
  const [saved, mark] = useState(false)
  const [step, setStep] = useState<'password' | 'scan' | 'codes'>('password')
  const [confirm, ask] = useState(false)
  const close = () => {
    if (busy) return
    if (step === 'codes' && action === 'generate-backup-codes' && !saved) ask(true)
    else onClose()
  }
  async function complete(message: string) {
    await refresh()
    toast.success(message)
    onClose()
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    void run(async () => {
      if (step === 'codes') {
        if (!saved) return
        if (action === 'generate-backup-codes') {
          toast.success('Les anciens codes ont été remplacés')
          onClose()
          return
        }
        await api('/auth/two-factor/verify-totp', 'POST', {
          code: values.get('code'),
          trustDevice: false,
        })
        await complete('Double authentification activée')
        return
      }
      if (step === 'scan') {
        setStep('codes')
        return
      }
      const path = '/auth/two-factor/' + action
      const body = { password: values.get('password') }
      if (action === 'disable') {
        await api(path, 'POST', body)
        await complete('Double authentification désactivée')
        return
      }
      if (action === 'enable') {
        const { toDataURL } = await import('qrcode')
        const { totpURI, backupCodes } = await api<{ totpURI: string; backupCodes: string[] }>(
          path,
          'POST',
          body,
        )
        const manual = new URL(totpURI).searchParams.get('secret')
        if (!manual) throw new Error('Impossible de préparer la configuration. Réessayez.')
        const qr = await toDataURL(totpURI, { width: 370, margin: 4, errorCorrectionLevel: 'M' })
        setSetup({ manual, qr })
        setCodes(backupCodes)
        setStep('scan')
      } else {
        const { backupCodes } = await api<{ backupCodes: string[] }>(path, 'POST', body)
        setCodes(backupCodes)
        setStep('codes')
      }
    })
  }
  return (
    <Modal
      title={
        step === 'scan'
          ? 'Associer l’application'
          : step === 'codes'
            ? 'Codes de secours'
            : titles[action]
      }
      icon={ShieldCheck}
      onClose={close}
    >
      <form className="stack" onSubmit={submit} key={step}>
        {step === 'password' ? (
          <>
            <p className={action === 'enable' ? 'hint' : 'warning-line'}>{instructions[action]}</p>
            <div className="field">
              <label htmlFor="safety-password">Mot de passe actuel</label>
              <PasswordInput
                id="safety-password"
                required
                data-focus
                name="password"
                autoComplete="current-password"
              />
            </div>
          </>
        ) : step === 'scan' && setup ? (
          <>
            <p className="hint">
              Scannez ce QR code dans votre application d’authentification. Un code à six chiffres
              apparaîtra sous le nom Super Orto.
            </p>
            <img
              className="factor-qr"
              width={202}
              height={202}
              alt="QR code de configuration"
              src={setup.qr}
            />
            <details className="factor-manual">
              <summary>Saisir la clé manuellement</summary>
              <code>{setup.manual}</code>
            </details>
            <p className="hint">Cette clé est personnelle. Ne la communiquez à personne.</p>
          </>
        ) : (
          <>
            <p className="hint">
              En cas de perte du téléphone, chacun de ces codes permet une seule connexion. Conservez-les
              dans un endroit sûr et séparé du téléphone. Ils ne seront plus affichés.
            </p>
            <div className="rescue-codes">
              {codes.map((c) => (
                <code key={c}>{c}</code>
              ))}
            </div>
            <label className="check-line">
              <input checked={saved} onChange={(e) => mark(e.target.checked)} type="checkbox" required />
              J’ai conservé mes codes de secours.
            </label>
            {action === 'enable' && (
              <label className="field">
                Code à 6 chiffres de l’application
                <input
                  name="code"
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                />
              </label>
            )}
          </>
        )}
        <ErrorBox error={error} />
        <div className="button-row">
          {step === 'codes' && action === 'enable' && (
            <button type="button" className="btn light" onClick={() => setStep('scan')} disabled={busy}>
              Revoir le QR code
            </button>
          )}
          <button
            className={'btn' + (action === 'disable' ? ' danger' : '')}
            disabled={busy || (step === 'codes' && !saved)}
          >
            {step === 'scan'
              ? 'Application configurée'
              : step === 'codes'
                ? action === 'enable'
                  ? 'Valider et activer'
                  : 'Terminer'
                : action === 'disable'
                  ? 'Désactiver'
                  : action === 'enable'
                    ? 'Continuer'
                    : 'Remplacer les codes'}
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
      {confirm && (
        <Confirm
          title="Fermer ces codes ?"
          label="Fermer les codes"
          onClose={() => ask(false)}
          onConfirm={async () => onClose()}
        >
          La nouvelle série est déjà active. Pour récupérer des codes ultérieurement, il faudra générer
          une autre série.
        </Confirm>
      )}
    </Modal>
  )
}

export function TwoFactorSettings() {
  const {
    identity: { user },
  } = useWorkspace()
  const [action, edit] = useState<Action>()
  const enabled = user.twoFactorEnabled
  return (
    <section className="settings-extra">
      <h3 className="inline-icon">
        <KeyRound size={17} />
        Double authentification
      </h3>
      {enabled ? (
        <p className="hint">
          <span className="factor-ok">
            <CheckCircle2 size={15} />
            Activée
          </span>{' '}
          Un code est demandé à chaque nouvelle connexion.
        </p>
      ) : (
        <p className="hint">
          En complément du mot de passe, utilisez un code à six chiffres généré par votre application
          d’authentification.
        </p>
      )}
      <div className="button-row">
        {enabled ? (
          <>
            <button className="btn sm light" onClick={() => edit('generate-backup-codes')}>
              Nouveaux codes de secours
            </button>
            <button className="btn sm light danger-link" onClick={() => edit('disable')}>
              Désactiver
            </button>
          </>
        ) : (
          <button className="btn light sm" onClick={() => edit('enable')}>
            <LockKeyhole size={15} />
            Activer la double authentification
          </button>
        )}
      </div>
      {action && <FactorSetup action={action} onClose={() => edit(undefined)} />}
    </section>
  )
}

export const refreshDevices = () => queries.invalidateQueries({ queryKey: ['devices'] })
export function DevicePanel() {
  const { identity } = useWorkspace()
  const [device, select] = useState<AccountDevice>()
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['devices', identity.user.id],
    queryFn: () => api<AccountDevice[]>('/me/devices'),
    staleTime: 0,
  })
  return (
    <>
      <div className="section-title">
        <h3>Appareils connectés</h3>
        <button
          className="icon-btn"
          aria-label="Actualiser les appareils"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          <RefreshCw size={15} />
        </button>
      </div>
      <ErrorBox error={error} />
      <div className="active-devices">
        {data?.map((d) => (
          <div key={d.id} className="device-row">
            <span>{d.mobile ? <Smartphone size={17} /> : <Laptop size={17} />}</span>
            <div>
              <b>{d.label}</b>
              {d.current && <strong>Session actuelle</strong>}
              <small>Connexion le {formatDay(d.createdAt, 'dd/LL à HH:mm')}</small>
            </div>
            {!d.current && (
              <button type="button" className="link" onClick={() => select(d)}>
                Déconnecter
              </button>
            )}
          </div>
        ))}
      </div>
      {device && (
        <Confirm
          title="Fermer cette session ?"
          label="Déconnecter"
          onClose={() => select(undefined)}
          onConfirm={async () => {
            await api('/me/devices/' + encodeURIComponent(device.id), 'DELETE')
            await refreshDevices()
            toast.success('Appareil déconnecté')
          }}
        >
          La session de {device.label} ouverte le {formatDay(device.createdAt, 'dd/LL à HH:mm')} sera
          fermée. Vous resterez connecté ici.
        </Confirm>
      )}
    </>
  )
}
