import { useState } from 'react'
import { Check, Images, PanelLeftClose, PanelLeftOpen, SlidersHorizontal, Sun } from 'lucide-react'
import { Modal } from '../components/Controls'

const themes = [
  { id: 'riviera', title: 'Côte d’Azur', subtitle: 'La baie au soleil du matin' },
  { id: 'crystal', title: 'Cristal', subtitle: 'L’aligneur à fleur d’eau' },
  { id: 'compact', title: 'Essentiel', subtitle: 'Un accueil plus compact, sans image' },
] as const
export type Theme = (typeof themes)[number]['id']
function stored(key: string) {
  try {
    return localStorage.getItem('orto.' + key)
  } catch {
    return null
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem('orto.' + key, value)
  } catch {
    /* Settings remain available in memory. */
  }
}
export function useAppearance() {
  const [theme, select] = useState<Theme>(
    () => themes.find((t) => t.id === stored('theme'))?.id ?? 'riviera',
  )
  const [narrow, set] = useState(() => stored('rail') === 'true')
  const [show, open] = useState(false)
  const label = narrow ? 'Développer le menu' : 'Réduire le menu'
  function toggle() {
    set(!narrow)
    save('rail', String(!narrow))
  }
  return {
    theme,
    narrow,
    customize: () => open(true),
    toggle: (
      <button
        type="button"
        className="icon-btn rail-toggle"
        title={label}
        aria-label={label}
        onClick={toggle}
      >
        {narrow ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
      </button>
    ),
    picker: show && (
      <Modal title="Personnaliser mon espace" onClose={() => open(false)} icon={SlidersHorizontal}>
        <p className="hint">Choisissez l’ambiance du tableau de bord sur cet appareil.</p>
        <div className="theme-picker">
          {themes.map((t) => (
            <button
              type="button"
              key={t.id}
              aria-pressed={t.id === theme}
              onClick={() => {
                select(t.id)
                save('theme', t.id)
                open(false)
              }}
            >
              <span className={'sample-scene scene-' + t.id}>
                {t.id === 'compact' && <Sun size={20} />}
              </span>
              <span>
                <b>{t.title}</b>
                <small>{t.subtitle}</small>
              </span>
              {theme === t.id && <Check size={18} />}
            </button>
          ))}
        </div>
      </Modal>
    ),
  }
}
export function ThemeButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Personnaliser mon espace"
      className="scene-switch"
      aria-label="Personnaliser mon espace"
    >
      <Images size={17} />
    </button>
  )
}
