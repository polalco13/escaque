// «Modo foco» en las pantallas con tablero: sin la barra de pestañas y con una barra arriba para volver.
import { useSyncExternalStore } from 'react'

export type Focus = { id: number; title: string; onBack: () => void }

let current: Focus | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export function setFocus(f: Focus) {
  current = f
  emit()
}

/** Solo lo quita quien lo puso (al cambiar de pantalla, la nueva puede haberlo puesto antes). */
export function clearFocus(id: number) {
  if (current?.id !== id) return
  current = null
  emit()
}

export const getFocus = () => current

export const useFocusState = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => current,
  )
