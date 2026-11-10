// XP, racha de días y nivel de entrenamiento (como Duolingo, pero de ajedrez).
import { update } from './store'

/** XP para que un día cuente en la racha. */
export const DAILY_GOAL = 30

export const XP = {
  puzzleSolved: 10,
  puzzleFailed: 2,
  /** Resolverlo al reintentar, después de fallar o pedir pista. */
  puzzleRetry: 3,
  reviewSolved: 6,
  reviewFailed: 2,
  gamePlayed: 15,
  gameWon: 15,
  gameDrawn: 5,
  openingPerfect: 8,
  openingFailed: 3,
  openingLearned: 5,
  endgameSolved: 25,
  endgameTried: 3,
  rushSolved: 2,
  lesson: 15,
  lessonRepeat: 5,
} as const

export const dayKey = (ts = Date.now()) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** XP de cada día, por dispositivo: así dos dispositivos que entrenan el mismo día suman (y no se pisan). */
export type Days = Record<string, Record<string, number>>

/** XP total de un día (todos los dispositivos). Acepta el formato antiguo (un número). */
export const dayXp = (d: Record<string, number> | number | undefined) =>
  typeof d === 'number' ? d : d ? Object.values(d).reduce((s, n) => s + n, 0) : 0

export const totalXp = (days: Days) => Object.values(days).reduce((s, d) => s + dayXp(d), 0)

/** La fecha de hace `offset` días, por calendario (los días de cambio de hora no duran 24 h). */
export function daysAgo(offset: number, now = Date.now()) {
  const d = new Date(now)
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset, 12).getTime())
}

/** Racha: días seguidos con el objetivo cumplido. Si hoy aún no, cuenta desde ayer (sigue viva). */
export function streakOf(days: Days, now = Date.now()) {
  const met = (offset: number) => dayXp(days[daysAgo(offset, now)]) >= DAILY_GOAL
  const today = met(0)
  let n = 0
  for (let i = today ? 0 : 1; met(i); i++) n++
  return { days: n, today }
}

/** Nivel de entrenamiento: el nivel n pide 100·n XP para pasar al siguiente. */
export function levelOf(xp: number) {
  let level = 1
  let need = 100
  let rest = xp
  while (rest >= need) {
    rest -= need
    level++
    need = 100 * level
  }
  return { level, into: rest, need }
}

// Avisos de XP ganado para la animación «+10 XP».
type Gain = { amount: number; goalReached: boolean; levelUp: number | null }
const listeners = new Set<(g: Gain) => void>()
export const onXp = (f: (g: Gain) => void) => {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

const DEVICE_KEY = 'escaque:device'
let device: string | null = null

/** Identificador de este dispositivo (no se sincroniza): cada uno anota su propio XP. */
function deviceId() {
  if (device) return device
  try {
    device = localStorage.getItem(DEVICE_KEY)
    if (!device) {
      device = crypto.randomUUID().slice(0, 8)
      localStorage.setItem(DEVICE_KEY, device)
    }
  } catch {
    device = 'local'
  }
  return device
}

/** Suma XP al día de hoy y avisa (para el «+10 XP», objetivo cumplido y subida de nivel). */
export function addXp(amount: number) {
  if (amount <= 0) return
  const k = dayKey()
  const dev = deviceId()
  let gain: Gain = { amount, goalReached: false, levelUp: null }
  update((s) => {
    const today = typeof s.days[k] === 'object' ? s.days[k] : {}
    const before = dayXp(s.days[k])
    const total = totalXp(s.days)
    const lvBefore = levelOf(total).level
    const lvAfter = levelOf(total + amount).level
    gain = {
      amount,
      goalReached: before < DAILY_GOAL && before + amount >= DAILY_GOAL,
      levelUp: lvAfter > lvBefore ? lvAfter : null,
    }
    return { ...s, days: { ...s.days, [k]: { ...today, [dev]: (today[dev] ?? 0) + amount } } }
  })
  listeners.forEach((f) => f(gain))
}
