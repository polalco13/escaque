import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Library, Lightbulb, RotateCcw, X } from 'lucide-react'
import { Board } from '../components/Board'
import { play as sound } from '../lib/sound'
import { Focus } from '../components/Focus'
import { RevealParent } from '../components/Reveal'
import {
  DEFAULT_REPERTOIRE,
  lineInfo,
  REPERTOIRES,
  schedule,
  todayQueue,
  chosenLines,
  userPlies,
  type Line,
} from '../lib/openings'
import { update, useStore } from '../lib/store'
import { fig } from '../lib/notation'
import { addXp, XP } from '../lib/xp'

export type Item = { id: string; learn: boolean }

/** Una tanda de líneas: las nuevas se aprenden con pistas y vuelven a salir sin ellas; las demás se repasan. */
export function DrillSession({
  items: start,
  onClose,
  onFinish,
  finishLabel,
}: {
  items: Item[]
  onClose: () => void
  /** Al terminar la tanda (no al salir a medias). Por defecto, `onClose`. */
  onFinish?: () => void
  finishLabel?: string
}) {
  const [session, setSession] = useState({ items: start, i: 0, results: [] as boolean[] })
  const item = session.items[session.i]
  const info = item && lineInfo(item.id)
  if (!item || !info) return <Summary results={session.results} onClose={onFinish ?? onClose} label={finishLabel} />
  return (
    <LineDrill
      key={`${session.i}-${item.id}`}
      line={info.line}
      group={info.group}
      color={info.color}
      learn={item.learn}
      progress={`${session.i + 1} de ${session.items.length}`}
      onExit={onClose}
      onDone={(ok) => {
        let items = session.items
        if (item.learn) {
          // Recién aprendida: vuelve a salir al final, ya sin pistas.
          items = [...items, { id: item.id, learn: false }]
          addXp(XP.openingLearned)
        } else {
          addXp(ok ? XP.openingPerfect : XP.openingFailed)
          update((st) => ({ ...st, cards: { ...st.cards, [item.id]: schedule(st.cards[item.id], ok, Date.now()) } }))
        }
        setSession({ items, i: session.i + 1, results: item.learn ? session.results : [...session.results, ok] })
      }}
    />
  )
}

export function Openings({ onBack, onLibrary }: { onBack: () => void; onLibrary: () => void }) {
  const s = useStore()
  const [choosing, setChoosing] = useState(false)
  const [session, setSession] = useState<Item[] | null>(null)

  const fromLibrary = Object.keys(s.cards).filter((id) => id.startsWith('lib:') && lineInfo(id))
  // Sin repertorio se elige uno; pero si ya repasas líneas de la biblioteca, no se te obliga.
  if ((!s.repertoire.length && !fromLibrary.length) || choosing)
    return <Chooser initial={s.repertoire.length ? s.repertoire : DEFAULT_REPERTOIRE} onDone={() => setChoosing(false)} />

  if (session) return <DrillSession items={session} onClose={() => setSession(null)} />

  const q = todayQueue(s.repertoire, s.cards)
  const known = [...chosenLines(s.repertoire), ...Object.keys(s.cards).filter((id) => id.startsWith('lib:') && lineInfo(id))].filter(
    (id) => s.cards[id],
  )
  const run = (items: Item[]) => setSession(items)
  /** Una línea suelta: si es nueva se aprende; si no, se repasa. */
  const practice = (id: string) => run([{ id, learn: !s.cards[id] }])

  return (
    <div className="page narrow">
      <header className="page-head">
        <button className="btn ghost back" onClick={onBack}>
          <ArrowLeft size={18} strokeWidth={1.5} /> Entrenar
        </button>
        <p className="eyebrow">Aperturas</p>
        <h1>Tu repertorio</h1>
        <p className="muted">
          Repasa las que tocan y aprende todas las que quieras. Lo que aciertas vuelve a salir cada vez más tarde; lo que
          fallas, pronto. Toca cualquier línea para practicarla cuando te apetezca.
        </p>
      </header>

      <button className="card train-card" onClick={onLibrary}>
        <span className="train-icon">
          <Library size={22} strokeWidth={1.5} />
        </span>
        <span className="eg-main">
          <strong>Biblioteca de aperturas</strong>
          <span className="muted">Todas las variantes, cómo contrarrestar lo que te juegan y las trampas más vistas a tu nivel.</span>
        </span>
        <ChevronRight size={20} strokeWidth={1.5} className="muted" />
      </button>

      <section className="card stack">
        <p className="eyebrow">Hoy</p>
        {q.review.length ? (
          <button className="btn primary big" onClick={() => run(q.review.map((id) => ({ id, learn: false })))}>
            <RotateCcw size={20} strokeWidth={1.5} /> Repasar {q.review.length} {q.review.length === 1 ? 'línea' : 'líneas'}
          </button>
        ) : (
          <p className="muted">Nada pendiente de repaso.</p>
        )}
        {q.fresh.length > 0 && (
          <button
            className={`btn ${q.review.length ? '' : 'primary big'}`}
            onClick={() => run(q.fresh.slice(0, 3).map((id) => ({ id, learn: true })))}
          >
            <BookOpen size={20} strokeWidth={1.5} /> Aprender {Math.min(3, q.fresh.length)} nuevas
            <span className="muted">· quedan {q.fresh.length}</span>
          </button>
        )}
        {q.fresh.length > 3 && (
          <button className="btn ghost" onClick={() => run(q.fresh.map((id) => ({ id, learn: true })))}>
            Aprenderlas todas de golpe ({q.fresh.length})
          </button>
        )}
        {known.length > 0 && (
          <button className="btn ghost" onClick={() => run(known.map((id) => ({ id, learn: false })))}>
            Repasar todo lo aprendido ({known.length})
          </button>
        )}
      </section>

      {REPERTOIRES.filter((r) => s.repertoire.includes(r.id)).map((r) => {
        const known = r.lines.filter((l) => s.cards[l.id]).length
        const solid = r.lines.filter((l) => (s.cards[l.id]?.box ?? 0) >= 4).length
        return (
          <section key={r.id} className="card stack">
            <div className="row-between">
              <div>
                <p className="eyebrow">{r.color === 'w' ? 'Con blancas' : `Con negras contra 1.${r.against}`}</p>
                <h3>{r.name}</h3>
              </div>
              <span className="muted">
                {known}/{r.lines.length}
              </span>
            </div>
            <div className="bar">
              <span style={{ width: `${(known / r.lines.length) * 100}%` }} />
            </div>
            <ul className="line-list">
              {r.lines.map((l) => {
                const c = s.cards[l.id]
                return (
                  <li key={l.id}>
                    <button className="line-btn" onClick={() => practice(l.id)}>
                      <span className={`box-dots b${c?.box ?? 0}`} aria-label={`Nivel ${c?.box ?? 0} de 7`} />
                      <span>{fig(l.name)}</span>
                      <span className="muted meta">
                        {!c ? 'aprender' : c.due <= Date.now() ? 'toca hoy' : `en ${Math.ceil((c.due - Date.now()) / 86_400_000)} d`}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="fine">
              {solid} {solid === 1 ? 'línea dominada' : 'líneas dominadas'} (vista y acertada varias veces seguidas).
            </p>
          </section>
        )
      })}

      {fromLibrary.length > 0 && (
        <section className="card stack">
          <div className="row-between">
            <div>
              <p className="eyebrow">De la biblioteca</p>
              <h3>Líneas que has añadido</h3>
            </div>
            <span className="muted">{fromLibrary.length}</span>
          </div>
          <ul className="line-list">
            {fromLibrary.map((id) => {
              const c = s.cards[id]
              const info = lineInfo(id)!
              return (
                <li key={id}>
                  <button className="line-btn" onClick={() => practice(id)}>
                    <span className={`box-dots b${c?.box ?? 0}`} aria-label={`Nivel ${c?.box ?? 0} de 7`} />
                    <span>
                      {fig(info.line.name)} <span className="muted">· {info.group}</span>
                    </span>
                    <span className="muted meta">{c.due <= Date.now() ? 'toca hoy' : `en ${Math.ceil((c.due - Date.now()) / 86_400_000)} d`}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <button className={`btn ${s.repertoire.length ? 'ghost' : ''}`} onClick={() => setChoosing(true)}>
        {s.repertoire.length ? 'Cambiar de repertorio' : 'Elegir un repertorio'}
      </button>
    </div>
  )
}

function Chooser({ initial, onDone }: { initial: string[]; onDone: () => void }) {
  const [white, setWhite] = useState(initial.find((id) => REPERTOIRES.find((r) => r.id === id)?.color === 'w') ?? 'londres')
  const blacks = REPERTOIRES.filter((r) => r.color === 'b')
  const whites = REPERTOIRES.filter((r) => r.color === 'w')

  const save = () => {
    update((st) => ({ ...st, repertoire: [white, ...blacks.map((r) => r.id)], repertoireAt: Date.now() }))
    onDone()
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <p className="eyebrow">Aperturas</p>
        <h1>Elige tu repertorio</h1>
        <p className="muted">
          Un sistema con blancas y dos defensas con negras. Son sólidas y con pocas líneas: lo importante es entender el
          plan, no memorizar 20 jugadas.
        </p>
      </header>
      <section className="card stack">
        <p className="eyebrow">Con blancas</p>
        {whites.map((r) => (
          <button key={r.id} className={`choice ${white === r.id ? 'is-active' : ''}`} onClick={() => setWhite(r.id)}>
            <strong>
              {r.name}
              {r.id === 'londres' ? ' · recomendado' : ''}
            </strong>
            <span className="muted">{fig(r.summary)}</span>
          </button>
        ))}
      </section>
      <section className="card stack">
        <p className="eyebrow">Con negras</p>
        {blacks.map((r) => (
          <div key={r.id} className="choice static">
            <strong>
              {r.name} <span className="muted">· contra 1.{r.against}</span>
            </strong>
            <span className="muted">{fig(r.summary)}</span>
          </div>
        ))}
      </section>
      <button className="btn primary big" onClick={save}>
        Guardar repertorio
      </button>
    </div>
  )
}

function uciOf(fen: string, san: string) {
  const m = new Chess(fen).move(san)
  return { from: m.from, to: m.to }
}

function LineDrill({
  line,
  group,
  color,
  learn,
  progress,
  onDone,
  onExit,
}: {
  line: Line
  group: string
  color: 'w' | 'b'
  learn: boolean
  progress: string
  onDone: (ok: boolean) => void
  onExit: () => void
}) {
  const chess = useRef(new Chess())
  const [fen, setFen] = useState(chess.current.fen())
  const [ply, setPly] = useState(0)
  const [lastMove, setLastMove] = useState<[string, string] | null>(null)
  const [wrong, setWrong] = useState<string | null>(null)
  const [missed, setMissed] = useState(false)
  const mine = useMemo(() => new Set(userPlies(line.moves.length, color)), [line, color])
  const done = ply >= line.moves.length
  const myTurn = !done && mine.has(ply)

  const play = (san: string) => {
    const m = chess.current.move(san)
    setFen(chess.current.fen())
    setLastMove([m.from, m.to])
    setPly((p) => p + 1)
  }

  // El rival juega solo.
  useEffect(() => {
    if (done || myTurn) return
    const t = setTimeout(() => play(line.moves[ply]), ply === 0 ? 500 : 450)
    return () => clearTimeout(t)
  }, [ply, done, myTurn, line])

  const expected = myTurn ? uciOf(fen, line.moves[ply]) : null
  const showHint = (learn || wrong) && expected

  const onMove = (from: string, to: string) => {
    if (!myTurn || !expected) return false
    // Soltar la pieza en su casilla o en una casilla imposible no cuenta como fallo.
    if (from === to) return false
    try {
      new Chess(fen).move({ from, to, promotion: 'q' })
    } catch {
      return false
    }
    if (from === expected.from && to === expected.to) {
      setWrong(null)
      play(line.moves[ply])
      return true
    }
    // Jugada equivocada: no se aplica, se enseña la buena y hay que jugarla.
    if (!learn) setMissed(true)
    setWrong(line.moves[ply])
    sound('bad')
    return false
  }

  return (
    <div className="play">
      <Focus title={fig(line.name)} onBack={onExit} />
      <div className="play-board">
        <div className="test-progress">
          <span>
            {learn ? 'Aprender' : 'Repasar'} · {progress}
          </span>
        </div>
        <Board
          fen={fen}
          orientation={color === 'w' ? 'white' : 'black'}
          onMove={onMove}
          interactive={myTurn}
          lastMove={lastMove}
          arrows={showHint ? [{ startSquare: expected.from, endSquare: expected.to, color: wrong ? 'rgba(228,107,93,.85)' : 'rgba(127,194,138,.9)' }] : []}
        />
      </div>
      <aside className="play-side card">
        <p className="eyebrow">{group}</p>
        <h2 className="puzzle-prompt">{fig(line.name)}</h2>
        <ol className="line-moves">
          {line.moves.slice(0, ply).map((m, i) => (
            <li key={i} className={mine.has(i) ? 'mine' : ''}>
              {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}
              {fig(m)}
            </li>
          ))}
        </ol>
        {done ? (
          <div className="result">
            <RevealParent />
            <h2 className={`result-title ${learn || !missed ? 'win' : 'loss'}`}>
              {learn ? (
                <>
                  <Lightbulb size={26} strokeWidth={1.5} /> Línea vista
                </>
              ) : missed ? (
                <>
                  <X size={26} strokeWidth={1.5} /> Con fallos
                </>
              ) : (
                <>
                  <Check size={26} strokeWidth={1.5} /> Perfecta
                </>
              )}
            </h2>
            <p className="lesson">{fig(line.idea)}</p>
            <p className="fine">
              {learn
                ? 'Ahora saldrá otra vez sin pistas para fijarla.'
                : missed
                  ? 'Volverá a salir pronto.'
                  : 'Saldrá de nuevo más adelante.'}
            </p>
            <button className="btn primary" onClick={() => onDone(learn || !missed)}>
              Siguiente <ArrowRight size={18} strokeWidth={1.5} />
            </button>
          </div>
        ) : (
          <>
            {learn && <p className="muted">Juega la jugada que marca la flecha verde. Fíjate en el plan.</p>}
            {!learn && !wrong && <p className="muted">{myTurn ? 'Tu jugada.' : 'Juega el rival…'}</p>}
            {wrong && (
              <p className="error">
                <RevealParent />
                No es esa. Aquí se juega <strong>{fig(wrong)}</strong>: juégala para seguir.
              </p>
            )}
            {learn && <p className="lesson">{fig(line.idea)}</p>}
          </>
        )}
        <button className="btn ghost" onClick={onExit}>
          Salir
        </button>
      </aside>
    </div>
  )
}

function Summary({ results, onClose, label = 'Volver al repertorio' }: { results: boolean[]; onClose: () => void; label?: string }) {
  const ok = results.filter(Boolean).length
  return (
    <div className="page narrow center">
      <p className="eyebrow">Repaso terminado</p>
      <p className="hero-number">
        {ok}/{results.length}
      </p>
      <h1>{ok === results.length ? 'Sin un fallo' : 'Líneas sin fallos'}</h1>
      <p className="muted">Las que has fallado volverán a salir pronto; las demás, dentro de unos días.</p>
      <button className="btn primary big" onClick={onClose}>
        <RotateCcw size={20} strokeWidth={1.5} /> {label}
      </button>
    </div>
  )
}
