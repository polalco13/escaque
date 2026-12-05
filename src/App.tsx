import { useCallback, useEffect, useRef, useState } from 'react'
import { Flame, GraduationCap, History, LayoutDashboard, Swords, Users } from 'lucide-react'
import { Dashboard } from './views/Dashboard'
import { Play } from './views/Play'
import { Puzzles } from './views/Puzzles'
import { Review } from './views/Review'
import { Games } from './views/Games'
import { Friends } from './views/Friends'
import { Train } from './views/Train'
import { Openings } from './views/Openings'
import { Library } from './views/Library'
import { OpeningView } from './views/OpeningView'
import { Punish } from './views/Punish'
import { Endgames } from './views/Endgames'
import { Rush } from './views/Rush'
import { Learn } from './views/Learn'
import { Settings } from './views/Settings'
import { estimate, useStore } from './lib/store'
import { streakOf } from './lib/xp'
import { getFocus, useFocusState } from './lib/focus'
import { parentOf, restoreView, saveView } from './lib/nav'
import { XpToast } from './components/XpToast'
import { FocusBar } from './components/Focus'

export type View =
  | { name: 'home' }
  | { name: 'play' }
  | { name: 'puzzles'; mode: 'test' | 'train' | 'review'; theme?: string; gameId?: string }
  | { name: 'review'; gameId: string }
  | { name: 'games' }
  | { name: 'friends' }
  | { name: 'train' }
  | { name: 'openings' }
  | { name: 'library' }
  | { name: 'opening'; id: string; at?: string; as?: 'w' | 'b' }
  | { name: 'punish' }
  | { name: 'endgames' }
  | { name: 'rush' }
  | { name: 'learn' }
  | { name: 'settings' }

const NAV = [
  { name: 'home', label: 'Inicio', icon: LayoutDashboard },
  { name: 'play', label: 'Jugar', icon: Swords },
  { name: 'train', label: 'Entrenar', icon: GraduationCap },
  { name: 'games', label: 'Partidas', icon: History },
  { name: 'friends', label: 'Amigos', icon: Users },
] as const

/** Cada pantalla es una entrada del historial: así funcionan el botón «atrás» de Android y el gesto de iOS. */
type Entry = { v: View; depth: number }
const VIEW_KEY = 'escaque:view'
/** Un deslizamiento desde el borde izquierdo (como en iOS) vuelve atrás en la app instalada. */
const EDGE = 24
const SWIPE = 80

function initialView(): View {
  try {
    return restoreView(localStorage.getItem(VIEW_KEY)) ?? { name: 'home' }
  } catch {
    return { name: 'home' }
  }
}

export default function App() {
  const [view, setView] = useState<View>(initialView)
  const s = useStore()
  const est = estimate(s)
  const streak = streakOf(s.days)
  const focus = useFocusState()

  // Al abrir, la pantalla inicial es la raíz del historial de la app.
  useEffect(() => {
    history.replaceState({ v: view, depth: 0 } satisfies Entry, '')
    const onPop = (e: PopStateEvent) => {
      const entry = e.state as Entry | null
      // Entradas sin estado (p. ej. al abrir un enlace #sync= en el navegador) no son pantallas de la app.
      if (!entry?.v) return
      setView(entry.v)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Para reabrir donde estabas si iOS cierra la app en segundo plano.
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, saveView(view))
    } catch {
      /* sin almacenamiento: se abrirá en Inicio */
    }
  }, [view])

  const depth = () => (history.state as Entry | null)?.depth ?? 0

  /** Entrar en una pantalla: se apila en el historial. */
  const go = useCallback((v: View) => {
    history.pushState({ v, depth: depth() + 1 } satisfies Entry, '')
    setView(v)
    window.scrollTo({ top: 0 })
  }, [])

  /** Las pestañas no se apilan: cambiar de pestaña sustituye la pantalla actual. */
  const goTab = useCallback((v: View) => {
    history.replaceState({ v, depth: 0 } satisfies Entry, '')
    setView(v)
    window.scrollTo({ top: 0 })
  }, [])

  /** Atrás: a la pantalla anterior; si no la hay (p. ej. al reabrir la app), a la que contiene esta. */
  const back = useCallback(() => {
    if (depth() > 0) {
      history.back()
      return
    }
    setView((v) => {
      const parent = parentOf(v) ?? { name: 'home' }
      history.replaceState({ v: parent, depth: 0 } satisfies Entry, '')
      return parent
    })
    window.scrollTo({ top: 0 })
  }, [])

  // Gesto de volver en la app instalada en iOS (allí no hay botón ni gesto del navegador).
  const viewRef = useRef(view)
  viewRef.current = view
  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
    if (!standalone) return
    let start: { x: number; y: number } | null = null
    const down = (e: TouchEvent) => {
      const t = e.touches[0]
      // En el tablero, arrastrar desde la columna «a» es mover una pieza; en la tira de jugadas, desplazarla.
      start = t.clientX <= EDGE && !(e.target as Element).closest?.('.board, .move-strip') ? { x: t.clientX, y: t.clientY } : null
    }
    const up = (e: TouchEvent) => {
      if (!start) return
      const t = e.changedTouches[0]
      const dx = t.clientX - start.x
      const dy = Math.abs(t.clientY - start.y)
      start = null
      if (dx < SWIPE || dy > dx / 2) return
      const f = getFocus()
      if (f) f.onBack()
      else if (depth() > 0 || parentOf(viewRef.current)) back()
    }
    window.addEventListener('touchstart', down, { passive: true })
    window.addEventListener('touchend', up, { passive: true })
    return () => {
      window.removeEventListener('touchstart', down)
      window.removeEventListener('touchend', up)
    }
  }, [back])

  const navTo = (name: (typeof NAV)[number]['name']) => goTab({ name } as View)

  const active =
    view.name === 'review'
      ? 'games'
      : view.name === 'settings'
        ? 'home'
      : view.name === 'puzzles' || view.name === 'openings' || view.name === 'library' || view.name === 'opening' || view.name === 'punish' || view.name === 'endgames' || view.name === 'rush' || view.name === 'learn'
        ? 'train'
        : view.name

  return (
    <div className={`app ${focus ? 'is-focus' : ''}`}>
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
        {focus && <FocusBar focus={focus} />}
        {view.name === 'home' && <Dashboard go={go} />}
        {view.name === 'play' && <Play onReview={(gameId) => go({ name: 'review', gameId })} onBack={back} />}
        {view.name === 'puzzles' && (
          <Puzzles
            key={`${view.mode}:${view.theme ?? ''}:${view.gameId ?? ''}`}
            mode={view.mode}
            theme={view.theme}
            gameId={view.gameId}
            onHome={() => goTab({ name: 'home' })}
            onBack={back}
          />
        )}
        {view.name === 'review' && (
          <Review
            gameId={view.gameId}
            onBack={back}
            onPractice={() => go({ name: 'puzzles', mode: 'review', gameId: view.gameId })}
          />
        )}
        {view.name === 'games' && <Games go={go} />}
        {view.name === 'friends' && <Friends go={go} />}
        {view.name === 'train' && <Train go={go} />}
        {view.name === 'openings' && <Openings onBack={back} onLibrary={() => go({ name: 'library' })} />}
        {view.name === 'library' && (
          <Library onBack={back} onOpen={(id, at, as) => go({ name: 'opening', id, at, as })} onPunish={() => go({ name: 'punish' })} />
        )}
        {view.name === 'opening' && <OpeningView key={`${view.id}-${view.at ?? ''}`} id={view.id} at={view.at} as={view.as} onBack={back} />}
        {view.name === 'punish' && <Punish onBack={back} onOpen={(id, at, as) => go({ name: 'opening', id, at, as })} />}
        {view.name === 'endgames' && <Endgames onBack={back} />}
        {view.name === 'rush' && <Rush onBack={back} />}
        {view.name === 'learn' && <Learn onBack={back} />}
        {view.name === 'settings' && <Settings onBack={back} />}
      </main>
    </div>
  )
}
