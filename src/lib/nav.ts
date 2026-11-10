// Navegación: a qué pantalla vuelve cada una y cómo reabrir la app donde la dejaste.
import type { View } from '../App'

/** La pantalla que contiene a otra (para «atrás» cuando no hay historial). Las pestañas no tienen. */
export function parentOf(v: View): View | null {
  switch (v.name) {
    case 'puzzles':
      return v.gameId ? { name: 'review', gameId: v.gameId } : { name: 'train' }
    case 'openings':
    case 'endgames':
    case 'rush':
    case 'learn':
      return { name: 'train' }
    case 'review':
      return { name: 'games' }
    case 'play':
    case 'settings':
      return { name: 'home' }
    default:
      return null
  }
}

/** Si iOS cierra la app en segundo plano, se reabre donde estabas si no ha pasado más de esto. */
const FRESH_MS = 30 * 60 * 1000
const NAMES = new Set(['home', 'play', 'puzzles', 'review', 'games', 'friends', 'train', 'openings', 'endgames', 'learn', 'settings'])

export const saveView = (v: View, now = Date.now()) => JSON.stringify({ v, at: now })

export function restoreView(raw: string | null, now = Date.now()): View | null {
  if (!raw) return null
  try {
    const { v, at } = JSON.parse(raw) as { v: View; at: number }
    if (!v || !NAMES.has(v.name) || now - at > FRESH_MS) return null
    if (v.name === 'review' && !v.gameId) return null
    return v
  } catch {
    return null
  }
}
