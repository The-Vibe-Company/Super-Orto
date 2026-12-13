import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Copy, QrCode, ScanLine, Timer, X } from 'lucide-react'

export const inviteUrl = (code: string) => location.origin + '/en-famille#' + code

export function TimeLeft({ until }: { until: number }) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((until - now) / 1000))
  return (
    <span className="duo-timer" role="timer" aria-label="Temps restant">
      <Timer size={15} />
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </span>
  )
}

function useQr(code: string) {
  const [image, show] = useState('')
  useEffect(() => {
    let current = true
    void import('qrcode')
      .then((qr) =>
        qr.toDataURL(inviteUrl(code), {
          errorCorrectionLevel: 'M',
          width: 600,
          margin: 4,
          color: { dark: '#081e43', light: '#ffffff' },
        }),
      )
      .then((src) => {
        if (current) show(src)
      })
      .catch(() => {
        if (current) show('unavailable')
      })
    return () => {
      current = false
    }
  }, [code])
  return image
}

export function QR({ code }: { code: string }) {
  const image = useQr(code)
  if (image === 'unavailable') return <span>Utilisez le lien de la démo.</span>
  return image ? (
    <img src={image} alt="QR code de la démo à deux" width="600" height="600" />
  ) : (
    <QrCode size={48} />
  )
}

export function LargeCode({ code, close }: { code: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="duo-large"
      aria-labelledby="duo-scan"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <button type="button" onClick={close} aria-label="Fermer le QR code">
          <X size={20} />
        </button>
        <h3 id="duo-scan">À vous de jouer</h3>
        <p>Scannez ce code sur un second appareil pour jouer la famille.</p>
        <QR code={code} />
        <small>Un seul invité · Rendez-vous fictifs</small>
      </div>
    </dialog>
  )
}

export function Invitation({ code, until }: { code: string; until: number }) {
  const url = inviteUrl(code)
  const [state, set] = useState<'ready' | 'copied' | 'manual'>('ready')
  const share = async () => {
    try {
      await navigator.clipboard.writeText(url)
      set('copied')
    } catch {
      set('manual')
    }
  }
  useEffect(() => {
    if (state !== 'copied') return
    const handle = setTimeout(() => set('ready'), 3000)
    return () => clearTimeout(handle)
  }, [state])
  return (
    <div className="relay-desk duo-invite" role="group" aria-label="Inviter un second écran">
      <div className="relay-desk-top">
        <span>
          <ScanLine size={17} />
          Rôle famille
        </span>
        <TimeLeft until={until} />
      </div>
      {state === 'manual' ? (
        <input
          readOnly
          aria-label="Lien à usage unique"
          onFocus={(e) => e.currentTarget.select()}
          value={url}
        />
      ) : (
        <p>Un seul invité. Le code se désactive dès que la famille rejoint la démo.</p>
      )}
      <div className="duo-copy">
        <button type="button" onClick={share}>
          {state === 'copied' ? (
            <>
              <Check size={16} /> Lien copié
            </>
          ) : (
            <>
              <Copy size={16} /> Copier le lien
            </>
          )}
        </button>
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir sur un autre onglet">
          Ouvrir <ArrowUpRight size={16} />
        </a>
      </div>
    </div>
  )
}
