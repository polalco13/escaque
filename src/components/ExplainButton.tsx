import { useEffect, useRef, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { useSync } from '../lib/cloud'
import { Engine } from '../lib/engine'
import { engineFacts, ExplainError, fetchExplanation, type Explanation } from '../lib/explain'
import { RevealParent } from './Reveal'

type Props = { fenBefore: string; uci: string; userColor: 'w' | 'b' }

/** «¿Por qué?»: Stockfish calcula las líneas y Claude las explica en palabras. */
export function ExplainButton({ fenBefore, uci, userColor }: Props) {
  const sync = useSync()
  const [state, setState] = useState<
    { s: 'idle' } | { s: 'loading' } | { s: 'done'; e: Explanation } | { s: 'error'; msg: string }
  >({ s: 'idle' })
  const engine = useRef<Engine | null>(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      engine.current?.terminate()
    }
  }, [])

  const run = async () => {
    if (!sync.code) return
    setState({ s: 'loading' })
    try {
      engine.current ??= new Engine()
      const facts = await engineFacts(engine.current, fenBefore, uci, userColor)
      const e = await fetchExplanation(sync.code, facts, uci)
      if (alive.current) setState({ s: 'done', e })
    } catch (err) {
      if (alive.current)
        setState({
          s: 'error',
          msg: err instanceof ExplainError ? err.message : 'No se ha podido conectar. Prueba en un momento.',
        })
    }
  }

  if (!sync.code)
    return (
      <p className="fine">
        Para que te expliquemos tus errores con IA, activa «Tu progreso en la nube» en Inicio.
      </p>
    )

  if (state.s === 'done')
    return (
      <div className="explain">
        <RevealParent />
        <p className="explain-title">
          <Sparkles size={16} strokeWidth={1.5} /> Por qué
        </p>
        <p>{state.e.explicacion}</p>
        <p className="explain-rule">
          <strong>Para recordar:</strong> {state.e.regla}
        </p>
      </div>
    )

  return (
    <>
      <button className="btn" onClick={run} disabled={state.s === 'loading'}>
        {state.s === 'loading' ? (
          <Loader2 size={18} strokeWidth={1.5} className="spin" />
        ) : (
          <Sparkles size={18} strokeWidth={1.5} />
        )}{' '}
        {state.s === 'loading' ? 'Pensando…' : '¿Por qué?'}
      </button>
      {state.s === 'error' && <p className="error">{state.msg}</p>}
    </>
  )
}
