import { useEffect, useState } from 'react'
import { Flame, Sparkles, TrendingUp } from 'lucide-react'
import { onXp, streakOf } from '../lib/xp'
import { getState } from '../lib/store'

type Toast = { id: number; text: string; kind: 'xp' | 'goal' | 'level' }

let next = 0

/** «+10 XP» flotante, y una celebración al cumplir el objetivo del día o subir de nivel. */
export function XpToast() {
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(
    () =>
      onXp((g) => {
        const add: Toast[] = [{ id: next++, text: `+${g.amount} XP`, kind: 'xp' }]
        if (g.goalReached)
          add.push({ id: next++, text: `Objetivo de hoy cumplido · racha de ${streakOf(getState().days).days}`, kind: 'goal' })
        if (g.levelUp) add.push({ id: next++, text: `¡Nivel de entrenamiento ${g.levelUp}!`, kind: 'level' })
        setToasts((t) => [...t, ...add])
        const ids = add.map((a) => a.id)
        setTimeout(() => setToasts((t) => t.filter((x) => !ids.includes(x.id))), add.length > 1 ? 3200 : 1400)
      }),
    [],
  )

  return (
    <div className="xp-toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`xp-toast ${t.kind}`}>
          {t.kind === 'goal' ? (
            <Flame size={18} strokeWidth={1.5} />
          ) : t.kind === 'level' ? (
            <TrendingUp size={18} strokeWidth={1.5} />
          ) : (
            <Sparkles size={16} strokeWidth={1.5} />
          )}
          {t.text}
        </div>
      ))}
    </div>
  )
}
