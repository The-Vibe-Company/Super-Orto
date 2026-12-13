import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { FeePlan, QuoteTemplate } from '../../shared/finance'
import { useWorkspace } from './context'
import { FeeCards } from './FeeCards'
import { QuoteForm } from './QuoteForm'

export function Fees({ onUse }: { onUse: (s: FeePlan) => void }) {
  const { clinic } = useWorkspace()
  const [editor, setEditor] = useState<{ plan?: FeePlan; template?: QuoteTemplate }>()
  return (
    <div className="fee-catalog">
      <div className="section-title">
        <div>
          <h2>Modèles de devis</h2>
          <p className="hint">Chaque devis garde ses tarifs et son propre échéancier.</p>
        </div>
        {clinic.role === 'owner' && (
          <button className="btn light sm" onClick={() => setEditor({})}>
            <Plus size={16} />
            Nouveau modèle
          </button>
        )}
      </div>
      <FeeCards onUse={onUse} onEdit={(plan, template) => setEditor({ plan, template })} />
      {editor && (
        <QuoteForm
          mode="template"
          initial={editor.plan}
          template={editor.template}
          onClose={() => setEditor(undefined)}
        />
      )}
    </div>
  )
}
