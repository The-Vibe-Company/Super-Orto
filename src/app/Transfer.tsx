import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Upload, ArrowUpRight } from 'lucide-react'
import { toast } from 'sonner'
import { today } from '../../shared/dates'
import { Confirm } from '../components/Controls'
import {
  profileColumns,
  parseSheet,
  reviewSheet,
  sampleCsv,
  exportProfiles,
  type ExportProfile,
} from '../lib/csv'
import { useWorkspace, useWrite } from './context'
import { ImportWizard, saveCsv } from './ImportWizard'

export function PatientImport({
  onClose,
  onSuccess,
  fromHub = false,
}: {
  onClose: () => void
  onSuccess: () => void
  fromHub?: boolean
}) {
  const { patients } = useWorkspace()
  const write = useWrite()
  return (
    <ImportWizard
      title="Importer une patientèle"
      entry="dossier"
      scope="patients"
      labels={profileColumns}
      parse={parseSheet}
      template={sampleCsv}
      review={(sheet) => reviewSheet(sheet, patients).items}
      required={(mapping) =>
        mapping.includes('lastName') && mapping.includes('firstName')
          ? ''
          : 'Associez au moins les colonnes Nom et Prénom pour continuer.'
      }
      instructions="Seuls le nom et le prénom sont indispensables. Gardez une référence unique de l’ancien logiciel pour rattacher l’historique. Dates acceptées au format 15/06/2012 ou 2012-06-15. Les contrôles sont effectués sur cet appareil."
      notice="Les dossiers reçoivent un nouveau numéro et conservent leur ancienne référence si elle est renseignée. Les dossiers existants, y compris les archives, ne sont jamais remplacés."
      onClose={onClose}
      extra={
        !fromHub && (
          <Link className="link inline-icon csv-assistant" to="/app/reprise" onClick={onClose}>
            Ouvrir l’assistant de reprise <ArrowUpRight size={15} />
          </Link>
        )
      }
      commit={async (rows) => {
        const result = await write<{ count: number }>('/transfer/import', 'POST', {
          demoOnly: true,
          profiles: rows.map((r) => r.profile),
          references: rows.map((r) => r.sourceRef),
        })
        toast.success(result.count === 1 ? 'Un dossier importé' : result.count + ' dossiers importés')
        onSuccess()
      }}
    />
  )
}
export function Transfer({ ids, onSuccess }: { ids: string[]; onSuccess: () => void }) {
  const [dialog, setDialog] = useState('')
  const { clinic } = useWorkspace()
  const write = useWrite()
  if (clinic.role !== 'owner') return null
  return (
    <>
      <button className="btn light" onClick={() => setDialog('import')}>
        <Upload size={16} />
        Importer
      </button>
      {ids.length > 0 && (
        <button className="btn light" onClick={() => setDialog('export')}>
          <Download size={16} />
          Exporter
        </button>
      )}
      {dialog === 'import' && <PatientImport onClose={() => setDialog('')} onSuccess={onSuccess} />}
      {dialog === 'export' && (
        <Confirm
          title="Exporter la sélection ?"
          label="Télécharger le CSV"
          onClose={() => setDialog('')}
          onConfirm={async () => {
            const rows = await write<ExportProfile[]>('/transfer/export', 'POST', { ids })
            saveCsv(exportProfiles(rows), 'patients-' + today())
            toast.success('Export prêt')
          }}
        >
          Le fichier contiendra les coordonnées et le suivi de {ids.length} dossier
          {ids.length === 1 ? '' : 's'} selon vos filtres, toutes pages confondues. Les notes de séance
          et les pièces jointes sont exclues.
        </Confirm>
      )}
    </>
  )
}
