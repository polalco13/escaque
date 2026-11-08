import { useState } from 'react'
import { GraduationCap, History, LayoutDashboard, Swords, Users } from 'lucide-react'
import { Dashboard } from './views/Dashboard'
import { Play } from './views/Play'
import { Puzzles } from './views/Puzzles'
import { Review } from './views/Review'
import { Games } from './views/Games'
import { Friends } from './views/Friends'
import { Train } from './views/Train'
import { Openings } from './views/Openings'
import { Endgames } from './views/Endgames'
import { estimate, useStore } from './lib/store'

export type View =
  | { name: 'home' }
  | { name: 'play' }
  | { name: 'puzzles'; mode: 'test' | 'train' }
  | { name: 'review'; gameId: string }
  | { name: 'games' }
  | { name: 'friends' }
  | { name: 'train' }
  | { name: 'openings' }
  | { name: 'endgames' }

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

  const go = (v: View) => {
    setView(v)
    window.scrollTo({ top: 0 })
  }
  const navTo = (name: (typeof NAV)[number]['name']) => go({ name } as View)

  const active =
    view.name === 'review'
      ? 'games'
      : view.name === 'puzzles' || view.name === 'openings' || view.name === 'endgames'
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
          </div>
        )}
      </nav>
      <main className="main">
        {view.name === 'home' && <Dashboard go={go} />}
        {view.name === 'play' && <Play onReview={(gameId) => go({ name: 'review', gameId })} />}
        {view.name === 'puzzles' && <Puzzles key={view.mode} mode={view.mode} onHome={() => go({ name: 'home' })} />}
        {view.name === 'review' && <Review gameId={view.gameId} onBack={() => go({ name: 'games' })} />}
        {view.name === 'games' && <Games go={go} />}
        {view.name === 'friends' && <Friends go={go} />}
        {view.name === 'train' && <Train go={go} />}
        {view.name === 'openings' && <Openings onBack={() => go({ name: 'train' })} />}
        {view.name === 'endgames' && <Endgames onBack={() => go({ name: 'train' })} />}
      </main>
    </div>
  )
}
