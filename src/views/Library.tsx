import { useMemo, useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { LIBRARY, libLineId, openingById, ROUTE, treeOf } from '../lib/library'
import { countOf, nodeAt, type Opening } from '../lib/tree'
import { useStore } from '../lib/store'
import { fig } from '../lib/notation'
import { MiniBoard } from '../components/MiniBoard'

type Filter = 'all' | 'w' | 'b'

const FREQ = { 3: 'Muy común a tu nivel', 2: 'Común', 1: 'De vez en cuando' } as const

const GROUPS: { title: string; side: 'w' | 'b'; family: 'e4' | 'd4' }[] = [
  { title: 'Con blancas: 1.e4', side: 'w', family: 'e4' },
  { title: 'Con blancas: 1.d4', side: 'w', family: 'd4' },
  { title: 'Con negras contra 1.e4', side: 'b', family: 'e4' },
  { title: 'Con negras contra 1.d4', side: 'b', family: 'd4' },
]

/** «e4 e5 Nf3» → «1.e4 e5 2.♘f3». */
const numbered = (moves: string) =>
  moves
    .split(' ')
    .map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}.${fig(m)}` : fig(m)))
    .join(' ')

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

export function Library({ onBack, onOpen }: { onBack: () => void; onOpen: (id: string) => void }) {
  const s = useStore()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const q = norm(query.trim())
    return LIBRARY.filter(
      (o) =>
        (filter === 'all' || o.side === filter) &&
        (!q || norm(`${o.name} ${o.summary} ${o.lines.map((l) => l.name).join(' ')}`).includes(q)),
    )
  }, [filter, query])

  const added = (o: Opening) => o.lines.filter((l) => s.cards[libLineId(o, l.name)]).length

  return (
    <div className="page narrow">
      <header className="page-head">
        <button className="btn ghost back" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Volver
        </button>
        <p className="eyebrow">Aperturas</p>
        <h1>Biblioteca</h1>
        <p className="muted">
          Las aperturas que más vas a ver entre 700 y 1500 de Elo. Cada una con sus variantes, cómo contestar lo que te juegan
          y las trampas típicas. Todas las jugadas están revisadas con Stockfish.
        </p>
      </header>

      <section className="card stack">
        <h3>Por dónde empezar</h3>
        <ol className="route">
          {ROUTE.map((r) => (
            <li key={r.title}>
              <strong>{r.title}</strong>
              <span className="muted">{r.text}</span>
              <span className="route-links">
                {r.ids.map((id) => (
                  <button key={id} className="chip-btn" onClick={() => onOpen(id)}>
                    {openingById(id)?.name}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ol>
        <p className="fine">
          No hace falta saberlo todo: con una apertura con blancas, una defensa contra 1.e4 y otra contra 1.d4, y sabiendo
          castigar las trampas, se llega a 1500.
        </p>
      </section>

      <div className="lib-tools">
        <div className="segmented" role="radiogroup" aria-label="Bando">
          {(
            [
              ['all', 'Todas'],
              ['w', 'Blancas'],
              ['b', 'Negras'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="radio" aria-checked={filter === k} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
        <label className="lib-search">
          <Search size={18} strokeWidth={1.5} aria-hidden />
          <input
            id="lib-search"
            className="input"
            type="search"
            placeholder="Buscar: Siciliana, Stafford, mate…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {GROUPS.map((g) => {
        const ops = shown.filter((o) => o.side === g.side && o.family === g.family)
        if (!ops.length) return null
        return (
          <section key={g.title} className="stack">
            <h2 className="section-title">{g.title}</h2>
            <ul className="lib-grid">
              {ops.map((o) => {
                const c = countOf(o)
                const n = added(o)
                return (
                  <li key={o.id}>
                    <button className="card lib-card" onClick={() => onOpen(o.id)}>
                      <MiniBoard fen={nodeAt(treeOf(o), o.start)!.fen} flip={o.side === 'b'} />
                      <span className="lib-main">
                        <strong>{o.name}</strong>
                        <span className="lib-moves">{numbered(o.start)}</span>
                        <span className={`freq f${o.freq}`}>{FREQ[o.freq]}</span>
                        <span className="muted lib-count">
                          {c.lines} {c.lines === 1 ? 'línea' : 'líneas'}
                          {c.traps ? ` · ${c.traps} ${c.traps === 1 ? 'trampa' : 'trampas'}` : ''}
                          {n ? ` · ${n} en tu repaso` : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {!shown.length && <p className="muted empty">Nada con «{query}». Prueba con otro nombre.</p>}
      <p className="fine">La frecuencia a tu nivel es una estimación a partir de partidas online de 700 a 1500.</p>
    </div>
  )
}
