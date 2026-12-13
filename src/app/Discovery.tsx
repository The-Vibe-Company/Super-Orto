import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Clock3,
  LogOut,
  Sparkles,
  X,
} from 'lucide-react'
import { formatDay } from '../../shared/dates'
import { Confirm } from '../components/Controls'
import { api, ApiError, clearLocalSession } from '../lib/api'
import { useWorkspace } from './context'
import '../styles/discovery.css'

export function EndTrial({ create = false, compact = false }: { create?: boolean; compact?: boolean }) {
  const [dialog, open] = useState(false)
  const label = create ? 'Créer mon compte' : 'Quitter la démo'
  return (
    <>
      <button
        className={compact ? 'icon-btn' : create ? 'trial-enroll' : 'btn light sm'}
        onClick={() => open(true)}
        title={label}
        aria-label={label}
      >
        {!compact && label}
        {create ? <ArrowUpRight size={16} /> : <LogOut size={17} />}
      </button>
      {dialog && (
        <Confirm
          title={create ? 'Créer un espace personnel ?' : 'Terminer cette démo ?'}
          onClose={() => open(false)}
          label={create ? 'Continuer vers l’inscription' : 'Fermer et effacer'}
          onConfirm={async () => {
            try {
              await api('/auth/delete-anonymous-user', 'POST')
            } catch (e) {
              if (!(e instanceof ApiError && e.status === 401)) throw e
            }
            clearLocalSession(create ? '/inscription' : '/')
          }}
        >
          Le cabinet temporaire sera supprimé avec ses modifications et ses liens famille.{' '}
          {create
            ? 'Vous pourrez recharger les exemples dans votre nouvel espace.'
            : 'Vous pourrez recommencer une démo à tout moment.'}
        </Confirm>
      )}
    </>
  )
}

export function TrialBar({ until }: { until: string }) {
  return (
    <div className="trial-bar">
      <span>
        <Clock3 size={15} />
        <span>
          Démo jusqu’à {formatDay(until, 'HH:mm')}
          <span className="trial-info"> · Patients fictifs uniquement</span>
        </span>
      </span>
      <div>
        <EndTrial create />
        <EndTrial compact />
      </div>
    </div>
  )
}

export function useWalkthrough() {
  const { patients, clinic } = useWorkspace()
  const patient = patients.find((p) => p.isExample && !p.archivedAt && p.firstName === 'Louise')
  const base = patient ? '/app/patients/' + patient.id + '?onglet=' : ''
  const [index, show] = useState<number | null>(null)
  const navigate = useNavigate()
  const doctor = clinic.role !== 'assistant'
  const steps = [
    [
      '/app/agenda?vue=jour',
      'Le planning',
      'Sélectionnez une séance pour voir ses détails. Depuis la vue Jour, vous pouvez déplacer un rendez-vous entre deux fauteuils.',
    ],
    [
      '/app/accueil',
      'Le passage au fauteuil',
      'Ouvrez une fiche en attente, puis lancez la prise en charge. La file et l’agenda se mettent à jour ensemble.',
    ],
    ...(patient && doctor
      ? [
          [
            base + 'parcours',
            'La progression de Louise',
            'Consultez les aligneurs remis et validez une étape. Vous choisissez si le relevé met à jour son dossier.',
          ],
          [
            base + 'schema',
            'Le schéma de Louise',
            'Choisissez une ou plusieurs dents sur l’arcade et consignez une observation. L’historique conserve chaque modification.',
          ],
          [
            base + 'documents',
            'Photos et 3D',
            'Ouvrez « Démo 3D » pour tourner le modèle puis « Comparer » pour superposer les photos avec et sans aligneur.',
          ],
        ]
      : []),
    [
      patient ? base + 'famille' : '/app/familles',
      'L’agenda famille',
      'Créez un lien famille avec un dossier fictif. Scannez le QR code sur un téléphone pour voir les rendez-vous de la famille.',
    ],
    [
      patient ? base + 'finances' : '/app/finances',
      'Les règlements',
      'Ouvrez un devis, consultez ses échéances et vérifiez les paiements déjà enregistrés.',
    ],
    [
      '/app/activite',
      'L’activité du cabinet',
      'Changez la période du bilan et exportez-le au format PDF. Vous pouvez relancer cette visite depuis l’aide.',
    ],
  ]
  function go(n: number) {
    if (n >= steps.length) {
      show(null)
      navigate('/app/aujourdhui')
      return
    }
    show(n)
    navigate(steps[n][0])
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const step = index !== null ? steps[index] : null
  return {
    active: step !== null,
    start: () => go(0),
    modelPath: doctor && base ? base + 'documents&vue=3d' : null,
    bar:
      step && index !== null ? (
        <div className="trial-guide">
          <div>
            <b>
              <Sparkles size={16} />
              Visite {index + 1}/{steps.length} <span>·</span> {step[1]}
            </b>
            <p>{step[2]}</p>
          </div>
          <div>
            <button
              className="icon-btn"
              disabled={!index}
              aria-label="Étape précédente"
              onClick={() => go(index - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button className="btn sm" onClick={() => go(index + 1)}>
              {index === steps.length - 1 ? (
                <>
                  Terminer <Check size={16} />
                </>
              ) : (
                <>
                  Suite <ChevronRight size={16} />
                </>
              )}
            </button>
            <button className="icon-btn" aria-label="Arrêter la visite" onClick={() => show(null)}>
              <X size={18} />
            </button>
          </div>
        </div>
      ) : null,
  }
}
export type Walkthrough = ReturnType<typeof useWalkthrough>
export function TourStart({ tour }: { tour: Walkthrough }) {
  return (
    <div className="tour-begin">
      <div>
        <CirclePlay size={26} />
        <div>
          <h2>Premiers pas au cabinet</h2>
          <p>Laissez-vous guider de l’accueil au bilan de la journée.</p>
        </div>
      </div>
      <div>
        {tour.modelPath && (
          <Link className="btn sm light" to={tour.modelPath}>
            <Box size={16} />
            Voir en 3D
          </Link>
        )}
        <button className="btn sm" onClick={tour.start}>
          Commencer la visite <ArrowRight size={16} />
        </button>
      </div>
    </div>
  )
}
