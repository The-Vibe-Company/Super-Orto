import { useState, useRef, useEffect, useId, type TextareaHTMLAttributes } from 'react'
import { Check, Download, Mic, MicOff, Square } from 'lucide-react'
import { Confirm, ErrorBox, Modal } from './Controls'
import '../styles/dictation.css'

type Pack = 'available' | 'downloadable' | 'downloading' | 'unavailable'
type Options = { langs: string[]; processLocally: true }
type Speech = {
  lang: string
  processLocally: boolean
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult:
    | ((event: {
        resultIndex: number
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
      }) => void)
    | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}
type LocalSpeech = {
  new (): Speech
  available: (options: Options) => Promise<Pack>
  install?: (options: Options) => Promise<boolean>
}
function engine() {
  const env = window as Window & {
    SpeechRecognition?: LocalSpeech
    webkitSpeechRecognition?: LocalSpeech
  }
  const recognizer = env.SpeechRecognition || env.webkitSpeechRecognition
  return recognizer &&
    'processLocally' in recognizer.prototype &&
    typeof recognizer.available === 'function'
    ? recognizer
    : undefined
}
const options: Options = { langs: ['fr-FR'], processLocally: true }
const messages: Record<string, string> = {
  'no-speech': 'Aucune parole détectée. Vérifiez le microphone ou réessayez.',
  'not-allowed': 'Le navigateur n’a pas autorisé le microphone.',
  'audio-capture': 'Aucun microphone utilisable sur cet appareil.',
  'language-not-supported': 'Le français n’est pas disponible hors ligne dans ce navigateur.',
  'service-not-allowed': 'La dictée locale est indisponible sur cet appareil.',
}
const unavailable =
  'Ce navigateur ne permet pas la dictée locale en français. Vous pouvez saisir le texte au clavier.'
type VoiceProps = { name: string; limit: number; onInsert: (value: string) => void; compact?: boolean }
export function DictationButton(props: Omit<VoiceProps, 'limit'> & { limit: number | (() => number) }) {
  const [dialog, open] = useState<number | null>(null)
  const Recognizer = engine()
  if (!Recognizer) return null
  return (
    <>
      <button
        type="button"
        className={'voice-trigger' + (props.compact ? ' compact' : '')}
        onClick={() => open(typeof props.limit === 'function' ? props.limit() : props.limit)}
        title={props.name}
        aria-label={props.name}
      >
        <Mic size={props.compact ? 17 : 14} />
        {!props.compact && 'Dicter'}
      </button>
      {dialog !== null && (
        <VoiceDraft {...props} limit={dialog} Recognizer={Recognizer} onClose={() => open(null)} />
      )}
    </>
  )
}

function VoiceDraft({
  limit,
  onInsert,
  onClose,
  Recognizer,
}: VoiceProps & { Recognizer: LocalSpeech; onClose: () => void }) {
  const [pack, update] = useState<Pack | 'checking'>('checking')
  const [status, set] = useState<'ready' | 'listening' | 'stopping'>('ready')
  const [draft, edit] = useState('')
  const [error, warn] = useState('')
  const [confirm, ask] = useState(false)
  const [check, refresh] = useState(0)
  const active = useRef<Speech | null>(null)
  const timed = useRef<number | undefined>(undefined)
  const listening = status === 'listening'
  const allowed = !!draft.trim() && draft.trim().length <= limit && status === 'ready'
  useEffect(() => {
    let mounted = true
    void Recognizer.available(options)
      .then((p) => {
        if (mounted) update(p)
      })
      .catch(() => {
        if (mounted) update('unavailable')
      })
    return () => {
      mounted = false
    }
  }, [Recognizer, check])
  function release() {
    window.clearTimeout(timed.current)
    const current = active.current
    if (!current) return
    active.current = null
    current.onresult = null
    current.onend = null
    current.onerror = null
    try {
      current.abort()
    } catch {
      /* Already stopped by the browser. */
    }
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden && active.current) {
        release()
        set('ready')
        warn('La dictée s’est arrêtée en quittant l’onglet.')
      }
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      release()
    }
  }, [])
  async function install() {
    if (!Recognizer.install || pack !== 'downloadable') return
    update('downloading')
    warn('')
    try {
      const ok = await Recognizer.install(options)
      if (!ok) warn('Installation interrompue. Réessayez ou utilisez le clavier.')
      refresh((n) => n + 1)
    } catch {
      warn('Le navigateur n’a pas pu télécharger le français.')
      update('downloadable')
    }
  }
  function stop() {
    if (!active.current) return
    set('stopping')
    clearTimeout(timed.current)
    timed.current = window.setTimeout(() => {
      release()
      set('ready')
    }, 4000)
    try {
      active.current.stop()
    } catch {
      release()
      set('ready')
    }
  }
  function start() {
    if (pack !== 'available' || active.current) return
    warn('')
    try {
      const recognition = new Recognizer()
      recognition.lang = 'fr-FR'
      recognition.processLocally = true
      if (recognition.processLocally !== true) throw new Error()
      recognition.continuous = true
      recognition.interimResults = false
      recognition.onresult = (event) => {
        const parts: string[] = []
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i]
          if (item.isFinal && item[0].transcript.trim()) parts.push(item[0].transcript.trim())
        }
        if (parts.length) edit((s) => [s.trimEnd(), ...parts].filter(Boolean).join(' '))
      }
      recognition.onerror = (e) => {
        if (e.error !== 'aborted')
          warn(messages[e.error] || 'La dictée s’est interrompue. Relisez le texte avant de poursuivre.')
        release()
        set('ready')
      }
      recognition.onend = () => {
        clearTimeout(timed.current)
        active.current = null
        set('ready')
      }
      active.current = recognition
      set('listening')
      recognition.start()
      timed.current = window.setTimeout(stop, 60000)
    } catch {
      release()
      set('ready')
      warn(unavailable)
    }
  }
  function close() {
    release()
    set('ready')
    if (draft.trim()) ask(true)
    else onClose()
  }
  return (
    <Modal title="Dictée sur cet appareil" onClose={close} icon={Mic}>
      <div className="stack voice-draft">
        <div className={'voice-pad' + (listening ? ' live' : '')} aria-live="polite">
          {pack === 'checking' ? (
            <p>Vérification du français hors ligne…</p>
          ) : pack === 'unavailable' ? (
            <>
              <MicOff size={23} />
              <p>{unavailable}</p>
            </>
          ) : pack === 'available' ? (
            <>
              <div className="voice-meter" aria-hidden="true">
                {Array.from({ length: 13 }, (_, i) => (
                  <i key={i} style={{ animationDelay: -i * 0.19 + 's' }} />
                ))}
              </div>
              <b>
                {listening
                  ? 'Écoute en cours'
                  : status === 'ready'
                    ? 'Français · Sur cet appareil'
                    : 'Fin de la dictée…'}
              </b>
              <button
                type="button"
                className={listening ? 'btn danger' : 'btn'}
                disabled={status === 'stopping'}
                onClick={listening ? stop : start}
              >
                {listening ? <Square size={14} fill="currentColor" /> : <Mic size={16} />}
                {listening ? 'Arrêter' : draft ? 'Reprendre la dictée' : 'Démarrer la dictée'}
              </button>
            </>
          ) : (
            <>
              <p>
                {pack === 'downloading'
                  ? 'Le navigateur installe le français.'
                  : 'Le navigateur doit télécharger le français une fois pour pouvoir transcrire la voix sur cet appareil.'}
              </p>
              {pack === 'downloadable' && Recognizer.install ? (
                <button type="button" className="btn light" onClick={() => void install()}>
                  <Download size={15} />
                  Installer le français
                </button>
              ) : (
                <button type="button" className="btn light" onClick={() => refresh((n) => n + 1)}>
                  Vérifier la disponibilité
                </button>
              )}
            </>
          )}
        </div>
        <p className="hint">
          Une minute par prise. Aucun enregistrement audio dans Super Orto. Utilisez uniquement des
          exemples fictifs.
        </p>
        <ErrorBox error={error} />
        <label className="field">
          Texte à relire
          <textarea
            value={draft}
            readOnly={status !== 'ready'}
            rows={4}
            placeholder="Relisez et corrigez la transcription avant de l’insérer."
            onChange={(e) => edit(e.target.value)}
          />
          <small>
            {draft.trim().length} / {limit} caractères
            {draft.trim().length > limit ? ' · Raccourcissez la transcription.' : ''}
          </small>
        </label>
        <div className="button-row">
          <button type="button" className="btn light" onClick={close}>
            Annuler
          </button>
          <button
            type="button"
            className="btn"
            disabled={!allowed}
            onClick={() => {
              onInsert(draft.trim())
              onClose()
            }}
          >
            <Check size={16} />
            Insérer le texte
          </button>
        </div>
      </div>
      {confirm && (
        <Confirm
          title="Quitter sans insérer ?"
          label="Abandonner la dictée"
          onClose={() => ask(false)}
          onConfirm={async () => onClose()}
        >
          La transcription en cours sera perdue.
        </Confirm>
      )}
    </Modal>
  )
}

export function VoiceField({
  label,
  full,
  onText,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string
  full?: boolean
  onText?: (v: string) => void
}) {
  const id = useId()
  const ref = useRef<HTMLTextAreaElement>(null)
  const limit = () => {
    const used = ref.current?.value.trimEnd().length ?? 0
    return Math.max(0, (props.maxLength ?? 8000) - used - (used ? 1 : 0))
  }
  function apply(text: string) {
    const area = ref.current
    if (!area) return
    const next = [area.value.trimEnd(), text].filter(Boolean).join('\n')
    if (onText) onText(next)
    else area.value = next
    requestAnimationFrame(() => area.focus())
  }
  return (
    <div className={'field' + (full ? ' full' : '')}>
      <span>
        <label htmlFor={id}>{label}</label>
        <DictationButton name={'Dicter · ' + label} limit={limit} onInsert={apply} />
      </span>
      <textarea id={id} ref={ref} {...props} />
    </div>
  )
}
