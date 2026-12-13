import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { PresentationDeck } from '../app/PresentationDeck'
import type { Picture } from '../components/ComparePhotos'
import type { Meeting } from '../lib/consultation'
import { at, today } from '../../shared/dates'
import bare from '../../server/assets/modele.webp'
import fitted from '../../server/assets/modele-aligneur.webp'

// The public exhibit has no session, private identifiers or dependency on a
// clinic API. All images and display values here are demonstration fixtures.
export default function ConsultationDemo() {
  const navigate = useNavigate()
  const meeting = useMemo<Meeting<Picture>>(() => {
    const day = at(today())
    const next = day.plus({ days: 10 - day.weekday })
    return {
      greeting: 'Consultation fictive',
      slides: [
        {
          kind: 'progress',
          profile: {
            stage: 'active',
            appliance: 'Aligneurs',
            step: 8,
            total: 14,
            startDate: day.minus({ days: 140 }).toISODate()!,
            endDate: day.plus({ days: 154 }).toISODate()!,
          },
        },
        {
          kind: 'pictures',
          photos: [
            { src: bare, caption: 'Moulage de démonstration' },
            { src: fitted, caption: 'Avec aligneur' },
          ],
        },
        { kind: 'model' },
        {
          kind: 'next',
          entries: [
            { day: next.toISODate()!, minute: 990 },
            { day: next.plus({ weeks: 6 }).toISODate()!, minute: 915 },
          ],
          memo: 'Pensez à apporter votre carnet lors du prochain rendez-vous.',
        },
      ],
    }
  }, [])
  return (
    <PresentationDeck
      meeting={meeting}
      outdated={false}
      back={() => navigate('/fonctionnalites/consultation')}
      publicDemo
    />
  )
}
