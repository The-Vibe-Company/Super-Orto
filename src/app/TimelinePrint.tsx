import { useState } from 'react'
import { Check, Download, FileText } from 'lucide-react'
import { formatDay } from '../../shared/dates'
import { reference, type Patient } from '../../shared/models'
import { eventKey, origins, type EventItem } from '../../shared/timeline'
import { timeText } from '../../shared/planning'
import { ErrorBox, Modal } from '../components/Controls'
import { reportIdentity, downloadReport } from './Reports'
import { useWorkspace, useAction } from './context'

function dateText(e: EventItem) {
  return formatDay(e.day) + (e.minute == null ? '' : ' · ' + timeText(e.minute))
}
export function TimelinePrint({
  patient,
  items,
  onClose,
}: {
  patient: Patient
  items: EventItem[]
  onClose: () => void
}) {
  const { clinic } = useWorkspace()
  const { run, error, busy } = useAction()
  const [snapshot] = useState(items)
  const [initialIdentity] = useState(() => reportIdentity(patient))
  const [chosen, setChosen] = useState(() => new Set(snapshot.map(eventKey)))
  const [named, showName] = useState(false)
  const identityChanged = named && initialIdentity !== reportIdentity(patient)
  const [text, includeText] = useState(false)
  const selection = snapshot.filter((e) => chosen.has(eventKey(e)))
  const current = new Map(items.map((e) => [eventKey(e), e]))
  const changed =
    identityChanged ||
    selection.some((e) => JSON.stringify(current.get(eventKey(e))) !== JSON.stringify(e))
  const haveNotes = selection.some((e) => !!e.text)
  function edit(key: string) {
    const next = new Set(chosen)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setChosen(next)
  }
  function save() {
    if (!chosen.size || changed) return
    void run(async () => {
      const sorted = [...selection].sort(
        (a, b) => a.day.localeCompare(b.day) || (a.minute ?? 1440) - (b.minute ?? 1440),
      )
      const interval =
        sorted[0].day === sorted.at(-1)!.day
          ? 'Le ' + formatDay(sorted[0].day)
          : 'Du ' + formatDay(sorted[0].day) + ' au ' + formatDay(sorted.at(-1)!.day)
      await downloadReport(
        {
          clinic,
          title: 'Chronologie du dossier',
          subtitle: named ? reportIdentity(patient) : 'Dossier ' + reference(patient.number),
          blocks: [
            {
              heading: interval,
              text:
                sorted.length +
                ' événement' +
                (sorted.length === 1 ? '' : 's') +
                ' dans la sélection. Les statuts sont ceux du jour de l’édition.',
            },
            {
              columns: ['Date', 'Rubrique', 'Événement et détails'],
              widths: [19, 23, 58],
              rows: sorted.map((e) => [
                dateText(e).replace(' · ', '\n'),
                origins[e.source][1],
                [
                  [e.title, e.status].filter(Boolean).join(' · '),
                  [e.info, e.author].filter(Boolean).join(' · '),
                  text ? e.text : null,
                ]
                  .filter(Boolean)
                  .join('\n'),
              ]),
            },
          ],
          notice: 'Dossier fictif · Sélection du cabinet · Démonstration',
        },
        'chronologie-' + reference(patient.number),
      )
      onClose()
    })
  }
  return (
    <Modal
      title="Synthèse PDF"
      icon={FileText}
      onClose={() => {
        if (!busy) onClose()
      }}
      wide
      footer={
        <>
          <button className="btn light" type="button" disabled={busy} onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            type="button"
            onClick={save}
            disabled={!selection.length || changed || busy}
          >
            <Download size={16} />
            Télécharger ({selection.length})
          </button>
        </>
      }
    >
      <div className="stack trace-print">
        <p className="hint">
          Les événements filtrés sont proposés dans le PDF, du plus ancien au plus récent. Les pièces
          jointes restent dans le dossier.
        </p>
        <div className="trace-action">
          <b>
            {selection.length} sur {snapshot.length}
          </b>
          <button
            className="link inline-icon"
            onClick={() =>
              setChosen(new Set(chosen.size === snapshot.length ? [] : snapshot.map(eventKey)))
            }
          >
            <Check size={16} />
            {chosen.size === snapshot.length ? 'Tout décocher' : 'Tout cocher'}
          </button>
        </div>
        <div className="trace-checks" role="group" aria-label="Événements à inclure">
          {snapshot.map((e) => (
            <label key={eventKey(e)}>
              <input
                type="checkbox"
                checked={chosen.has(eventKey(e))}
                onChange={() => edit(eventKey(e))}
              />
              <span>
                <b>{e.title}</b>
                <small>
                  {dateText(e)} · {origins[e.source][1]}
                  {e.status && ' · ' + e.status}
                </small>
              </span>
            </label>
          ))}
        </div>
        <label className="check-line">
          <input type="checkbox" checked={named} onChange={(e) => showName(e.target.checked)} />
          Ajouter le nom et la date de naissance du patient
        </label>
        {named && <p className="hint">{initialIdentity}</p>}
        {haveNotes && (
          <label className="check-line">
            <input type="checkbox" checked={text} onChange={(e) => includeText(e.target.checked)} />
            Ajouter le texte complet des notes sélectionnées
          </label>
        )}
        <p className="hint">
          Vérifiez les intitulés, les montants et les auteurs avant partage. Ils peuvent permettre
          d’identifier la personne même si l’en-tête contient seulement le numéro du dossier.
        </p>
        <ErrorBox
          error={
            identityChanged
              ? 'L’identité du patient a changé. Rouvrez la synthèse pour vérifier l’en-tête.'
              : changed
                ? 'Un événement sélectionné a changé ou n’est plus disponible. Rouvrez la synthèse pour vérifier les éléments à imprimer.'
                : error
          }
        />
      </div>
    </Modal>
  )
}
