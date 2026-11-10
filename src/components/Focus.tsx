import { useEffect, useRef } from 'react'
import { ChevronLeft } from 'lucide-react'
import { clearFocus, setFocus, type Focus as FocusState } from '../lib/focus'

let nextId = 1

/** Pon esto dentro de una pantalla con tablero: oculta las pestañas y muestra una barra para volver. */
export function Focus({ title, onBack }: { title: string; onBack: () => void }) {
  const back = useRef(onBack)
  useEffect(() => {
    back.current = onBack
  })
  useEffect(() => {
    const id = nextId++
    setFocus({ id, title, onBack: () => back.current() })
    return () => clearFocus(id)
  }, [title])
  return null
}

export function FocusBar({ focus }: { focus: FocusState }) {
  return (
    <div className="focus-bar">
      <button className="icon-btn focus-back" aria-label="Volver" onClick={focus.onBack}>
        <ChevronLeft size={24} strokeWidth={1.5} />
      </button>
      <span className="focus-title">{focus.title}</span>
    </div>
  )
}
