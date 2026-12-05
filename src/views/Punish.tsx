import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, Lightbulb, RotateCcw, X } from 'lucide-react'
import { Board } from '../components/Board'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import { punishPositions, type Punish as Item } from '../lib/insights'
import { judge, moveLabel, type TreeNode } from '../lib/tree'
import { fig } from '../lib/notation'
import { play as sound } from '../lib/sound'
import { addXp, XP } from '../lib/xp'

const ROUND = 10
const GOOD = 'rgba(127,194,138,.9)'

function shuffle<T>(xs: T[]) {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// La tanda en curso sobrevive a ir al explorador y volver (la vista se desmonta por el camino).
// Una tanda guardada por cada lista (toda la biblioteca o una sola apertura), para que no se pisen.
type Saved = { round: Item[]; i: number; results: boolean[] }
const saved = new Map<string, Saved>()

/** Puzzles de la biblioteca: el rival acaba de cometer un error típico de apertura y tú lo castigas. */
export function Punish({
  onBack,
  onOpen,
  only,
  onDone,
}: {
  onBack: () => void
  /** Sin él, no se ofrece ir al explorador (p. ej. dentro de una sesión de estudio). */
  onOpen?: (id: string, at: string, as: 'w' | 'b') => void
  /** Solo las posiciones de esta apertura. */
  only?: string
  /** Al terminar la tanda. */
  onDone?: () => void
}) {
  const key = only ?? ''
  const all = useMemo(() => punishPositions().filter((p) => !only || p.op.id === only), [only])
  const [start] = useState(() => {
    const s = saved.get(key)
    return s && s.i < s.round.length ? s : null
  })
  const [round, setRound] = useState(() => start?.round ?? shuffle(all).slice(0, ROUND))
  const [i, setI] = useState(start?.i ?? 0)
  const [results, setResults] = useState<boolean[]>(start?.results ?? [])
  useEffect(() => {
    saved.set(key, { round, i, results })
  }, [key, round, i, results])
  const [state, setState] = useState<'ask' | 'wrong' | 'solved'>('ask')
  const [hint, setHint] = useState(false)
  const [played, setPlayed] = useState<TreeNode | null>(null)
  const item: Item | undefined = round[i]
  const finished = !item
  useEffect(() => {
    if (finished) onDone?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  const restart = () => {
    setRound(shuffle(all).slice(0, ROUND))
    setI(0)
    setResults([])
    setState('ask')
    setHint(false)
  }

  if (!item) {
    const ok = results.filter(Boolean).length
    return (
      <div className="page narrow center">
        <Focus title="Castiga el error" onBack={onBack} />
        <p className="eyebrow">Tanda terminada</p>
        <p className="hero-number">
          {ok}/{results.length}
        </p>
        <h1>{ok === results.length ? 'Ni un error sin castigo' : ok >= results.length / 2 ? 'Buen ojo' : 'A repasar las trampas'}</h1>
        <p className="muted">
          {all.length > ROUND
            ? `Cada posición sale de una trampa o un error típico de la biblioteca. Hay ${all.length} distintas: cada tanda coge ${ROUND} al azar.`
            : 'Cada posición sale de una trampa o un error típico de esta apertura.'}
        </p>
        <button className="btn primary big" onClick={restart}>
          <RotateCcw size={20} strokeWidth={1.5} /> Otra tanda
        </button>
        <button className="btn ghost" onClick={onBack}>
          {only ? 'Volver' : 'Volver a la biblioteca'}
        </button>
      </div>
    )
  }

  const onMove = (from: string, to: string) => {
    if (state === 'solved' || from === to) return false
    const v = judge(item.node, from, to)
    if (v.kind === 'good') {
      if (state === 'ask' && !hint) addXp(XP.openingPerfect)
      if (state === 'ask') setResults((r) => [...r, !hint])
      setPlayed(v.node)
      setState('solved')
      return true
    }
    if (state === 'ask') setResults((r) => [...r, false])
    setState('wrong')
    sound('bad')
    return false
  }

  const next = () => {
    setI((n) => n + 1)
    setState('ask')
    setHint(false)
  }
  // Tras acertar, se ve la posición con la jugada hecha; antes, la del error del rival.
  const shown = state === 'solved' && played ? played : item.node
  // La idea de la línea resume la trampa entera: muchas jugadas de trampa no llevan comentario propio.
  const line = item.op.lines[(played ?? item.answers[0]).lines[0]]

  return (
    <div className="play">
      <Focus title="Castiga el error" onBack={onBack} />
      <div className="play-board">
        <div className="test-progress">
          <span>
            {i + 1} de {round.length} · {results.filter(Boolean).length} aciertos
          </span>
        </div>
        <Board
          key={`${i}-${state === 'solved'}`}
          fen={shown.fen}
          orientation={item.color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={state !== 'solved'}
          lastMove={[shown.from, shown.to]}
          arrows={(state === 'wrong' || hint) && state !== 'solved' ? item.answers.map((a) => ({ startSquare: a.from, endSquare: a.to, color: GOOD })) : []}
        />
      </div>
      <aside className="play-side card">
        <p className="eyebrow">{item.op.name}</p>
        <h2 className="puzzle-prompt">
          {state === 'solved' ? (
            <span className="result-title win">
              <Check size={26} strokeWidth={1.5} /> Castigado
            </span>
          ) : (
            <>El rival acaba de jugar {fig(moveLabel(item.node))}. ¿Cómo lo castigas?</>
          )}
        </h2>
        <p className="muted">Juegas con {item.color === 'w' ? 'blancas' : 'negras'}.</p>
        {state === 'wrong' && (
          <p className="error">
            <RevealParent />
            <X size={16} strokeWidth={1.5} /> No es esa. La flecha verde marca la buena: juégala para seguir.
          </p>
        )}
        {state !== 'ask' && item.node.note && (
          <p className="lesson note-bad">
            <strong>{fig(moveLabel(item.node))}</strong> {fig(item.node.note)}
          </p>
        )}
        {state === 'solved' && (
          <>
            {played?.note && (
              <p className="lesson">
                <strong>{fig(moveLabel(played))}</strong> {fig(played.note)}
              </p>
            )}
            {line && (
              <p className="lesson">
                <strong>{fig(line.name)}.</strong> {fig(line.idea)}
              </p>
            )}
            <button className="btn primary" onClick={next}>
              Siguiente <ArrowRight size={18} strokeWidth={1.5} />
            </button>
            {onOpen && (
              <button
                className="btn ghost"
                onClick={() => {
                  // Al volver, se sigue por la siguiente: esta ya está contada.
                  saved.set(key, { round, i: i + 1, results })
                  onOpen(item.op.id, item.node.id, item.color)
                }}
              >
                Ver la línea en el explorador
              </button>
            )}
          </>
        )}
        {state === 'ask' && !hint && (
          <button className="btn ghost" onClick={() => setHint(true)}>
            <Lightbulb size={18} strokeWidth={1.5} /> Pista (no cuenta como acierto)
          </button>
        )}
        <button className="btn ghost" onClick={onBack}>
          Salir
        </button>
      </aside>
    </div>
  )
}
