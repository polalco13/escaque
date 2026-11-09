import { Flame } from 'lucide-react'
import { DAILY_GOAL, dayKey, dayXp, daysAgo, levelOf, streakOf, totalXp } from '../lib/xp'
import type { State } from '../lib/store'

/** Racha de días, objetivo de hoy y nivel de entrenamiento. */
export function StreakCard({ s }: { s: State }) {
  const streak = streakOf(s.days)
  const today = dayXp(s.days[dayKey()])
  const lv = levelOf(totalXp(s.days))
  const pct = Math.min(1, today / DAILY_GOAL)
  // Últimos 7 días, de más antiguo a hoy.
  const week = Array.from({ length: 7 }, (_, i) => {
    const k = daysAgo(6 - i)
    return { k, label: new Date(`${k}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'narrow' }) }
  })

  return (
    <section className="card streak-card">
      <div className={`streak-flame ${streak.today ? 'lit' : ''}`} aria-hidden="true">
        <Flame size={34} strokeWidth={1.5} />
      </div>
      <div className="streak-main">
        <p className="streak-n">
          {streak.days} {streak.days === 1 ? 'día' : 'días'} de racha
        </p>
        <p className="muted">
          {streak.today
            ? 'Objetivo de hoy cumplido. ¡Vuelve mañana!'
            : streak.days
              ? `Te faltan ${DAILY_GOAL - today} XP hoy para no perderla.`
              : `Consigue ${DAILY_GOAL} XP hoy para empezar una racha.`}
        </p>
        <div className="bar">
          <span style={{ width: `${pct * 100}%` }} />
        </div>
        <div className="week">
          {week.map((d) => (
            <span key={d.k} className={dayXp(s.days[d.k]) >= DAILY_GOAL ? 'on' : ''} title={d.k}>
              {d.label}
            </span>
          ))}
        </div>
      </div>
      <div className="streak-level">
        <span className="eyebrow">Nivel</span>
        <strong>{lv.level}</strong>
        <span className="fine">
          {lv.into}/{lv.need} XP
        </span>
      </div>
    </section>
  )
}
