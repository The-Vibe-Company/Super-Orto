import { useState, Suspense } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Building2, FileSpreadsheet, UsersRound, X } from 'lucide-react'
import { Avatar, Working } from '../components/Controls'
import { useWorkspace } from './context'
import { ExampleButton } from './examples'
import { PatientImport } from './screens'

export function FirstDay() {
  const { identity, clinic } = useWorkspace()
  const navigate = useNavigate()
  const [importing, show] = useState(false)
  const [closed, hide] = useState(false)
  if (closed) return null
  return (
    <div className="first-day">
      <section className="panel test-day">
        <div className="sample-faces" aria-hidden="true">
          {[7, 5, 6, 12].map((i) => (
            <Avatar key={i} name="" portrait={i} size={44} />
          ))}
          <span>+12</span>
        </div>
        <h2>
          Une journée <em>pour essayer.</em>
        </h2>
        <p>
          Parcourez 16 dossiers fictifs, avec leurs rendez-vous, leurs photos et leurs devis. Vous
          pourrez les retirer à tout moment.
        </p>
        <div>
          <ExampleButton primary />
        </div>
      </section>
      <section className="panel setup-day">
        <div className="section-title">
          <h2>Premiers pas</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Masquer les premiers pas"
            onClick={() => hide(true)}
          >
            <X size={15} />
          </button>
        </div>
        <Link to="/app/parametres?onglet=cabinet">
          <span className="stat-symbol blue">
            <Building2 size={18} />
          </span>
          <span>
            <b>Configurer mon cabinet</b>
            <small>
              {clinic.settings.chairs} fauteuil{clinic.settings.chairs > 1 ? 's' : ''} · Horaires et
              pauses
            </small>
          </span>
          <ArrowUpRight size={16} />
        </Link>
        <button type="button" onClick={() => show(true)}>
          <span className="stat-symbol mint">
            <FileSpreadsheet size={18} />
          </span>
          <span>
            <b>Importer des dossiers fictifs</b>
            <small>Fichier CSV et modèle à télécharger</small>
          </span>
          <ArrowUpRight size={16} />
        </button>
        {!identity.user.demoUntil && (
          <Link to="/app/parametres?onglet=equipe">
            <span className="stat-symbol lilac">
              <UsersRound size={18} />
            </span>
            <span>
              <b>Inviter mon équipe</b>
              <small>Praticiens et assistants</small>
            </span>
            <ArrowUpRight size={16} />
          </Link>
        )}
      </section>
      {importing && (
        <Suspense fallback={<Working />}>
          <PatientImport onClose={() => show(false)} onSuccess={() => navigate('/app/patients')} />
        </Suspense>
      )}
    </div>
  )
}
