import { useState, type FormEvent } from 'react'
import { Download, FilePlus2, FileText, FolderDown } from 'lucide-react'
import { toast } from 'sonner'
import { dateLabel, formatDay, today } from '../../shared/dates'
import { patientName, reference, stages, type Dossier, type Patient } from '../../shared/models'
import { isUpcoming, timeText, states, type Visit } from '../../shared/planning'
import { Modal, ErrorBox } from '../components/Controls'
import { download } from '../lib/download'
import { api } from '../lib/api'
import type { Report, ReportBlock } from '../lib/report'
import { useVisits } from './usePlanning'
import { useWorkspace, useAction } from './context'

export const reportIdentity = (p: Patient) =>
  patientName(p) + (p.birthDate ? ' · ' + formatDay(p.birthDate) : '') + ' · ' + reference(p.number)
export const downloadReport = async (report: Report, filename: string) => {
  const { makeReport } = await import('../lib/report')
  const blob = await makeReport(report)
  download(blob, blob.type, filename + '.pdf')
}
const variants = [
  'Synthèse du dossier',
  'Courrier au correspondant',
  'Prochains rendez-vous',
  'Attestation de présence',
  'Courrier libre',
] as const
type Variant = (typeof variants)[number]
function proposed(kind: Variant, p: Patient, visits: Visit[]) {
  if (kind === 'Courrier au correspondant')
    return (
      'Bonjour,\n\nJe vous adresse un point sur le suivi de ' +
      patientName(p) +
      '.\n\n' +
      [p.goals, p.plan].filter(Boolean).join('\n\n') +
      '\n\nBien cordialement,'
    )
  if (kind === 'Prochains rendez-vous')
    return 'Bonjour,\n\nVoici les rendez-vous prévus au cabinet. En cas d’empêchement, merci de nous prévenir afin de libérer le créneau.'
  if (kind === 'Attestation de présence') {
    const last = visits.filter((v) => v.status === 'done').at(-1)
    return last
      ? patientName(p) +
          ' a été reçu au cabinet le ' +
          formatDay(last.day, 'd LLLL yyyy') +
          ' pour le rendez-vous prévu à ' +
          timeText(last.minute) +
          '.'
      : ''
  }
  return ''
}
export function ReportButton({ dossier }: { dossier: Dossier }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="btn light sm" onClick={() => setOpen(true)}>
        <FilePlus2 size={16} />
        Préparer un PDF
      </button>
      {open && <ReportForm dossier={dossier} onClose={() => setOpen(false)} />}
    </>
  )
}
function ReportForm({ dossier, onClose }: { dossier: Dossier; onClose: () => void }) {
  const { patient: p, notes } = dossier
  const { clinic, identity, url, refresh } = useWorkspace()
  const { visits } = useVisits()
  const onlyAdmin = clinic.role === 'assistant'
  const [kind, choose] = useState<Variant>(onlyAdmin ? 'Prochains rendez-vous' : 'Synthèse du dossier')
  const [includeNotes, setNotes] = useState(false)
  const [history, setHistory] = useState(false)
  const [save, setSave] = useState(false)
  const { busy, run, error } = useAction()
  const mine = visits.filter((v) => v.patientId === p.id)
  const upcoming = mine.filter((v) => isUpcoming(v))
  const summary = kind === 'Synthèse du dossier'
  const next = kind === 'Prochains rendez-vous'
  const contact = kind === 'Courrier au correspondant'
  const attestation = kind === 'Attestation de présence'
  function rows(list: Visit[], heading: string): ReportBlock {
    return {
      heading,
      columns: ['Date', 'Heure', 'Motif', 'État'],
      widths: [2, 1.2, 2.1, 1.7],
      rows: list.map((v) => [formatDay(v.day), timeText(v.minute), v.kind, states[v.status]]),
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    void run(async () => {
      const title = String(f.get('title') || kind)
      const blocks: ReportBlock[] = []
      if (summary) {
        const address = [p.address, p.zip, p.city].filter(Boolean).join(' ')
        const coordinates = [
          p.email,
          p.phone,
          address,
          p.guardianName &&
            'Contact · ' +
              [p.guardianName, p.guardianPhone, p.guardianEmail].filter(Boolean).join(' · '),
          p.referrer && 'Correspondant · ' + p.referrer,
        ]
          .filter(Boolean)
          .join('\n')
        if (coordinates) blocks.push({ heading: 'Coordonnées', text: coordinates })
        if (p.alert) blocks.push({ heading: 'Vigilance', text: p.alert, highlight: true })
        const treatment = [
          stages[p.stage] + ' · ' + p.appliance,
          p.total ? 'Étape ' + p.step + ' sur ' + p.total : '',
          p.startDate && 'Début le ' + formatDay(p.startDate),
          p.endDate && 'Fin prévue le ' + formatDay(p.endDate),
          p.nextCheck && 'Contrôle à prévoir le ' + formatDay(p.nextCheck),
        ]
          .filter(Boolean)
          .join('\n')
        blocks.push({ heading: 'Suivi', text: treatment })
        if (p.goals) blocks.push({ heading: 'Objectifs', text: p.goals })
        if (p.plan) blocks.push({ heading: 'Plan de traitement', text: p.plan })
        if (upcoming.length) blocks.push(rows(upcoming, 'Rendez-vous à venir'))
        if (history) {
          const previous = mine.filter((v) => !isUpcoming(v)).reverse()
          if (previous.length) blocks.push(rows(previous, 'Historique des rendez-vous'))
        }
        if (includeNotes)
          for (const n of notes)
            blocks.push({
              heading: [formatDay(n.date), n.category, n.title, n.author].filter(Boolean).join(' · '),
              text: n.body,
            })
      } else {
        const recipient = String(f.get('recipient') || '').trim()
        if (recipient) blocks.push({ heading: 'À l’attention de', text: recipient })
        blocks.push({ text: String(f.get('body') || '') })
        if (next && upcoming.length) blocks.push(rows(upcoming, 'Planning · heure de Paris'))
      }
      const report = {
        title,
        subtitle: reportIdentity(p),
        date: today(),
        clinic,
        author: identity.user.name,
        blocks,
      }
      const { makeReport } = await import('../lib/report')
      const pdf = await makeReport(report)
      const filename = 'super-orto-' + reference(p.number) + '-' + today() + '.pdf'
      if (save && !p.archivedAt) {
        const file = new File([pdf], filename, { type: 'application/pdf' })
        await api(url + '/patients/' + p.id + '/files', 'POST', undefined, {
          file,
          meta: {
            title,
            date: today(),
            category:
              onlyAdmin || next || attestation ? 'Administratif' : summary ? 'Compte rendu' : 'Courrier',
          },
        })
        await refresh()
      }
      download(pdf, pdf.type, filename)
      toast.success(save ? 'PDF classé et téléchargé' : 'PDF téléchargé')
      onClose()
    })
  }
  return (
    <Modal
      title="Préparer un PDF"
      icon={FileText}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn light" onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn"
            type="submit"
            form="pdf-form"
            disabled={
              busy ||
              (next && !upcoming.length) ||
              (attestation && !mine.some((v) => v.status === 'done'))
            }
          >
            {save ? <FolderDown size={16} /> : <Download size={16} />}
            {save ? 'Classer et télécharger' : 'Télécharger'}
          </button>
        </>
      }
    >
      <form className="stack" id="pdf-form" onSubmit={submit}>
        <label className="field">
          Document
          <select value={kind} onChange={(e) => choose(e.target.value as Variant)}>
            {variants
              .filter((_, i) => !onlyAdmin || i >= 2)
              .map((v) => (
                <option key={v}>{v}</option>
              ))}
          </select>
        </label>
        <p className="hint">
          {reportIdentity(p)} · {clinic.name}
        </p>
        {summary ? (
          <>
            <label className="check-line">
              <input
                type="checkbox"
                checked={includeNotes}
                onChange={(e) => setNotes(e.target.checked)}
              />
              Joindre les notes de suivi ({notes.length})
            </label>
            <label className="check-line">
              <input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} />
              Inclure les rendez-vous passés
            </label>
          </>
        ) : (
          <div key={kind} className="stack">
            <label className="field">
              Objet
              <input name="title" defaultValue={kind} maxLength={130} required />
            </label>
            <label className="field">
              Destinataire
              <input
                name="recipient"
                maxLength={180}
                defaultValue={contact ? p.referrer : next ? p.guardianName || patientName(p) : ''}
              />
            </label>
            <label className="field">
              Texte du courrier
              <textarea
                name="body"
                defaultValue={proposed(kind, p, mine)}
                required
                maxLength={12000}
                rows={6}
              />
            </label>
            {next && (
              <p className="hint">
                {upcoming.length
                  ? upcoming.length +
                    ' rendez-vous à joindre, à partir de ' +
                    dateLabel(upcoming[0].day).toLowerCase() +
                    '.'
                  : 'Aucun rendez-vous à venir.'}
              </p>
            )}
            {attestation && !mine.some((v) => v.status === 'done') && (
              <p className="warning-line">Aucune séance terminée dans ce dossier.</p>
            )}
          </div>
        )}
        {!p.archivedAt && (
          <label className="check-line">
            <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
            Conserver une copie dans les documents du patient
          </label>
        )}
        <p className="hint">
          Document de démonstration généré sur cet appareil. Aucun envoi automatique.
        </p>
        <ErrorBox error={error} />
      </form>
    </Modal>
  )
}
