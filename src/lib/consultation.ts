import { capitalize, formatDay, today } from '../../shared/dates.ts'
import { stages, type Patient } from '../../shared/models.ts'
import { currentMinute, timeText, type Visit } from '../../shared/planning.ts'
import type { ReportBlock } from './report.ts'

// Projection for a supervised presentation. Never pass the full dossier,
// visit objects, document metadata or other family records to the slides.
export type ProgressCard = Pick<
  Patient,
  'stage' | 'appliance' | 'step' | 'total' | 'startDate' | 'endDate'
>
export type AppointmentCard = Pick<Visit, 'day' | 'minute'>
export type Snapshot = { jpeg: Uint8Array<ArrayBuffer>; caption: string }
export type Slide<Photo = Snapshot> =
  | { kind: 'progress'; profile: ProgressCard }
  | { kind: 'pictures'; photos: Photo[] }
  | { kind: 'model'; src?: string }
  | { kind: 'next'; entries: AppointmentCard[]; memo: string }
export type Meeting<Photo = Snapshot> = { greeting: string; slides: Slide<Photo>[] }

export function progressCard(p: Patient): ProgressCard {
  const { stage, appliance, step, total, startDate, endDate } = p
  return { stage, appliance, step, total, startDate, endDate }
}
export function upcomingAtOffice(
  visits: Visit[],
  patient: string,
  day = today(),
  minute = currentMinute(),
) {
  return visits
    .filter(
      (v) =>
        v.patientId === patient &&
        (v.status === 'scheduled' || v.status === 'confirmed') &&
        (v.day > day || (v.day === day && v.minute > minute)),
    )
    .sort((a, b) => a.day.localeCompare(b.day) || a.minute - b.minute)
}
export function makeMeeting({
  greeting,
  profile,
  photos,
  model,
  visits,
  memo,
}: {
  greeting: string
  profile: ProgressCard | null
  photos: Snapshot[]
  model: string | null
  visits: Visit[]
  memo: string
}): Meeting {
  const slides: Slide[] = []
  if (profile) slides.push({ kind: 'progress', profile })
  for (let i = 0; i < photos.length; i += 2)
    slides.push({ kind: 'pictures', photos: photos.slice(i, i + 2) })
  if (model !== null) slides.push({ kind: 'model', src: model || undefined })
  if (visits.length || memo.trim())
    slides.push({
      kind: 'next',
      entries: visits.map(({ day, minute }) => ({ day, minute })),
      memo: memo.trim(),
    })
  return { greeting: greeting.trim(), slides }
}
export const unitFor = (p: ProgressCard) => (p.appliance === 'Aligneurs' ? 'Aligneur' : 'Étape')
export const entryLabel = (v: AppointmentCard) =>
  capitalize(formatDay(v.day, 'cccc d LLLL yyyy')) + ' à ' + timeText(v.minute)
export function meetingBlocks(meeting: Meeting) {
  const blocks: ReportBlock[] = []
  for (const slide of meeting.slides) {
    switch (slide.kind) {
      case 'progress': {
        const p = slide.profile
        blocks.push({
          heading: 'Votre parcours',
          text: [
            stages[p.stage] + (p.appliance === 'À définir' ? '' : ' · ' + p.appliance),
            p.total ? unitFor(p) + ' ' + p.step + ' sur ' + p.total : '',
            p.startDate ? 'Début du suivi le ' + formatDay(p.startDate) : '',
            p.endDate ? 'Fin envisagée le ' + formatDay(p.endDate) : '',
          ]
            .filter(Boolean)
            .join('\n'),
        })
        break
      }
      case 'pictures':
        blocks.push({
          heading: 'Vos images',
          pictures: slide.photos,
          columnsPerRow: slide.photos.length === 1 ? 1 : 2,
        })
        break
      case 'next':
        if (slide.entries.length)
          blocks.push({
            heading: 'Vos rendez-vous · heure de Paris',
            text: slide.entries.map(entryLabel).join('\n'),
          })
        if (slide.memo) blocks.push({ heading: 'À retenir', text: slide.memo, highlight: true })
        break
      case 'model':
        // Interactive content is expressly left off the printed summary.
        break
    }
  }
  return blocks
}
