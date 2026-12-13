import { useRef, useState, useLayoutEffect } from 'react'
import {
  ArrowDownToLine,
  FileImage,
  Link2,
  Check,
  X,
  QrCode,
  ArrowUpRight,
  Columns2,
  Printer,
  LoaderCircle,
  Download,
} from 'lucide-react'
import type { Layout } from './export'
import { codeFrame, type Printed } from './press'

const formats = [
  {
    id: 'image',
    title: 'Image à partager',
    label: 'PNG · Les deux faces sur une seule image',
    icon: FileImage,
  },
  {
    id: 'fold',
    title: '5 cartes à plier',
    label: 'PDF · Une feuille A4, à plier au trait bleu',
    icon: Columns2,
  },
  {
    id: 'duplex',
    title: '10 cartes recto verso',
    label: 'PDF · Une feuille A4, retour sur le bord long',
    icon: Printer,
  },
] as const

export function Export({ print }: { print?: Printed }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const [working, setWorking] = useState<Layout>()
  const [error, setError] = useState(false)
  async function save(type: Layout) {
    if (!print || working) return
    setWorking(type)
    setError(false)
    try {
      await (await import('./export')).save(print, type)
    } catch {
      setError(true)
    } finally {
      setWorking(undefined)
    }
  }
  return (
    <>
      <button className="oc-export" disabled={!print} onClick={() => sheet.current?.showModal()}>
        <Download size={18} />
        <span>Télécharger</span>
      </button>
      <dialog ref={sheet} className="oc-dialog" aria-label="Télécharger la carte">
        <header>
          <h2>Emporter la carte</h2>
          <button aria-label="Fermer les formats" onClick={() => sheet.current?.close()}>
            <X size={20} />
          </button>
        </header>
        {print?.info.practice && (
          <p>
            Le QR code ouvre la page de première visite. Si vous changez son adresse, remplacez les
            cartes. {print.info.expiry}
          </p>
        )}
        <div className="oc-formats">
          {formats.map(({ id, title, label, icon: Icon }) => (
            <button key={id} onClick={() => void save(id)} disabled={!!working}>
              <Icon size={23} />
              <span>
                <b>{title}</b>
                <small>{label}</small>
              </span>
              {working === id ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <ArrowDownToLine size={18} />
              )}
            </button>
          ))}
        </div>
        {error && <p role="alert">Téléchargement impossible. Vérifiez la connexion puis réessayez.</p>}
        <p>
          Pour obtenir des cartes de 85 × 55 mm, imprimez à 100 % sans ajustement, puis découpez aux
          repères gris.
        </p>
      </dialog>
    </>
  )
}
export function FocusCode({ print }: { print?: Printed }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (!print) return
    const c = canvas.current?.getContext('2d')
    const { x, y, edge } = codeFrame
    c?.drawImage(print.back, x, y, edge, edge, 0, 0, edge, edge)
  }, [print])
  const practice = !!print?.info.practice
  return (
    <>
      <button
        type="button"
        className="oc-zoom"
        title="Agrandir le QR code"
        onClick={() => dialog.current?.showModal()}
        disabled={!print}
      >
        <QrCode size={18} />
        Agrandir le QR code
      </button>
      <dialog ref={dialog} className="oc-dialog oc-code" aria-label="QR code de la carte">
        <header>
          <h2>{practice ? 'Première visite' : 'Essayer Super Orto'}</h2>
          <button aria-label="Fermer le QR code" onClick={() => dialog.current?.close()}>
            <X size={20} />
          </button>
        </header>
        <canvas
          ref={canvas}
          width={codeFrame.edge}
          height={codeFrame.edge}
          aria-label={practice ? 'QR code vers la page des premières visites' : 'QR code vers la démo'}
          role="img"
        />
        <p>
          {practice
            ? 'Démonstration · Données fictives uniquement. ' + (print?.info.expiry ?? '')
            : 'Deux heures pour explorer un cabinet fictif, sans inscription.'}
        </p>
        <a href={print?.info.link} target="_blank" rel="noreferrer">
          {practice ? 'Ouvrir la page' : 'Ouvrir la démo'}
          <ArrowUpRight size={17} />
        </a>
      </dialog>
    </>
  )
}

export function Copy({ link, practice }: { link: string; practice: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [done, setDone] = useState(false)
  const version = useRef(0)
  useLayoutEffect(() => {
    setDone(false)
    return () => {
      version.current++
    }
  }, [link])
  async function copy() {
    const request = ++version.current
    try {
      await navigator.clipboard.writeText(link)
      if (request !== version.current) return
      setDone(true)
      window.setTimeout(() => {
        if (request === version.current) setDone(false)
      }, 2200)
    } catch {
      if (request === version.current) dialog.current?.showModal()
    }
  }
  const label = practice ? 'Copier le lien de première visite' : 'Copier le lien de la carte'
  return (
    <>
      <button className="oc-copy" onClick={() => void copy()} aria-label={label} title={label}>
        {done ? <Check size={19} /> : <Link2 size={19} />}
        <span>{practice ? 'Lien du cabinet' : 'Copier le lien'}</span>
        {done && <b role="status">Lien copié</b>}
      </button>
      <dialog ref={dialog} className="oc-dialog" aria-label={label}>
        <header>
          <h2>{practice ? 'Lien du cabinet' : 'Lien de la carte'}</h2>
          <button aria-label="Fermer le lien" onClick={() => dialog.current?.close()}>
            <X size={20} />
          </button>
        </header>
        <input aria-label="Lien à copier" readOnly value={link} onFocus={(e) => e.target.select()} />
      </dialog>
    </>
  )
}
