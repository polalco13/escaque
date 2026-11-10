import { useState } from 'react'
import { Flame, GraduationCap, History, LayoutDashboard, Swords, Users } from 'lucide-react'
import { Dashboard } from './views/Dashboard'
import { Play } from './views/Play'
import { Puzzles } from './views/Puzzles'
import { Review } from './views/Review'
import { Games } from './views/Games'
import { Friends } from './views/Friends'
import { Train } from './views/Train'
import { Openings } from './views/Openings'
import { Endgames } from './views/Endgames'
import { Rush } from './views/Rush'
import { Learn } from './views/Learn'
import { estimate, useStore } from './lib/store'
import { streakOf } from './lib/xp'
import { XpToast } from './components/XpToast'

export type View =
  | { name: 'home' }
  | { name: 'play' }
  | { name: 'puzzles'; mode: 'test' | 'train' | 'review'; theme?: string; gameId?: string }
  | { name: 'review'; gameId: string }
  | { name: 'games' }
  | { name: 'friends' }
  | { name: 'train' }
  | { name: 'openings' }
  | { name: 'endgames' }
  | { name: 'rush' }
  | { name: 'learn' }

const NAV = [
  { name: 'home', label: 'Inicio', icon: LayoutDashboard },
  { name: 'play', label: 'Jugar', icon: Swords },
  { name: 'train', label: 'Entrenar', icon: GraduationCap },
  { name: 'games', label: 'Partidas', icon: History },
  { name: 'friends', label: 'Amigos', icon: Users },
] as const

export default function App() {
  const [view, setView] = useState<View>({ name: 'home' })
  const s = useStore()
  const est = estimate(s)
  const streak = streakOf(s.days)

  const go = (v: View) => {
    setView(v)
    window.scrollTo({ top: 0 })
  }
  const navTo = (name: (typeof NAV)[number]['name']) => go({ name } as View)

  const active =
    view.name === 'review'
      ? 'games'
      : view.name === 'puzzles' || view.name === 'openings' || view.name === 'endgames' || view.name === 'rush' || view.name === 'learn'
        ? 'train'
        : view.name

  return (
    <div className="app">
      <nav className="nav" aria-label="Principal">
        <div className="brand">
          <span className="brand-mark">♞</span>
          <span>Escaque</span>
        </div>
        {NAV.map((n) => (
          <button
            key={n.name}
            className={`nav-item ${active === n.name ? 'is-active' : ''}`}
            aria-current={active === n.name ? 'page' : undefined}
            onClick={() => navTo(n.name)}
          >
            <n.icon size={20} strokeWidth={1.5} />
            <span>{n.label}</span>
          </button>
        ))}
        {est && (
          <div className="nav-level">
            <span className="eyebrow">Tu Elo</span>
            <strong>{Math.round(est.r)}</strong>
            <span className={`nav-streak ${streak.today ? 'lit' : ''}`}>
              <Flame size={16} strokeWidth={1.5} /> {streak.days} {streak.days === 1 ? 'día' : 'días'}
            </span>
          </div>
        )}
      </nav>
      <XpToast />
      <main className="main">
        {view.name === 'home' && <Dashboard go={go} />}
        {view.name === 'play' && <Play onReview={(gameId) => go({ name: 'review', gameId })} />}
        {view.name === 'puzzles' && (
          <Puzzles
            key={`${view.mode}:${view.theme ?? ''}:${view.gameId ?? ''}`}
            mode={view.mode}
            theme={view.theme}
            gameId={view.gameId}
            onHome={() => go({ name: 'home' })}
            onBack={() => go(view.gameId ? { name: 'review', gameId: view.gameId } : { name: 'train' })}
          />
        )}
        {view.name === 'review' && (
          <Review
            gameId={view.gameId}
            onBack={() => go({ name: 'games' })}
            onPractice={() => go({ name: 'puzzles', mode: 'review', gameId: view.gameId })}
          />
        )}
        {view.name === 'games' && <Games go={go} />}
        {view.name === 'friends' && <Friends go={go} />}
        {view.name === 'train' && <Train go={go} />}
        {view.name === 'openings' && <Openings onBack={() => go({ name: 'train' })} />}
        {view.name === 'endgames' && <Endgames onBack={() => go({ name: 'train' })} />}
        {view.name === 'rush' && <Rush onBack={() => go({ name: 'train' })} />}
        {view.name === 'learn' && <Learn onBack={() => go({ name: 'train' })} />}
      </main>
    </div>
  )
}
