// Sonidos sintetizados con Web Audio (sin archivos): mover, capturar, jaque, acierto, fallo y victoria.
// En iOS respetan el interruptor de silencio del iPhone. Se pueden apagar en Ajustes (por dispositivo).
import { useSyncExternalStore } from 'react'

export type Sound = 'move' | 'capture' | 'check' | 'good' | 'bad' | 'win'

const KEY = 'escaque:sound'
let ctx: AudioContext | null = null
let enabled = read()
const subs = new Set<() => void>()

function read() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSoundEnabled(on: boolean) {
  enabled = on
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* solo para esta sesión */
  }
  subs.forEach((f) => f())
  if (on) play('good')
}

export const useSoundEnabled = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => enabled,
  )

function audio() {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  ctx ??= new AudioContext()
  // iOS lo crea suspendido hasta un toque, y lo deja «interrupted» tras bloquear el móvil, una llamada o Siri.
  if (ctx.state !== 'running') ctx.resume().catch(() => undefined)
  return ctx
}

// Cada toque (al levantar el dedo, que es cuando iOS lo permite) reactiva el audio si hace falta.
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (enabled && ctx?.state !== 'running') audio()
  }
  window.addEventListener('touchend', unlock, { passive: true })
  window.addEventListener('click', unlock, { passive: true })
}

/** Un golpe seco de madera: ruido filtrado muy corto más un tono grave. */
function knock(c: AudioContext, t: number, gain: number, freq: number) {
  const len = Math.floor(c.sampleRate * 0.05)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  const noise = c.createBufferSource()
  noise.buffer = buf
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = freq
  bp.Q.value = 1.2
  const g = c.createGain()
  g.gain.value = gain
  noise.connect(bp).connect(g).connect(c.destination)
  noise.start(t)
  tone(c, t, 150, 0.06, gain * 0.5, 'sine')
}

function tone(c: AudioContext, t: number, freq: number, dur: number, gain: number, type: OscillatorType = 'triangle') {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

export function play(kind: Sound) {
  if (!enabled) return
  const c = audio()
  if (!c) return
  // Si se estaba reactivando, suena en cuanto pueda (en vez de perder este sonido).
  if (c.state !== 'running') {
    c.resume()
      .then(() => c.state === 'running' && render(c, kind))
      .catch(() => undefined)
    return
  }
  render(c, kind)
}

function render(c: AudioContext, kind: Sound) {
  const t = c.currentTime + 0.005
  switch (kind) {
    case 'move':
      return knock(c, t, 0.5, 1700)
    case 'capture':
      knock(c, t, 0.6, 1300)
      return knock(c, t + 0.06, 0.45, 2000)
    case 'check':
      knock(c, t, 0.5, 1700)
      return tone(c, t + 0.02, 880, 0.18, 0.08)
    case 'good':
      tone(c, t, 659.25, 0.16, 0.12)
      return tone(c, t + 0.09, 987.77, 0.26, 0.12)
    case 'bad':
      tone(c, t, 311.13, 0.16, 0.1)
      return tone(c, t + 0.1, 233.08, 0.3, 0.1)
    case 'win':
      tone(c, t, 523.25, 0.18, 0.11)
      tone(c, t + 0.1, 659.25, 0.18, 0.11)
      return tone(c, t + 0.2, 1046.5, 0.4, 0.12)
  }
}
