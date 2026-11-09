import { BookOpen, ChevronRight, Crown, GraduationCap, Puzzle, Zap } from 'lucide-react'
import { ENDGAMES } from '../lib/endgames'
import { todayQueue } from '../lib/openings'
import { isToday, useStore } from '../lib/store'
import type { View } from '../App'

export function Train({ go }: { go: (v: View) => void }) {
  const s = useStore()
  const puzzlesToday = s.puzzles.filter((p) => isToday(p.ts)).length
  const q = todayQueue(s.repertoire, s.cards)
  const solved = ENDGAMES.filter((e) => s.endgames[e.id]?.solved).length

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
      meta: !s.repertoire.length
        ? 'Elige repertorio'
        : q.review.length
          ? `${q.review.length} por repasar`
          : q.fresh.length
            ? `${q.fresh.length} por aprender`
            : 'Al día',
      go: () => go({ name: 'openings' }),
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
    </div>
  )
}
