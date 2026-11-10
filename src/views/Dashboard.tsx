import { useEffect, useState } from 'react'
import { BookOpen, CheckCircle2, ChevronRight, Circle, Puzzle, RotateCcw, Search, Swords, Target, Users } from 'lucide-react'
import { confidence, suggestedBot, tierOf, TIERS } from '../lib/levels'
import { estimate, isBotGame, isRatedBotGame, isToday, lichessRating, TEST_LENGTH, useStore, type State } from '../lib/store'
import { PHASES, phaseErrors } from '../lib/analysis'
import { todayQueue } from '../lib/openings'
import { compareWith, PLATFORM_NAME } from '../lib/platforms'
import { pct } from './Friends'
import { themeName, themeStats } from '../lib/themes'
import { dueReviews } from '../lib/review'
import type { View } from '../App'
import { SyncCard } from '../components/SyncCard'
import { StreakCard } from '../components/StreakCard'

type Props = { go: (v: View) => void }

const DAILY_PUZZLES = 10

// La cifra se anima solo la primera vez que abres el inicio en la sesión (no en cada visita).
let countedUp = false

function useCountUp(target: number) {
  const [v, setV] = useState(target)
  useEffect(() => {
    if (countedUp || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setV(target)
      return
    }
    countedUp = true
    const from = Math.max(0, target - 400)
    const t0 = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100)
      setV(Math.round(from + (target - from) * (1 - (1 - k) ** 4)))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target])
  return v
}

export function Dashboard({ go }: Props) {
  const s = useStore()
  const est = estimate(s)

  if (!est) {
    return (
      <div className="page narrow onboarding">
        <p className="eyebrow">Bienvenido</p>
        <h1 className="display">Primero, averigüemos tu nivel.</h1>
        <p className="lead">
          {TEST_LENGTH} puzzles que se adaptan a ti: si aciertas, el siguiente es más difícil; si fallas, más fácil. Unos
          diez minutos. Al acabar sabrás tu Elo estimado y por dónde empezar.
        </p>
        <button className="btn primary big" onClick={() => go({ name: 'puzzles', mode: 'test' })}>
          <Target size={20} strokeWidth={1.5} /> Empezar el test{s.testCount ? ` (${s.testCount}/${TEST_LENGTH})` : ''}
        </button>
        <button className="btn ghost" onClick={() => go({ name: 'friends' })}>
          <Users size={18} strokeWidth={1.5} /> Ya juego en Lichess o Chess.com
        </button>
        <button className="btn ghost" onClick={() => go({ name: 'play' })}>
          Prefiero jugar directamente
        </button>
        <SyncCard />
      </div>
    )
  }

  return <Panel s={s} est={est} go={go} />
}

function Panel({ s, est, go }: { s: State; est: { r: number; rd: number }; go: (v: View) => void }) {
  const r = Math.round(est.r)
  const shown = useCountUp(r)
  const { tier, next, progress } = tierOf(r)
  const bot = suggestedBot(est.r)
  const puzzlesToday = s.puzzles.filter((p) => isToday(p.ts)).length
  const lastGame = s.games.reduce<State['games'][number] | undefined>((a, g) => (!a || g.ts > a.ts ? g : a), undefined)
  const botGames = s.games.filter(isRatedBotGame)
  const anyBotGame = s.games.filter(isBotGame)
  const gamesToday = anyBotGame.filter((g) => isToday(g.ts))
  const themes = themeStats(s.puzzles)
  const weak = themes.slice(0, 3)
  const strong = themes.slice(-3).reverse().filter((t) => !weak.includes(t))
  // Las partidas con ayudas no cuentan: sus errores se deshicieron con el entrenador.
  const analysed = [...s.games]
    .filter((g) => !g.assisted)
    .sort((a, b) => a.ts - b.ts)
    .flatMap((g) => (g.analysis?.accuracy != null ? [g.analysis.accuracy] : []))
    .slice(-5)
  const avgAcc = analysed.length ? analysed.reduce((a, x) => a + x, 0) / analysed.length : null
  const wins = botGames.filter((g) => g.result === 'win').length
  const draws = botGames.filter((g) => g.result === 'draw').length
  const sources = [
    s.testDone || s.puzzles.length >= TEST_LENGTH ? 'puzzles' : null,
    botGames.length ? 'partidas contra el bot' : null,
    lichessRating(s) ? 'tu Lichess' : null,
  ].filter(Boolean)
  const solvedPct = s.puzzles.length ? s.puzzles.filter((p) => p.solved).length / s.puzzles.length : 0

  const oq = todayQueue(s.repertoire, s.cards)
  const openingsDue = oq.review.length
  const reviewsDue = dueReviews(s.review).length
  const tasks = [
    // Lo primero, lo que ya fallaste: es donde más se aprende.
    ...(Object.keys(s.review).length
      ? [
          {
            done: reviewsDue === 0,
            label: 'Repasar tus errores',
            meta: reviewsDue ? `${reviewsDue} por repasar` : 'al día',
            icon: RotateCcw,
            action: () => go({ name: 'puzzles', mode: 'review' }),
          },
        ]
      : []),
    {
      done: puzzlesToday >= DAILY_PUZZLES,
      label: `${DAILY_PUZZLES} puzzles de táctica`,
      meta: `${Math.min(puzzlesToday, DAILY_PUZZLES)}/${DAILY_PUZZLES}`,
      icon: Puzzle,
      action: () => go({ name: 'puzzles', mode: 'train' }),
    },
    {
      done: gamesToday.length > 0,
      label: `Una partida contra el nivel ${bot.level}`,
      meta: `≈${bot.elo}`,
      icon: Swords,
      action: () => go({ name: 'play' }),
    },
    {
      done: s.repertoire.length > 0 && openingsDue === 0,
      label: s.repertoire.length ? 'Repasar tus aperturas' : 'Elegir tu repertorio de aperturas',
      meta: s.repertoire.length ? (openingsDue ? `${openingsDue} por repasar` : oq.fresh.length ? `${oq.fresh.length} nuevas` : 'al día') : '',
      icon: BookOpen,
      action: () => go({ name: 'openings' }),
    },
    {
      done: !!lastGame?.analysis,
      label: 'Revisar tu última partida',
      meta: lastGame ? '' : 'sin partidas',
      icon: Search,
      action: () => lastGame && go({ name: 'review', gameId: lastGame.id }),
    },
  ]

  return (
    <div className="page">
      <StreakCard s={s} />

      <section className="hero card">
        <div className="hero-main">
          <p className="eyebrow">Tu nivel ahora</p>
          <p className="hero-number" aria-label={`Elo estimado ${r}`}>
            {shown}
          </p>
          <p className="hero-tier">{tier.name}</p>
          <p className="fine">
            Elo estimado ± {Math.round(est.rd * 2)} · seguridad {confidence(est.rd)}
          </p>
          <p className="fine">Combina {sources.join(', ').replace(/, ([^,]*)$/, ' y $1')}.</p>
        </div>
        <div className="hero-side">
          <div className="ladder" aria-hidden="true">
            {TIERS.map((t) => (
              <span key={t.name} className={t.min <= r ? 'on' : ''} title={t.name} />
            ))}
          </div>
          {next ? (
            <>
              <div className="bar big">
                <span style={{ width: `${progress * 100}%` }} />
              </div>
              <p className="muted">
                Te faltan <strong>{next.min - r} puntos</strong> para <strong>{next.name}</strong>.
              </p>
            </>
          ) : (
            <p className="muted">Estás en lo más alto de la escala.</p>
          )}
          <p className="focus">
            <span className="eyebrow">En qué centrarte</span>
            {tier.focus}
          </p>
        </div>
      </section>

      <section className="grid-2">
        <div className="card">
          <p className="eyebrow">Hoy toca</p>
          <ul className="tasks">
            {tasks.map((t) => (
              <li key={t.label}>
                <button onClick={t.action} className={t.done ? 'done' : ''}>
                  {t.done ? (
                    <CheckCircle2 size={20} strokeWidth={1.5} className="ok" />
                  ) : (
                    <Circle size={20} strokeWidth={1.5} />
                  )}
                  <t.icon size={16} strokeWidth={1.5} className="muted" />
                  <span>{t.label}</span>
                  <span className="muted meta">{t.meta}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <p className="eyebrow">Evolución</p>
          <HistoryChart points={s.history} />
        </div>
      </section>

      <section className="grid-2">
        <RivalCard s={s} r={est.r} go={go} />
        <PhaseCard s={s} go={go} />
      </section>

      <section className="stats">
        <div className="card stat">
          <p className="eyebrow">Táctica</p>
          <p className="stat-big">{s.puzzles.length ? Math.round(s.puzzle.r) : '—'}</p>
          <p className="muted">
            {s.puzzles.length} puzzles · {Math.round(solvedPct * 100)}% resueltos
          </p>
        </div>
        <div className="card stat">
          <p className="eyebrow">Contra el bot</p>
          <p className="stat-big">{botGames.length ? Math.round(s.game.r) : '—'}</p>
          <p className="muted">
            {wins} ganadas · {draws} tablas · {botGames.length - wins - draws} perdidas
          </p>
        </div>
        <div className="card stat">
          <p className="eyebrow">Precisión media</p>
          <p className="stat-big">{avgAcc === null ? '—' : `${Math.round(avgAcc)}%`}</p>
          <p className="muted">{analysed.length ? `últimas ${analysed.length} analizadas` : 'analiza una partida'}</p>
        </div>
      </section>

      <section className="card">
        <p className="eyebrow">Táctica por temas</p>
        {themes.length ? (
          <div className="themes">
            <div>
              <h3>A mejorar</h3>
              {weak.map((t) => (
                <ThemeBar key={t.t} {...t} onPractice={() => go({ name: 'puzzles', mode: 'train', theme: t.t })} />
              ))}
            </div>
            <div>
              <h3>Tus puntos fuertes</h3>
              {strong.length ? strong.map((t) => <ThemeBar key={t.t} {...t} />) : <p className="muted">Aún pocos datos.</p>}
            </div>
          </div>
        ) : (
          <p className="muted">Resuelve unos cuantos puzzles más y aquí verás qué temas te cuestan.</p>
        )}
      </section>

      <SyncCard />
    </div>
  )
}

function ThemeBar({ t, n, pct, onPractice }: { t: string; n: number; pct: number; onPractice?: () => void }) {
  const row = (
    <>
      <span>{themeName(t)}</span>
      <div className="bar">
        <span style={{ width: `${pct * 100}%` }} />
      </div>
      <span className="muted">
        {Math.round(pct * 100)}% · {n}
      </span>
    </>
  )
  if (!onPractice) return <div className="theme-bar">{row}</div>
  return (
    <button className="theme-bar theme-practice" onClick={onPractice} aria-label={`Practicar ${themeName(t)}`}>
      {row}
      <ChevronRight size={18} strokeWidth={1.5} />
    </button>
  )
}

function HistoryChart({ points }: { points: { ts: number; r: number }[] }) {
  if (points.length < 2) return <p className="muted">Aquí verás cómo sube tu nivel día a día.</p>
  const W = 600
  const H = 160
  const rs = points.map((p) => p.r)
  const min = Math.min(...rs) - 20
  const max = Math.max(...rs) + 20
  const x = (i: number) => (i / (points.length - 1)) * W
  const y = (r: number) => H - ((r - min) / (max - min)) * H
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.r).toFixed(1)}`).join(' ')
  const first = points[0].r
  const last = points[points.length - 1].r
  return (
    <div className="history">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`De ${first} a ${last}`}>
        <defs>
          <linearGradient id="hist" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity=".35" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L${W},${H} L0,${H} Z`} fill="url(#hist)" />
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="muted">
        {first} → <strong>{last}</strong>{' '}
        <span className={last >= first ? 'up' : 'down'}>
          ({last >= first ? '+' : ''}
          {last - first})
        </span>
      </p>
    </div>
  )
}

function RivalCard({ s, r, go }: { s: State; r: number; go: (v: View) => void }) {
  const rows = s.friends
    .map((f) => ({ f, c: f.profile ? compareWith(f.profile, s.me, r) : null }))
    .filter((x): x is { f: State['friends'][number]; c: NonNullable<ReturnType<typeof compareWith>> } => !!x.c)
  const above = rows.filter((x) => x.c.gap > 0).sort((a, b) => a.c.gap - b.c.gap)
  const target = above[0]
  return (
    <div className="card stack">
      <p className="eyebrow">Rival a batir</p>
      {!s.friends.length ? (
        <>
          <p className="muted">Añade a tus amigos de Lichess o Chess.com y te diremos cuánto te falta para cada uno.</p>
          <button className="btn" onClick={() => go({ name: 'friends' })}>
            <Users size={18} strokeWidth={1.5} /> Añadir amigos
          </button>
        </>
      ) : target ? (
        <>
          <p className="rival">
            <strong>{target.f.name}</strong>
            <span className="rival-gap">a {target.c.gap} puntos</span>
          </p>
          <div className="bar big">
            <span style={{ width: `${Math.max(4, target.c.scoreChance * 200)}%` }} />
          </div>
          <p className="muted">
            Hoy le sacarías {pct(target.c.scoreChance)} de los puntos. Al 50 % estaréis igualados.
          </p>
          <p className="fine">
            {target.c.exact ? '' : '≈ '}
            {PLATFORM_NAME[target.f.account.platform]} {target.c.friend.rating} frente a {target.c.basis} ({target.c.mine}).
            {above.length === 2 ? ' Después viene 1 más.' : above.length > 2 ? ` Después vienen ${above.length - 1} más.` : ''}
          </p>
        </>
      ) : rows.length ? (
        <p className="muted">Ya estás por encima de todos tus amigos. Toca buscar rivales más fuertes.</p>
      ) : (
        <p className="muted">No hemos podido leer los ratings de tus amigos. Revísalos en Amigos.</p>
      )}
    </div>
  )
}

const PHASE_TIP: Record<string, string> = {
  apertura: 'Desarrolla caballos y alfiles, enroca pronto y no saques la dama demasiado pronto.',
  'medio juego': 'Antes de cada jugada, mira qué amenaza el rival y qué piezas tuyas quedan sin defender.',
  final: 'Practica los finales básicos: rey activo, peones pasados y mates con torre o dama.',
}

function PhaseCard({ s, go }: { s: State; go: (v: View) => void }) {
  const analysed = s.games.filter((g) => g.analysis && !g.assisted)
  const p = phaseErrors(analysed)
  const withMoves = PHASES.filter((ph) => p[ph].moves > 0)
  const worst = withMoves.reduce<(typeof PHASES)[number] | null>((w, ph) => (!w || p[ph].per10 > p[w].per10 ? ph : w), null)
  const max = Math.max(1, ...withMoves.map((ph) => p[ph].per10))
  return (
    <div className="card stack">
      <p className="eyebrow">Dónde pierdes</p>
      {!analysed.length ? (
        <>
          <p className="muted">Analiza alguna partida y aquí verás en qué fase se te escapan.</p>
          <button className="btn" onClick={() => go({ name: 'games' })}>
            <Search size={18} strokeWidth={1.5} /> Ir a partidas
          </button>
        </>
      ) : (
        <>
          {PHASES.map((ph) => (
            <div key={ph} className={`theme-bar ${ph === worst && p[ph].per10 > 0 ? 'is-worst' : ''}`}>
              <span>{ph[0].toUpperCase() + ph.slice(1)}</span>
              <div className="bar">
                <span style={{ width: `${(p[ph].per10 / max) * 100}%` }} />
              </div>
              <span className="muted">{p[ph].moves ? `${p[ph].per10} / 10` : '—'}</span>
            </div>
          ))}
          <p className="fine">
            Errores y errores graves por cada 10 jugadas tuyas, en {analysed.length}{' '}
            {analysed.length === 1 ? 'partida analizada' : 'partidas analizadas'}.
          </p>
          {worst && p[worst].per10 > 0 && (
            <p className="lesson">
              Donde más fallas es en <strong>{worst}</strong>. {PHASE_TIP[worst]}
            </p>
          )}
        </>
      )}
    </div>
  )
}
