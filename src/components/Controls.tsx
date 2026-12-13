import { NetworkNotice } from './NetworkNotice'
import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react'
import { AlertCircle, ArrowRight, Eye, EyeOff, LoaderCircle, X, type LucideIcon } from 'lucide-react'
import '../styles/controls.css'

export function Working({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="working" role="status">
      <LoaderCircle className="spin" size={23} />
      {label}
    </div>
  )
}
export function ErrorBox({ error }: { error?: string | Error | null }) {
  if (!error) return null
  return (
    <div role="alert" className="error-box">
      <AlertCircle size={17} />
      <span>{typeof error === 'string' ? error : error.message}</span>
    </div>
  )
}
export function Empty({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={28} />
      </span>
      <h3>{title}</h3>
      {children && (typeof children === 'string' ? <p>{children}</p> : <div>{children}</div>)}
      {action && <div className="button-row">{action}</div>}
    </div>
  )
}
function initials(text: string) {
  const words = text.trim().split(/\s+/)
  return (words[0].slice(0, 1) + (words.length > 1 ? words.at(-1)![0] : '')).toLocaleUpperCase('fr')
}
export function Avatar({
  name,
  size = 40,
  color = 0,
  portrait = 0,
}: {
  name: string
  size?: number
  color?: number
  portrait?: number
}) {
  if (portrait > 0 && portrait <= 16) {
    const x = (portrait - 1) % 4,
      y = Math.floor((portrait - 1) / 4)
    return (
      <span
        aria-hidden="true"
        className="avatar portrait"
        style={{
          width: size,
          height: size,
          backgroundPosition: (x * 100) / 3 + '% ' + (y * 100) / 3 + '%',
        }}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={'avatar ' + ['blue', 'lilac', 'mint', 'apricot', 'rose'][color % 5]}
      style={{ width: size, height: size, fontSize: size * 0.355 }}
    >
      {initials(name)}
    </span>
  )
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false)
  return (
    <span className="input-icon">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        className="icon-btn"
        type="button"
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </span>
  )
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
  footer,
  icon: Icon,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean | 'large'
  footer?: ReactNode
  icon?: LucideIcon
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const cancel = useRef(onClose)
  useEffect(() => {
    cancel.current = onClose
  })
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    const first = node.querySelector<HTMLElement>('[data-focus]')
    first?.focus()
    const handleCancel = (e: Event) => {
      e.preventDefault()
      cancel.current()
    }
    node.addEventListener('cancel', handleCancel)
    return () => {
      node.removeEventListener('cancel', handleCancel)
      node.close()
    }
  }, [])
  return createPortal(
    <dialog
      ref={dialog}
      className={'modal' + (wide === 'large' ? ' extra-wide' : wide ? ' wide' : '')}
      aria-labelledby={id}
      onSubmit={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === dialog.current) onClose()
      }}
    >
      <div className="modal-inside">
        <header>
          <h2 id={id}>
            {Icon && <Icon size={21} />}
            {title}
          </h2>
          <button type="button" aria-label="Fermer" className="icon-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="modal-body">
          {location.pathname.startsWith('/app/') && <NetworkNotice />}
          {children}
        </div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>,
    document.body,
  )
}
export function Confirm({
  title,
  children,
  label,
  onConfirm,
  onClose,
  danger = false,
}: {
  title: string
  children: ReactNode
  label: string
  onConfirm: () => Promise<unknown>
  onClose: () => void
  danger?: boolean
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const close = () => {
    if (!busy) onClose()
  }
  async function submit() {
    setBusy(true)
    setError('')
    try {
      await onConfirm()
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <Modal
      title={title}
      onClose={close}
      footer={
        <>
          <button className="btn light" onClick={close}>
            Annuler
          </button>
          <button className={'btn' + (danger ? ' danger' : '')} onClick={submit} disabled={busy}>
            {label}
            {busy ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}
          </button>
        </>
      }
    >
      <div className="confirm-copy">{children}</div>
      <ErrorBox error={error} />
    </Modal>
  )
}
