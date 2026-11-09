import { useEffect, useRef } from 'react'

/**
 * Se pone dentro de un bloque que aparece de golpe (un resultado, un aviso). Al montarse,
 * desplaza la página lo justo para que ese bloque se vea entero: en el móvil suele quedar
 * debajo del tablero o tapado por la barra de abajo.
 */
export function RevealParent() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current?.parentElement
    if (!el) return
    const r = el.getBoundingClientRect()
    const nav = document.querySelector('.nav')?.getBoundingClientRect()
    // La barra de navegación solo tapa contenido cuando está abajo (móvil).
    const bottomLimit = nav && nav.top > window.innerHeight / 2 ? nav.top : window.innerHeight
    if (r.top >= 0 && r.bottom <= bottomLimit) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [])
  return <span ref={ref} hidden />
}
