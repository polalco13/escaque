// Acciones que hablan con Lichess / Chess.com y guardan el resultado en el estado.
import { fetchGames, fetchProfile, NotFound, PLATFORM_NAME, type Account, type Platform } from './platforms'
import { getState, update } from './store'

export function errorText(e: unknown, a: Account) {
  if (e instanceof NotFound) return `No existe «${a.username}» en ${PLATFORM_NAME[a.platform]}.`
  return `No se ha podido conectar con ${PLATFORM_NAME[a.platform]}. Prueba en un momento.`
}

/** Guarda (o quita, si el nombre está vacío) tu cuenta en una plataforma. */
export async function saveAccount(platform: Platform, username: string) {
  const u = username.trim()
  if (!u) {
    update((s) => ({ ...s, me: s.me.filter((p) => p.account.platform !== platform), profileAt: Date.now() }))
    return
  }
  const profile = await fetchProfile({ platform, username: u })
  update((s) => ({ ...s, me: [...s.me.filter((p) => p.account.platform !== platform), profile], profileAt: Date.now() }))
}

export async function addFriend(name: string, account: Account) {
  const profile = await fetchProfile(account)
  update((s) => ({
    ...s,
    friends: [...s.friends, { id: crypto.randomUUID(), name: name.trim() || account.username, account, profile }],
    profileAt: Date.now(),
  }))
}

export function removeFriend(id: string) {
  update((s) => ({ ...s, friends: s.friends.filter((f) => f.id !== id), profileAt: Date.now() }))
}

const STALE_MS = 6 * 60 * 60 * 1000

/** Vuelve a leer los ratings tuyos y de tus amigos (por defecto, solo los de hace más de 6 h). */
export async function refreshProfiles(force = false) {
  const s = getState()
  const old = (t?: number) => force || !t || Date.now() - t > STALE_MS
  const mine = await Promise.all(
    s.me.map((p) => (old(p.fetchedAt) ? fetchProfile(p.account).catch(() => p) : Promise.resolve(p))),
  )
  const friends = await Promise.all(
    s.friends.map(async (f) => {
      if (!old(f.profile?.fetchedAt)) return f
      try {
        return { ...f, profile: await fetchProfile(f.account), error: undefined }
      } catch (e) {
        return { ...f, error: errorText(e, f.account) }
      }
    }),
  )
  update((st) => ({
    ...st,
    // Solo actualizamos las cuentas que siguen siendo las mismas: si mientras tanto has guardado otra, gana la tuya.
    me: st.me.map(
      (x) =>
        mine.find((p) => p.account.platform === x.account.platform && p.account.username === x.account.username) ?? x,
    ),
    // Respetamos los amigos añadidos o quitados mientras se actualizaba.
    friends: st.friends.map((f) => friends.find((x) => x.id === f.id) ?? f),
  }))
}

/**
 * Trae tus últimas partidas de cada cuenta. Si una plataforma falla, guarda las de la otra.
 * Devuelve cuántas son nuevas y qué plataformas han fallado.
 */
export async function importGames(max = 30) {
  const { me } = getState()
  const results = await Promise.allSettled(me.map((p) => fetchGames(p.account, max)))
  const fetched = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
  const failed = me.filter((_, i) => results[i].status === 'rejected').map((p) => PLATFORM_NAME[p.account.platform])
  let added = 0
  update((s) => {
    const ids = new Set(s.games.map((g) => g.id))
    const fresh = fetched.filter((g) => !ids.has(g.id))
    added = fresh.length
    // Siempre en orden cronológico: el panel toma «las últimas» del final de la lista.
    return { ...s, games: [...s.games, ...fresh].sort((a, b) => a.ts - b.ts) }
  })
  return { added, failed }
}
