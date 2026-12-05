import { BookOpen, ChevronRight, Crown, GraduationCap, Library, Puzzle, RotateCcw, Swords, Zap } from 'lucide-react'
import { LIBRARY } from '../lib/library'
import { ENDGAMES } from '../lib/endgames'
import { todayQueue } from '../lib/openings'
import { isToday, useStore } from '../lib/store'
import { dueReviews } from '../lib/review'
import { PRACTICE_THEMES, themeName, themeStats } from '../lib/themes'
import type { View } from '../App'

export function Train({ go }: { go: (v: View) => void }) {
  const s = useStore()
  const puzzlesToday = s.puzzles.filter((p) => isToday(p.ts)).length
  const q = todayQueue(s.repertoire, s.cards)
  const solved = ENDGAMES.filter((e) => s.endgames[e.id]?.solved).length

  const reviewsDue = dueReviews(s.review).length
  const stats = new Map(themeStats(s.puzzles).map((t) => [t.t, t.pct]))
  // Los temas que peor llevas, primero; los que aún no has tocado, detrás.
  const picks = [...PRACTICE_THEMES].sort((a, b) => (stats.get(a) ?? 2) - (stats.get(b) ?? 2))

  const learned = ['board', 'pieces', 'notation', 'mate', 'glossary'].filter((id) => s.lessons[id]).length
  const items = [
    {
      icon: GraduationCap,
      title: 'Aprende lo básico',
      text: 'El tablero, cómo se mueven las piezas, cómo se leen las jugadas y el glosario. Empieza por aquí.',
      meta: `${learned}/5`,
      go: () => go({ name: 'learn' }),
    },
    {
      icon: Puzzle,
      title: 'Táctica',
      text: 'Puzzles a tu nivel. Es lo que más rápido sube el Elo al principio.',
      meta: s.testDone ? `${Math.round(s.puzzle.r)} · hoy ${puzzlesToday}` : 'Haz el test',
      go: () => go({ name: 'puzzles', mode: s.testDone ? 'train' : 'test' }),
    },
    {
      icon: RotateCcw,
      title: 'Tus errores',
      text: 'Los puzzles que fallaste y los errores de tus partidas, otra vez, hasta que te salgan solos.',
      meta: reviewsDue ? `${reviewsDue} por repasar` : Object.keys(s.review).length ? 'Al día' : 'Vacío',
      go: () => go({ name: 'puzzles', mode: 'review' }),
    },
    {
      icon: Zap,
      title: 'Puzzle Rush',
      text: '3 minutos, cada vez más difícil, tres fallos y fuera. ¿Superas tu récord?',
      meta: s.rushBest ? `récord ${s.rushBest}` : 'Nuevo',
      go: () => go({ name: 'rush' }),
    },
    {
      icon: BookOpen,
      title: 'Aperturas',
      text: 'Tu repertorio con repaso espaciado. Aprende todas las líneas que quieras y no volverás a perderte en las primeras jugadas.',
      meta: q.review.length
        ? `${q.review.length} por repasar`
        : !s.repertoire.length
          ? 'Elige repertorio'
          : q.fresh.length
            ? `${q.fresh.length} por aprender`
            : 'Al día',
      go: () => go({ name: 'openings' }),
    },
    {
      icon: Library,
      title: 'Biblioteca de aperturas',
      text: 'Las aperturas que más verás entre 700 y 1500: variantes, cómo contrarrestarlas y trampas, con práctica contra la app.',
      meta: `${LIBRARY.length} aperturas`,
      go: () => go({ name: 'library' }),
    },
    {
      icon: Swords,
      title: 'Castiga el error',
      text: 'El rival acaba de caer en una trampa típica de apertura: encuentra cómo castigarlo. Así se ganan muchas partidas a tu nivel.',
      meta: '10 por tanda',
      go: () => go({ name: 'punish' }),
    },
    {
      icon: Crown,
      title: 'Finales',
      text: 'Mates básicos, rey y peón, Lucena y Philidor contra Stockfish.',
      meta: `${solved}/${ENDGAMES.length}`,
      go: () => go({ name: 'endgames' }),
    },
  ]

  return (
    <div className="page narrow">
      <header className="page-head">
        <p className="eyebrow">Entrenar</p>
        <h1>¿Qué toca hoy?</h1>
        <p className="muted">Táctica cada día, aperturas en pequeñas dosis y un final de vez en cuando.</p>
      </header>
      <ul className="train-list">
        {items.map((it) => (
          <li key={it.title}>
            <button className="card train-card" onClick={it.go}>
              <span className="train-icon">
                <it.icon size={24} strokeWidth={1.5} />
              </span>
              <span className="eg-main">
                <strong>{it.title}</strong>
                <span className="muted">{it.text}</span>
              </span>
              <span className="train-meta">
                {it.meta}
                <ChevronRight size={18} strokeWidth={1.5} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {s.testDone && (
        <section className="card stack">
          <p className="eyebrow">Táctica por tema</p>
          <p className="muted">Elige qué quieres practicar. No cambia tu rating: saber qué buscar es una ayuda.</p>
          <div className="theme-picks">
            {picks.map((t) => (
              <button key={t} className="theme-pick" onClick={() => go({ name: 'puzzles', mode: 'train', theme: t })}>
                {themeName(t)}
                {stats.has(t) && <span className="muted">{Math.round(stats.get(t)! * 100)}%</span>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
