import { useState } from 'react'
import { Database, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Confirm } from '../components/Controls'
import { useWorkspace, useWrite } from './context'

export function ExampleButton({ primary = false }: { primary?: boolean }) {
  const [dialog, setDialog] = useState(false)
  const { patients, clinic } = useWorkspace()
  const write = useWrite()
  const has = patients.some((p) => p.isExample)
  if (clinic.role !== 'owner') return null
  return (
    <>
      <button className={'btn' + (primary ? '' : ' light')} onClick={() => setDialog(true)}>
        {has ? <Database size={16} /> : <Sparkles size={16} />}
        {has ? 'Retirer les exemples' : 'Charger les exemples'}
      </button>
      {dialog && (
        <Confirm
          title={has ? 'Retirer les exemples ?' : 'Explorer un cabinet fictif'}
          label={has ? 'Retirer les exemples' : 'Charger 16 patients'}
          danger={has}
          onClose={() => setDialog(false)}
          onConfirm={async () => {
            await write('/examples', has ? 'DELETE' : 'POST')
            toast.success(has ? 'Exemples retirés' : 'Votre cabinet de démonstration est prêt')
          }}
        >
          {has
            ? 'Les lots et les dossiers d’exemple ainsi que toutes les informations que vous y avez ajoutées seront supprimés. Les autres patients seront conservés. Les journées de caisse touchées seront rouvertes.'
            : 'Ajoutez 16 dossiers fictifs, un planning, des tâches, des photos, des devis, des commandes et du stock pour tester une journée au cabinet. Les journées déjà planifiées sont préservées. Vous pourrez retirer les exemples dans les paramètres.'}
        </Confirm>
      )}
    </>
  )
}
