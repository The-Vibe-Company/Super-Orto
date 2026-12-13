import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, ArrowLeft } from 'lucide-react'
import type { Style } from '../attaches/palette'
import '../styles/colour-button.css'

const Studio = lazy(() => import('../attaches/Studio'))

// This layer is independent of every patient and file. It is only offered
// on the fictional cast. Hiding the parent presentation unmounts it too.
export function ColourButton() {
  const [shown, toggle] = useState(false)
  const [last, remember] = useState<Style>()
  const node = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = node.current
    if (!shown || !dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [shown])
  function close() {
    toggle(false)
  }
  return (
    <>
      <button
        type="button"
        className="colour-launch"
        onClick={() => toggle(true)}
        aria-haspopup="dialog"
      >
        <span aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        Atelier des couleurs
        <ArrowUpRight size={15} />
      </button>
      {shown &&
        createPortal(
          <dialog
            ref={node}
            className="colour-overlay"
            aria-label="Atelier des couleurs"
            onCancel={(e) => {
              e.stopPropagation()
              e.preventDefault()
              close()
            }}
            onKeyDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <Suspense
              fallback={
                <button type="button" onClick={close} className="colour-pending">
                  <ArrowLeft size={17} />
                  Retour à la 3D
                </button>
              }
            >
              <Studio initial={last} onChange={remember} close={close} />
            </Suspense>
          </dialog>,
          document.body,
        )}
    </>
  )
}
