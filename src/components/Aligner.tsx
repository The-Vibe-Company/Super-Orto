import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { StepsDemo } from './DayTour'

export function AlignerTracker({ step, setStep }: { step: number; setStep: (v: number) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div className={'tracker' + (open ? ' opened' : '')} ref={ref}>
      <button className="tracker-title" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ring">
          <svg viewBox="0 0 42 42" aria-hidden="true">
            <circle cx="21" cy="21" r="18" stroke="#d7e8ff" />
            <circle
              cx="21"
              cy="21"
              r="18"
              stroke="currentColor"
              strokeDasharray={(Math.PI * 36 * step) / 14 + ' 114'}
              strokeLinecap="round"
            />
          </svg>
          <Check size={17} />
        </span>
        <span>
          <strong>Suivi des aligneurs</strong>
          <small>{step === 14 ? 'Série terminée' : 'Étape ' + step + ' sur 14'}</small>
        </span>
        <ChevronDown size={16} />
      </button>
      {open && <StepsDemo step={step} setStep={setStep} />}
    </div>
  )
}
