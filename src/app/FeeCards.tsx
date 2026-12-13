import { useState } from 'react'
import { Archive, ArchiveRestore, ArrowUpRight, Layers3, PencilLine, Search } from 'lucide-react'
import { euros, totalPrice, type FeePlan, type QuoteTemplate } from '../../shared/finance'
import { plain } from '../../shared/models'
import { ErrorBox, Working } from '../components/Controls'
import { useAction, useResource, useWorkspace, useWrite } from './context'
import { toast } from 'sonner'

const samples: FeePlan[] = [
  {
    title: 'Parcours aligneurs',
    items: [
      { label: 'Bilan initial', qty: 1, price: 15000 },
      { label: 'Série d’aligneurs', qty: 1, price: 75000 },
      { label: 'Séance de suivi', qty: 3, price: 5000 },
    ],
    deposit: 15000,
    count: 6,
    gap: 1,
    comment: '',
  },
  {
    title: 'Appareil multi-attaches',
    items: [
      { label: 'Mise en place', qty: 1, price: 40000 },
      { label: 'Séance de contrôle', qty: 4, price: 7500 },
    ],
    deposit: 0,
    count: 4,
    gap: 1,
    comment: '',
  },
  {
    title: 'Bilan initial',
    items: [
      { label: 'Consultation', qty: 1, price: 4000 },
      { label: 'Dossier de bilan', qty: 1, price: 8000 },
    ],
    deposit: 0,
    count: 1,
    gap: 1,
    comment: '',
  },
  {
    title: 'Contention et suivi',
    items: [
      { label: 'Contention', qty: 1, price: 18000 },
      { label: 'Contrôle', qty: 2, price: 3500 },
    ],
    deposit: 0,
    count: 2,
    gap: 3,
    comment: '',
  },
]
function cardTheme(plan: FeePlan) {
  const search = plain(plan.title + ' ' + plan.items.map((i) => i.label).join(' '))
  return search.includes('aligneur')
    ? 'aligners'
    : search.includes('attache')
      ? 'brackets'
      : search.includes('bilan')
        ? 'checkup'
        : 'follow'
}
export function FeeCards({
  onUse,
  onEdit,
}: {
  onUse: (plan: FeePlan) => void
  onEdit?: (plan: FeePlan, entry?: QuoteTemplate) => void
}) {
  const { clinic } = useWorkspace()
  const owner = clinic.role === 'owner' && !!onEdit
  const [search, find] = useState('')
  const [archived, showArchived] = useState(false)
  const { data = [], error, isPending } = useResource<QuoteTemplate[]>('/quote-templates')
  const { run, busy, error: notice } = useAction()
  const write = useWrite()
  function archive(t: QuoteTemplate) {
    void run(async () => {
      await write('/quote-templates/' + t.id, 'PATCH', { version: t.version, archived: !t.archived })
      toast.success(t.archived ? 'Modèle restauré' : 'Modèle archivé')
    })
  }
  const matches = (s: FeePlan) =>
    plain(s.title + ' ' + s.items.map((i) => i.label).join(' ')).includes(plain(search.trim()))
  const active = data.filter((t) => t.archived === archived && matches(t.spec))
  const starters = archived ? [] : samples.filter(matches)
  function card(s: FeePlan, entry?: QuoteTemplate) {
    const total = totalPrice(s.items)
    const n = s.count + Number(s.deposit > 0)
    return (
      <article className="fee-card" key={entry?.id || s.title}>
        <div className={'fee-cover ' + cardTheme(s)}>
          <span>{entry ? (entry.archived ? 'Archivé' : 'Cabinet') : 'Exemple'}</span>
          <b>{euros(total)}</b>
        </div>
        <div className="fee-copy">
          <h3>{s.title}</h3>
          <p>
            {n} versement{n > 1 ? 's' : ''}
            {s.deposit > 0
              ? ' dont ' + euros(s.deposit) + ' d’acompte'
              : n > 1
                ? ' · ' + (s.gap === 1 ? 'mensuels' : 'tous les ' + s.gap + ' mois')
                : ''}
          </p>
          <div className="fee-breakdown">
            {s.items.map((i, k) => (
              <div key={k}>
                <span>
                  {i.qty} × {i.label}
                </span>
                <b>{euros(i.qty * i.price)}</b>
              </div>
            ))}
          </div>
          {s.comment && (
            <details>
              <summary>Précisions pour le patient</summary>
              <p>{s.comment}</p>
            </details>
          )}
          <div className="fee-actions">
            {!entry?.archived && (
              <button type="button" className="btn sm light" onClick={() => onUse(s)}>
                {onEdit ? 'Créer un devis' : 'Appliquer'}
                <ArrowUpRight size={15} />
              </button>
            )}
            {owner && !entry?.archived && (
              <button
                className="icon-btn"
                type="button"
                aria-label={(entry ? 'Modifier ' : 'Personnaliser ') + s.title}
                title={entry ? 'Modifier' : 'Personnaliser'}
                onClick={() => onEdit(s, entry)}
              >
                <PencilLine size={16} />
              </button>
            )}
            {owner &&
              entry &&
              (entry.archived ? (
                <button
                  type="button"
                  className="btn light sm"
                  disabled={busy}
                  onClick={() => archive(entry)}
                >
                  <ArchiveRestore size={15} />
                  Restaurer
                </button>
              ) : (
                <button
                  className="icon-btn"
                  type="button"
                  disabled={busy}
                  onClick={() => archive(entry)}
                  aria-label={'Archiver ' + s.title}
                  title="Archiver"
                >
                  <Archive size={16} />
                </button>
              ))}
          </div>
        </div>
      </article>
    )
  }
  if (isPending) return <Working />
  if (error) return <ErrorBox error={error} />
  return (
    <div className="fee-browser">
      <div className="fee-tools">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="Rechercher un modèle de devis"
            type="search"
            value={search}
            onChange={(e) => find(e.target.value)}
            placeholder="Modèle ou prestation…"
          />
        </label>
        {owner && (archived || data.some((t) => t.archived)) && (
          <button type="button" className="btn light sm" onClick={() => showArchived(!archived)}>
            {archived ? <Layers3 size={15} /> : <Archive size={15} />}
            {archived ? 'Modèles actifs' : 'Archives'}
          </button>
        )}
      </div>
      {notice && <ErrorBox error={notice} />}
      {active.length > 0 && <div className="fee-cards">{active.map((t) => card(t.spec, t))}</div>}
      {starters.length > 0 && (
        <>
          <p className="hint">
            Les montants des exemples sont fictifs.
            {owner ? ' Utilisez le crayon pour créer votre propre version.' : ''}
          </p>
          <div className="fee-cards">{starters.map((t) => card(t))}</div>
        </>
      )}
      {!starters.length && !active.length && (
        <p className="hint">
          {archived ? 'Aucun modèle archivé pour cette recherche.' : 'Aucun modèle trouvé.'}
        </p>
      )}
    </div>
  )
}
