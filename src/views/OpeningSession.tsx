import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, Lightbulb, Swords, Target } from 'lucide-react'
import { Board } from '../components/Board'
import { Focus } from '../components/Focus'
import { DrillSession, type Item } from './Openings'
import { Practice } from './OpeningPractice'
import { Punish } from './Punish'
import { punishPositions } from '../lib/insights'
import { sessionLines, treeOf } from '../lib/library'
import { nodeAt, type Opening } from '../lib/tree'
import { useStore } from '../lib/store'
import { fig } from '../lib/notation'

type Step = 'idea' | 'lines' | 'punish' | 'play'

// Lo hecho en cada sesión se recuerda mientras la app esté abierta (ir al explorador y volver no lo borra).
const progress = new Map<string, Step[]>()

/**
 * Una sesión de estudio de una apertura, de principio a fin: las ideas con su posición, las líneas (entran en el
 * repaso espaciado), castigar sus errores típicos y una partida contra el rival de tu nivel.
 */
export function OpeningSession({ op, onExit }: { op: Opening; onExit: () => void }) {
  const s = useStore()
  const [done, setDone] = useState<Step[]>(() => progress.get(op.id) ?? [])
  const [open, setOpen] = useState<Step | null>(null)
  // Las líneas se eligen al empezar ese paso: si las aprendes, la próxima sesión trae otras.
  const [lines, setLines] = useState<Item[]>([])
  const hasPunish = useMemo(() => punishPositions().some((p) => p.op.id === op.id), [op.id])
  const color = op.side

  const finish = (step: Step) =>
    setDone((d) => {
      const next = d.includes(step) ? d : [...d, step]
      progress.set(op.id, next)
      return next
    })
  const close = () => setOpen(null)

  if (open === 'idea') return <IdeaTour op={op} onExit={close} onDone={() => (finish('idea'), close())} />
  if (open === 'lines')
    return <DrillSession items={lines} onClose={close} onFinish={() => (finish('lines'), close())} finishLabel="Volver a la sesión" />
  if (open === 'punish') return <Punish only={op.id} onBack={close} onDone={() => finish('punish')} />
  if (open === 'play') return <Practice op={op} color={color} onExit={close} onDone={() => finish('play')} />

  const learnCount = sessionLines(op, s.cards).filter((i) => i.learn).length
  const steps: { id: Step; icon: typeof Lightbulb; title: string; text: string }[] = [
    { id: 'idea', icon: Lightbulb, title: 'Las ideas', text: `${op.ideas?.length ?? 0} posiciones clave: qué buscas y por qué.` },
    {
      id: 'lines',
      icon: BookOpen,
      title: 'Las líneas',
      text: learnCount
        ? `Aprende ${learnCount} ${learnCount === 1 ? 'línea nueva' : 'líneas nuevas'}: luego vuelven a salir en tu repaso.`
        : 'Ya las has aprendido todas: repasa unas cuantas.',
    },
    ...(hasPunish
      ? [{ id: 'punish' as const, icon: Target, title: 'Castiga sus errores', text: 'Los errores típicos de blancas en esta apertura: encuentra cómo castigarlos.' }]
      : []),
    { id: 'play', icon: Swords, title: 'Una partida', text: 'Contra un rival de tu nivel que a veces se sale del libro. Stockfish juzga lo que juegues fuera de él.' },
  ]
  const next = steps.find((st) => !done.includes(st.id))
  const start = (id: Step) => {
    if (id === 'lines') setLines(sessionLines(op, s.cards))
    setOpen(id)
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <button className="btn ghost back" onClick={onExit}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Volver
        </button>
        <p className="eyebrow">Sesión de estudio · {color === 'w' ? 'con blancas' : 'con negras'}</p>
        <h1>{op.name}</h1>
        <p className="muted">{op.summary}</p>
      </header>
      <ol className="study-steps">
        {steps.map((st, i) => {
          const isDone = done.includes(st.id)
          const Icon = st.icon
          return (
            <li key={st.id}>
              <button className={`card train-card study-step${next?.id === st.id ? ' current' : ''}`} onClick={() => start(st.id)}>
                <span className={`train-icon${isDone ? ' done' : ''}`}>{isDone ? <Check size={22} strokeWidth={1.5} /> : <Icon size={22} strokeWidth={1.5} />}</span>
                <span className="eg-main">
                  <strong>
                    {i + 1}. {st.title}
                  </strong>
                  <span className="muted">{st.text}</span>
                </span>
                <span className="muted study-cta">{isDone ? 'Repetir' : next?.id === st.id ? 'Empezar' : ''}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {!next && (
        <section className="card stack">
          <h3>Sesión completada</h3>
          <p className="muted">
            Las líneas que has aprendido volverán a salir en «Hoy» cuando toque repasarlas. Vuelve a hacer la sesión otro día: traerá
            líneas nuevas mientras te queden.
          </p>
        </section>
      )}
    </div>
  )
}

/** Las ideas de la apertura, una a una, con su posición en el tablero. */
function IdeaTour({ op, onExit, onDone }: { op: Opening; onExit: () => void; onDone: () => void }) {
  const ideas = op.ideas ?? []
  const [i, setI] = useState(0)
  const idea = ideas[i]
  const node = idea && nodeAt(treeOf(op), idea.at)
  if (!idea || !node)
    return (
      <div className="page narrow center">
        <Focus title={`Ideas · ${op.name}`} onBack={onExit} />
        <p className="muted">Esta apertura aún no tiene ideas preparadas.</p>
        <button className="btn primary" onClick={onDone}>
          Seguir
        </button>
      </div>
    )
  const last = i === ideas.length - 1
  return (
    <div className="play">
      <Focus title={`Ideas · ${op.name}`} onBack={onExit} />
      <div className="play-board">
        <div className="test-progress">
          <span>
            {i + 1} de {ideas.length}
          </span>
        </div>
        <Board fen={node.fen} orientation={op.side === 'w' ? 'white' : 'black'} lastMove={node.ply ? [node.from, node.to] : null} />
      </div>
      <aside className="play-side card">
        <p className="eyebrow">{op.name}</p>
        <h2 className="puzzle-prompt">{idea.title}</h2>
        <p>{fig(idea.text)}</p>
        <div className="row">
          {i > 0 && (
            <button className="btn ghost" onClick={() => setI(i - 1)}>
              <ArrowLeft size={18} strokeWidth={1.5} /> Anterior
            </button>
          )}
          <button className="btn primary" onClick={() => (last ? onDone() : setI(i + 1))}>
            {last ? 'Entendido' : 'Siguiente'} <ArrowRight size={18} strokeWidth={1.5} />
          </button>
        </div>
      </aside>
    </div>
  )
}
