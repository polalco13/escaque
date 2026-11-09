import { useEffect, useState } from 'react'
import { Download, Loader2, RefreshCw, Swords, UserPlus, X } from 'lucide-react'
import {
  compareWith,
  headToHead,
  mainRating,
  PLATFORM_NAME,
  SPEED_NAME,
  type Platform,
  type Profile,
} from '../lib/platforms'
import { estimate, useStore, type State } from '../lib/store'
import { addFriend, errorText, importGames, refreshProfiles, removeFriend, saveAccount } from '../lib/sync'
import type { View } from '../App'

const PLATFORMS: Platform[] = ['lichess', 'chesscom']

export const pct = (x: number) => (x < 0.01 ? 'menos del 1 %' : x > 0.99 ? 'más del 99 %' : `~${Math.round(x * 100)} %`)

export function Friends({ go }: { go: (v: View) => void }) {
  const s = useStore()
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    refreshProfiles().catch(() => undefined)
  }, [])

  const refresh = async () => {
    setRefreshing(true)
    await refreshProfiles(true).catch(() => undefined)
    setRefreshing(false)
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <p className="eyebrow">Amigos</p>
        <h1>¿Cuánto te falta para ganarles?</h1>
        <p className="muted">
          Añade tus cuentas y las de tus amigos de Lichess o Chess.com. Leemos sus ratings públicos y te comparamos con
          ellos.
        </p>
      </header>

      <Scoreboard s={s} refreshing={refreshing} onRefresh={refresh} go={go} />
      <AddFriend />
      <Accounts s={s} />
      {s.me.length > 0 && <ImportCard go={go} />}
    </div>
  )
}

function Accounts({ s }: { s: State }) {
  return (
    <section className="card stack">
      <p className="eyebrow">Tus cuentas</p>
      {PLATFORMS.map((p) => (
        <AccountRow key={p} platform={p} profile={s.me.find((x) => x.account.platform === p)} />
      ))}
      <p className="fine">
        Tu rating de Lichess entra en tu Elo estimado: usa la misma escala. El de Chess.com se muestra aparte, porque su
        escala es distinta.
      </p>
    </section>
  )
}

function AccountRow({ platform, profile }: { platform: Platform; profile?: Profile }) {
  const [value, setValue] = useState(profile?.account.username ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const changed = value.trim() !== (profile?.account.username ?? '')

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await saveAccount(platform, value)
    } catch (e) {
      setError(errorText(e, { platform, username: value }))
    }
    setBusy(false)
  }

  return (
    <div className="account">
      <label className="account-label" htmlFor={`acc-${platform}`}>
        {PLATFORM_NAME[platform]}
      </label>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <input
          id={`acc-${platform}`}
          className="input"
          placeholder="Tu nombre de usuario"
          enterKeyHint="done"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="btn" disabled={busy || !changed}>
          {busy ? <Loader2 size={18} strokeWidth={1.5} className="spin" /> : value.trim() || !profile ? 'Guardar' : 'Quitar'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      {profile && <RatingChips profile={profile} />}
    </div>
  )
}

function RatingChips({ profile }: { profile: Profile }) {
  const main = mainRating(profile.ratings)
  if (!profile.ratings.length) return <p className="fine">Todavía no tiene partidas puntuadas.</p>
  return (
    <div className="chips">
      {profile.ratings.map((r) => (
        <span key={r.speed} className={`chip ${r === main ? 'chip-main' : ''}`}>
          {SPEED_NAME[r.speed]} <strong>{r.rating}</strong>
          {r.provisional ? '?' : ''}
        </span>
      ))}
    </div>
  )
}

function Scoreboard({
  s,
  refreshing,
  onRefresh,
  go,
}: {
  s: State
  refreshing: boolean
  onRefresh: () => void
  go: (v: View) => void
}) {
  const est = estimate(s)
  const rows = s.friends
    .map((f) => ({ f, c: f.profile ? compareWith(f.profile, s.me, est?.r ?? null) : null, h2h: headToHead(s.games, f.account) }))
    .sort((a, b) => (b.c?.gap ?? -1e9) - (a.c?.gap ?? -1e9))

  return (
    <section className="card stack">
      <div className="row-between">
        <p className="eyebrow">Marcador</p>
        {s.friends.length > 0 && (
          <button className="icon-btn" aria-label="Actualizar ratings" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw size={18} strokeWidth={1.5} className={refreshing ? 'spin' : ''} />
          </button>
        )}
      </div>
      {!s.friends.length ? (
        <p className="muted">Añade a tus amigos abajo y aquí verás quién va por delante y cuánto te falta.</p>
      ) : (
        <ol className="scoreboard">
          {rows.map(({ f, c, h2h }) => (
            <FriendRow key={f.id} {...{ f, c, h2h }} />
          ))}
        </ol>
      )}
      {s.friends.length > 0 && (
        <button className="btn ghost" onClick={() => go({ name: 'play' })}>
          <Swords size={18} strokeWidth={1.5} /> Entrenar para alcanzarles
        </button>
      )}
    </section>
  )
}

function FriendRow({
  f,
  c,
  h2h,
}: {
  f: State['friends'][number]
  c: ReturnType<typeof compareWith>
  h2h: ReturnType<typeof headToHead>
}) {
  const played = h2h.win + h2h.draw + h2h.loss
  return (
    <>
      <li className="score-row">
        <div className="score-main">
          <span className="score-name">{f.name}</span>
          <span className="fine">
            {f.account.username} · {PLATFORM_NAME[f.account.platform]}
            {c ? ` · ${SPEED_NAME[c.friend.speed]}` : ''}
          </span>
          {f.error && <span className="error">{f.error}</span>}
          {c && (
            <span className="fine">
              {c.exact ? '' : '≈ '}Comparado con {c.basis} ({c.mine}). Le sacarías {pct(c.scoreChance)} de los puntos.
            </span>
          )}
          {played > 0 && (
            <span className="fine">
              Cara a cara: <strong className="up">{h2h.win}</strong> ganadas · {h2h.draw} tablas ·{' '}
              <strong className="down">{h2h.loss}</strong> perdidas
            </span>
          )}
        </div>
        <div className="score-side">
          <strong className="score-rating">{c?.friend.rating ?? '—'}</strong>
          {c && (
            <span className={`gap ${c.gap > 0 ? 'behind' : 'ahead'}`}>
              {c.gap > 0 ? `te faltan ${c.gap}` : c.gap < 0 ? `le sacas ${-c.gap}` : 'empatados'}
            </span>
          )}
        </div>
        <button className="icon-btn subtle" aria-label={`Quitar a ${f.name}`} onClick={() => removeFriend(f.id)}>
          <X size={16} strokeWidth={1.5} />
        </button>
      </li>
    </>
  )
}

function AddFriend() {
  const [name, setName] = useState('')
  const [platform, setPlatform] = useState<Platform>('lichess')
  const [username, setUsername] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!username.trim()) return
    setBusy(true)
    setError('')
    const account = { platform, username: username.trim() }
    try {
      await addFriend(name, account)
      setName('')
      setUsername('')
    } catch (e) {
      setError(errorText(e, account))
    }
    setBusy(false)
  }

  return (
    <section className="card stack">
      <p className="eyebrow">Añadir amigo</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="segmented two" role="radiogroup" aria-label="Plataforma">
          {PLATFORMS.map((p) => (
            <button type="button" key={p} role="radio" aria-checked={platform === p} onClick={() => setPlatform(p)}>
              {PLATFORM_NAME[p]}
            </button>
          ))}
        </div>
        <input
          className="input"
          placeholder={`Usuario de ${PLATFORM_NAME[platform]}`}
          aria-label="Usuario"
          enterKeyHint="next"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        <input
          className="input"
          placeholder="Cómo le llamas (opcional)"
          aria-label="Nombre"
          enterKeyHint="done"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {error && <p className="error">{error}</p>}
        <button className="btn primary" disabled={busy || !username.trim()}>
          {busy ? <Loader2 size={18} strokeWidth={1.5} className="spin" /> : <UserPlus size={18} strokeWidth={1.5} />}{' '}
          Añadir
        </button>
      </form>
    </section>
  )
}

export function ImportCard({ go, compact = false }: { go: (v: View) => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const run = async () => {
    setBusy(true)
    setMsg('')
    try {
      const { added, failed } = await importGames()
      const fail = failed.length ? ` No se ha podido conectar con ${failed.join(' ni con ')}.` : ''
      setMsg((added ? `${added} partidas nuevas. Analízalas para ver dónde fallas.` : 'No hay partidas nuevas.') + fail)
    } catch {
      setMsg('No se han podido traer las partidas. Prueba en un momento.')
    }
    setBusy(false)
  }

  if (compact)
    return (
      <section className="card stack">
        <div className="row-between">
          <p className="muted">Tus partidas de Lichess y Chess.com</p>
          <button className="btn" onClick={run} disabled={busy}>
            {busy ? <Loader2 size={18} strokeWidth={1.5} className="spin" /> : <Download size={18} strokeWidth={1.5} />}{' '}
            Importar
          </button>
        </div>
        {msg && <p className="fine">{msg}</p>}
      </section>
    )

  return (
    <section className="card stack">
      <p className="eyebrow">Tus partidas reales</p>
      <p className="muted">
        Trae tus últimas 30 partidas de cada cuenta. Las que juegues contra tus amigos cuentan en el cara a cara.
      </p>
      <div className="row">
        <button className="btn primary" onClick={run} disabled={busy}>
          {busy ? <Loader2 size={18} strokeWidth={1.5} className="spin" /> : <Download size={18} strokeWidth={1.5} />}{' '}
          Importar mis partidas
        </button>
        {msg && (
          <button className="btn ghost" onClick={() => go({ name: 'games' })}>
            Ver partidas
          </button>
        )}
      </div>
      {msg && <p className="fine">{msg}</p>}
    </section>
  )
}
