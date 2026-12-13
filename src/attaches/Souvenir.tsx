import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Copy, Download, LoaderCircle, X } from 'lucide-react'
import { linkFor, pigments, collectionOf, collections, type Style } from './palette'
import type { Viewer } from './Studio'
import './souvenir.css'

type Props = { style: Style; viewer: Viewer | null; close: () => void }
export default function Souvenir({ style, viewer, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [qr, show] = useState('')
  const [status, inform] = useState('')
  const [busy, work] = useState(false)
  const [failed, warn] = useState(false)
  const address = new URL(linkFor(style), location.origin).href
  const label = collections[collectionOf(style)]?.title ?? 'Création libre'
  useLayoutEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    let active = true
    void import('qrcode')
      .then((module) =>
        module.toDataURL(address, {
          margin: 4,
          width: 555,
          errorCorrectionLevel: 'Q',
          color: { dark: '#081a45', light: '#ffffff' },
        }),
      )
      .then((src) => {
        if (active) show(src)
      })
      .catch(() => {
        if (active) warn(true)
      })
    return () => {
      active = false
    }
  }, [address])
  async function copy() {
    try {
      await navigator.clipboard.writeText(address)
      inform('Lien copié.')
    } catch {
      field.current?.focus()
      field.current?.select()
      inform('Copiez le lien sélectionné.')
    }
  }
  async function save() {
    if (!viewer || !qr || busy) return
    work(true)
    inform('')
    try {
      const { postcard } = await import('./postcard')
      if (!dialog.current?.open) return
      await postcard(viewer, style, label, qr, () => !!dialog.current?.open)
      inform('Carte PNG prête.')
    } catch {
      inform('La carte n’a pas pu être créée. Vous pouvez copier le lien.')
    } finally {
      work(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      className="colour-share"
      aria-labelledby="share-palette"
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (e.target === dialog.current) close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div>
        <button className="colour-tool" type="button" onClick={close} aria-label="Fermer le partage">
          <X />
        </button>
        <h2 id="share-palette">
          Ma <em>palette.</em>
        </h2>
        <p>
          {label} · Attaches en {style.finish === 'metal' ? 'métal' : 'céramique'}
        </p>
        <div className="colour-ribbon" aria-hidden="true">
          {style.bands.map((v, i) => (
            <i key={i} style={{ background: pigments[v][1] }} />
          ))}
        </div>
        {qr ? (
          <img src={qr} width={207} height={207} alt="QR code pour retrouver ces couleurs en 3D" />
        ) : failed ? (
          <p>Le QR code est indisponible. Le lien reste utilisable.</p>
        ) : (
          <div className="colour-spin" role="status">
            <LoaderCircle className="spin" />
            Création du QR code…
          </div>
        )}
        <p>Le lien contient uniquement les couleurs et la matière des attaches.</p>
        <label className="colour-address">
          <input
            ref={field}
            aria-label="Lien de la palette"
            value={address}
            readOnly
            onClick={(e) => e.currentTarget.select()}
          />
          <button type="button" onClick={copy} aria-label="Copier le lien">
            {status === 'Lien copié.' ? <Check size={17} /> : <Copy size={17} />}Copier
          </button>
        </label>
        <button type="button" className="colour-keep" onClick={save} disabled={!qr || busy || !viewer}>
          {busy ? <LoaderCircle className="spin" size={18} /> : <Download size={18} />}Télécharger la
          carte PNG
        </button>
        <p className="colour-feedback" role="status">
          {status}
        </p>
      </div>
    </dialog>
  )
}
