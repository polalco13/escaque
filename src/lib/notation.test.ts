import { describe, expect, it } from 'vitest'
import { fig } from './notation'

describe('notación con iconos', () => {
  it('cambia la letra de la pieza por su icono', () => {
    expect(fig('Nf3')).toBe('♞f3')
    expect(fig('Bxa6')).toBe('♝xa6')
    expect(fig('Qh4#')).toBe('♛h4#')
    expect(fig('Rae1+')).toBe('♜ae1+')
    expect(fig('Kd2')).toBe('♚d2')
    expect(fig('N1f3')).toBe('♞1f3')
  })

  it('deja los peones, el enroque y las coronaciones legibles', () => {
    expect(fig('e4')).toBe('e4')
    expect(fig('exd5')).toBe('exd5')
    expect(fig('O-O')).toBe('O-O')
    expect(fig('e8=Q+')).toBe('e8=♛+')
  })

  it('funciona dentro de frases sin tocar palabras normales', () => {
    expect(fig('Era mejor Nf3. Revisa la línea 2. Bc4 Nc6')).toBe('Era mejor ♞f3. Revisa la línea 2. ♝c4 ♞c6')
    expect(fig('Busca Bien, Quieto, Rey, Nota')).toBe('Busca Bien, Quieto, Rey, Nota')
  })
})
