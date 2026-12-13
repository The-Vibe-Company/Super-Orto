import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, Command, Search, X } from 'lucide-react'
import type { Child } from '../../shared/relay'
const patients = [
  ['Jade Martin', 'Aligneurs', 'Camille Martin', '8 / 14', 'blue'],
  ['Lina Dupuis', 'Contention', 'Pierre Dupuis', '2 / 3', 'mint'],
  ['Zoé Martin', 'Multi-attaches', 'Camille Martin', '3 / 6', 'lilac'],
  ['Anna Dumont', 'Bilan initial', 'Hélène Dumont', '1 / 1', 'apricot'],
]
export function SearchDemo({ step, open }: { step: number; open: (child: Child) => void }) {
  const [query, setQuery] = useState('Martin')
  const [active, setActive] = useState<string[] | undefined>()
  const results = patients.filter((p) =>
    (p[0] + ' ' + p[2]).toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()),
  )
  return (
    <div className="demo-search">
      <div className="search-art" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} style={{ width: 340 + i * 62, height: 340 + i * 62 }} />
        ))}
      </div>
      <div className="search-sample">
        {active ? (
          <div className="sample-detail">
            <button type="button" className="link" onClick={() => setActive(undefined)}>
              <ArrowLeft size={15} />
              Résultats
            </button>
            <div className={'show-avatar ' + active[4]}>{active[0].split(' ').map((t) => t[0])}</div>
            <h3>{active[0]}</h3>
            <p>
              {active[1]} · {active === patients[0] ? step + ' / 14' : active[3]}
            </p>
            <small>Responsable</small>
            <strong>{active[2]}</strong>
            {(active === patients[0] || active === patients[2]) && (
              <a
                className="sample-family"
                href="#famille"
                onClick={() => open(active === patients[0] ? 0 : 1)}
              >
                Voir côté famille <ArrowUpRight size={15} />
              </a>
            )}
          </div>
        ) : (
          <>
            <div className="sample-input">
              <Search size={20} />
              <input
                id="name-demo"
                type="text"
                value={query}
                placeholder="Chercher un exemple"
                aria-label="Rechercher un patient fictif"
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setActive(results[0])
                }}
              />
              {query ? (
                <button aria-label="Effacer le nom" onClick={() => setQuery('')}>
                  <X size={16} />
                </button>
              ) : (
                <kbd>
                  <Command size={12} />K
                </kbd>
              )}
            </div>
            <div className="sample-list">
              <span>
                {results.length} dossier{results.length > 1 ? 's' : ''} · Exemple
              </span>
              {results.map((p) => (
                <button key={p[0]} onClick={() => setActive(p)}>
                  <span className={'show-avatar ' + p[4]}>{p[0].split(' ').map((t) => t[0])}</span>
                  <span>
                    <b>{p[0]}</b>
                    <small>{p[1]}</small>
                  </span>
                  <ArrowUpRight size={17} />
                </button>
              ))}
              {!results.length && <p>Essayez « Martin » ou « Dupuis ».</p>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
