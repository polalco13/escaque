import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Cloud, CloudAlert, Copy, Loader2, QrCode } from 'lucide-react'
import { disableSync, enableSync, isValidCode, shareLink, syncNow, useSync } from '../lib/cloud'

function ago(ts?: number) {
  if (!ts) return ''
  const s = Math.round((Date.now() - ts) / 1000)
  if (s < 60) return 'hace un momento'
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  return new Date(ts).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function SyncCard() {
  const sync = useSync()
  return (
    <section className="card stack" id="nube">
      <p className="eyebrow">Tu progreso en la nube</p>
      {sync.status === 'off' ? <Off /> : <On />}
    </section>
  )
}

function Off() {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const valid = isValidCode(code.trim())

  const start = async (c?: string) => {
    setBusy(true)
    await enableSync(c)
    setBusy(false)
  }

  return (
    <>
      <p className="muted">
        Ahora tu progreso solo vive en este navegador. Actívalo para guardarlo y tenerlo también en el móvil o en otro
        ordenador.
      </p>
      <button className="btn primary" onClick={() => start()} disabled={busy}>
        {busy ? <Loader2 size={18} strokeWidth={1.5} className="spin" /> : <Cloud size={18} strokeWidth={1.5} />}{' '}
        Guardar mi progreso en la nube
      </button>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) start(code.trim())
        }}
      >
        <label className="fine" htmlFor="sync-code">
          ¿Ya lo activaste en otro dispositivo? Pega aquí el código (o abre el enlace que te dio).
        </label>
        <div className="inline-form">
          <input
            id="sync-code"
            className="input"
            placeholder="Código de sincronización"
            enterKeyHint="go"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button className="btn" disabled={!valid || busy}>
            Conectar
          </button>
        </div>
        {code && !valid && <p className="error">Ese código no parece válido.</p>}
      </form>
    </>
  )
}

function On() {
  const sync = useSync()
  const link = sync.code ? shareLink(sync.code) : ''
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState('')
  const [showQr, setShowQr] = useState(false)
  const [, tick] = useState(0)

  // Refresca el «hace X min».
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!showQr || !link) return
    QRCode.toDataURL(link, { margin: 1, width: 400, color: { dark: '#0e110f', light: '#ede7da' } }).then(setQr)
  }, [showQr, link])

  const copy = async () => {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <p className="sync-status">
        {sync.status === 'syncing' ? (
          <>
            <Loader2 size={18} strokeWidth={1.5} className="spin" /> Guardando…
          </>
        ) : sync.status === 'error' ? (
          <>
            <CloudAlert size={18} strokeWidth={1.5} className="down" /> {sync.error}
            <button className="btn ghost" onClick={() => syncNow()}>
              Reintentar
            </button>
          </>
        ) : (
          <>
            <Check size={18} strokeWidth={1.5} className="ok" /> Guardado {ago(sync.lastSync)}
          </>
        )}
      </p>
      <p className="muted">Para usarlo en otro dispositivo, abre allí este enlace o escanea el QR con el móvil.</p>
      <div className="row">
        <button className="btn" onClick={copy}>
          {copied ? <Check size={18} strokeWidth={1.5} /> : <Copy size={18} strokeWidth={1.5} />}{' '}
          {copied ? 'Copiado' : 'Copiar enlace'}
        </button>
        <button className="btn" onClick={() => setShowQr((v) => !v)}>
          <QrCode size={18} strokeWidth={1.5} /> {showQr ? 'Ocultar QR' : 'Ver QR'}
        </button>
      </div>
      {showQr && qr && <img className="qr" src={qr} alt="Código QR con el enlace de sincronización" />}
      <p className="fine">
        El enlace lleva tu código secreto: quien lo tenga ve y cambia tu progreso. No lo compartas.
      </p>
      <button
        className="btn ghost danger"
        onClick={() =>
          confirm('¿Dejar de sincronizar en este dispositivo? Tu progreso seguirá aquí y en la nube.') && disableSync()
        }
      >
        Desconectar este dispositivo
      </button>
    </>
  )
}
