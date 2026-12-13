import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { formatDay } from '../../shared/dates'
import type { BookingPage } from '../../shared/booking'
import type { Edition } from '../../shared/invitation'

const Studio = lazy(() => import('../cartes/Studio').then((m) => ({ default: m.Studio })))

export function BookingInvitation({ page }: { page: BookingPage }) {
  const [active, show] = useState<number>()
  const initial = page.settings.cover
  const edition = initial && initial !== 'accueil' ? initial : 'cristal'
  const visible = page.published && active === page.version
  const close = () => show(undefined)
  return (
    <>
      <button
        className="book-invite"
        aria-label="Créer une carte 3D"
        aria-haspopup="dialog"
        type="button"
        onClick={() => show(page.version)}
      >
        <i aria-hidden="true">
          <img src={'/cartes/' + edition + '.jpg'} alt="" loading="lazy" />
        </i>
        <span>
          <b>Créer une carte 3D</b>
          <small>Image et PDF avec QR code</small>
        </span>
      </button>
      {visible && <PrintDialog page={page} edition={edition} close={close} />}
    </>
  )
}

function PrintDialog({
  page,
  edition,
  close,
}: {
  page: BookingPage
  edition: Edition
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [view, setView] = useState({ edition, back: false })
  // Never pass internal scheduling settings, visitors or pending requests to the artwork.
  const {
    slug,
    settings: { label },
    expiresAt,
  } = page
  const purpose = useMemo(
    () => ({
      kind: 'practice' as const,
      label,
      slug,
      expiry: expiresAt
        ? 'Valable jusqu’au ' + formatDay(expiresAt, "d LLL yyyy 'à' HH'h'mm") + ' (Paris)'
        : null,
    }),
    [label, slug, expiresAt],
  )
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(
    <dialog
      className="book-full"
      aria-label="Carte pour une première visite"
      ref={ref}
      onCancel={(event) => {
        // React also dispatches cancellation from the nested QR and print dialogs.
        if (event.target === event.currentTarget) close()
      }}
    >
      <Suspense
        fallback={
          <button className="book-wait" onClick={close}>
            Préparation de la carte… <X size={20} />
          </button>
        }
      >
        <Studio
          edition={view.edition}
          back={view.back}
          select={(e, b) => setView({ edition: e, back: b })}
          purpose={purpose}
          close={close}
        />
      </Suspense>
    </dialog>,
    document.body,
  )
}
