import { useEffect, useState } from 'react'
import { Lightbulb, Loader2 } from 'lucide-react'
import { Engine } from '../lib/engine'
import { explainWithEngine, type Explanation } from '../lib/explain'
import { fig } from '../lib/notation'
import { termsIn } from '../lib/learn'
import { RevealParent } from './Reveal'

type Props = {
  fenBefore: string
  uci: string
  userColor: 'w' | 'b'
  bestUci?: string | null
  /** En un puzzle que aún puedes reintentar: no decir cuál era la jugada buena. */
  hideBest?: boolean
}

/** Tiempo máximo de cada búsqueda, contado desde que empieza (no desde que se pidió). */
const SEARCH_TIMEOUT_MS = 15_000
const MAX_ATTEMPTS = 2

// Un solo Stockfish para todas las explicaciones (se crea al primer uso), caché por jugada,
// una sola búsqueda en curso por jugada y cuántos componentes esperan cada una.
let shared: Engine | null = null
const cache = new Map<string, Explanation | null>()
const inFlight = new Map<string, Promise<void>>()
const wanted = new Map<string, number>()
const attempts = new Map<string, number>()

function compute(key: string, p: Props): Promise<void> {
  const running = inFlight.get(key)
  if (running) return running
  shared ??= new Engine()
  const engine = shared
  const stale = () => (wanted.get(key) ?? 0) === 0
  const job = explainWithEngine(engine, p.fenBefore, p.uci, p.userColor, stale, p.bestUci, SEARCH_TIMEOUT_MS, p.hideBest)
    .then((e) => {
      if (e !== undefined) cache.set(key, e)
    })
    .catch(() => {
      // Motor colgado o roto: lo cerramos avisando a las demás búsquedas pendientes (que reintentarán con otro).
      if (shared === engine) shared = null
      engine.terminate({ fail: true })
      const n = (attempts.get(key) ?? 0) + 1
      attempts.set(key, n)
      if (n >= MAX_ATTEMPTS) cache.set(key, null) // no insistimos más con esta jugada
    })
    .finally(() => inFlight.delete(key))
  inFlight.set(key, job)
  return job
}

/** Por qué una jugada es un error, calculado con Stockfish en tu dispositivo (sin IA ni conexión). */
export function Explain(props: Props) {
  const key = `${props.fenBefore}|${props.uci}|${props.bestUci ?? ''}|${props.hideBest ? 'h' : ''}`
  const [, rerender] = useState(0)

  useEffect(() => {
    if (cache.has(key)) return
    let alive = true
    wanted.set(key, (wanted.get(key) ?? 0) + 1)
    const go = () =>
      compute(key, props).then(() => {
        if (!alive) return
        // Cancelada justo antes de que llegaras, o fallida con intentos por delante: se vuelve a lanzar.
        if (!cache.has(key)) go()
        else rerender((n) => n + 1)
      })
    go()
    return () => {
      alive = false
      wanted.set(key, (wanted.get(key) ?? 1) - 1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (!cache.has(key))
    return (
      <p className="fine explain-loading">
        <Loader2 size={14} strokeWidth={1.5} className="spin" /> Buscando por qué…
      </p>
    )
  const e = cache.get(key)
  if (!e) return null

  return (
    <div className="explain">
      <RevealParent />
      <p className="explain-title">
        <Lightbulb size={16} strokeWidth={1.5} /> Por qué
      </p>
      <p>{fig(e.text)}</p>
      <p className="explain-rule">
        <strong>Para recordar:</strong> {e.rule}
      </p>
      <Terms text={`${e.text} ${e.rule}`} />
    </div>
  )
}

/** Palabras del glosario que salen en el texto: al tocarlas, su definición. */
export function Terms({ text }: { text: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const terms = termsIn(text)
  if (!terms.length) return null
  const def = terms.find((t) => t.id === open)
  return (
    <>
      <div className="terms">
        {terms.map((t) => (
          <button
            key={t.id}
            className="term-chip"
            aria-expanded={open === t.id}
            onClick={() => setOpen(open === t.id ? null : t.id)}
          >
            ¿{t.word.toLowerCase()}?
          </button>
        ))}
      </div>
      {def && <p className="term-def">{def.def}</p>}
    </>
  )
}
