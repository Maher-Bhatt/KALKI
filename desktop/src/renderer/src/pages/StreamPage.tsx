/**
 * Stream Panel (Beta):
 * - Real OBS Studio WebSocket v5 control (scenes, scene sources, audio mixer, stream/record)
 * - Twitch & Kick stream status, chat announcement & moderation controls
 * - Explicit confirmation dialogs before starting/stopping streams, broadcasting, or moderating chat
 */
import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle, CheckCircle2, Eye, EyeOff, Film, Megaphone, Mic,
  Plug, Radio, RefreshCw, Send, ShieldAlert, Sparkles, Video, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface ObsInput {
  inputName?: string
  name?: string
  inputKind?: string
}

interface StreamStatus {
  obs?: {
    configured?: boolean
    connected?: boolean
    streaming?: boolean
    recording?: boolean
    currentScene?: string
    scenes?: string[]
    sources?: Array<{ id: number; name: string; enabled: boolean }>
    inputs?: ObsInput[]
    error?: string
  }
  twitch?: {
    configured?: boolean
    connected?: boolean
    channel?: string
    live?: boolean
    title?: string
    game?: string
    viewers?: number
    error?: string
  }
  kick?: {
    configured?: boolean
    connected?: boolean
    channel?: string
    live?: boolean
    title?: string
    viewers?: number
    error?: string
  }
}

type ConfirmModal = {
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  run: () => Promise<void>
} | null

export function StreamPage({ onOpenIntegrations }: { onOpenIntegrations: () => void }) {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [data, setData] = useState<StreamStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [err, setErr] = useState('')
  const [obsUrl, setObsUrl] = useState('ws://127.0.0.1:4455')
  const [obsPassword, setObsPassword] = useState('')
  const [showSetup, setShowSetup] = useState(false)
  const [announceText, setAnnounceText] = useState('Going live now! Tune in and say hi.')
  const [announceTargets, setAnnounceTargets] = useState<string[]>(['discord', 'telegram', 'twitch'])
  const [modUser, setModUser] = useState('')
  const [modReason, setModReason] = useState('Channel moderation via KALKI')
  const [chatMsg, setChatMsg] = useState('')
  const [confirm, setConfirm] = useState<ConfirmModal>(null)
  const [busy, setBusy] = useState(false)

  const flash = (m: string) => {
    setNotice(m)
    setTimeout(() => setNotice((cur) => (cur === m ? '' : cur)), 2800)
  }

  const refresh = useCallback(async () => {
    if (!ready) return
    const r = await kalki().get<StreamStatus & { ok?: boolean }>('/api/stream/status')
    if (r.ok && r.data) {
      setData(r.data)
      setErr('')
    } else {
      setErr('Could not load stream telemetry.')
    }
    setLoading(false)
  }, [ready])

  useEffect(() => {
    void refresh()
    const id = setInterval(() => void refresh(), 5000)
    return () => clearInterval(id)
  }, [refresh])

  const obsCall = async (path: string, body: Record<string, unknown>, okMsg: string) => {
    play('tick')
    setBusy(true)
    const r = await kalki().post<{ ok?: boolean; error?: string }>(path, body)
    setBusy(false)
    if (r.ok && r.data?.ok !== false) {
      flash(okMsg)
      void refresh()
    } else {
      setErr(r.data?.error || 'Action failed.')
    }
  }

  const broadcastAnnouncements = async () => {
    play('tick')
    setBusy(true)
    let okCount = 0
    let lastErr = ''
    for (const platform of announceTargets) {
      const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/stream/announce', {
        platform,
        message: announceText.trim(),
        confirmed: true,
      })
      if (r.ok && r.data?.ok) okCount += 1
      else if (r.data?.error) lastErr = `${platform}: ${r.data.error}`
    }
    setBusy(false)
    if (okCount > 0) flash(`Posted to ${okCount}/${announceTargets.length} targets`)
    if (lastErr && okCount < announceTargets.length) setErr(lastErr)
  }

  const saveObsCredentials = async () => {
    play('tick')
    const patch: Record<string, unknown> = { OBS_WS_URL: obsUrl.trim() || 'ws://127.0.0.1:4455' }
    if (obsPassword.trim()) patch.OBS_WS_PASSWORD = obsPassword.trim()
    await kalki().post('/api/settings/save', patch)
    setObsPassword('')
    setShowSetup(false)
    flash('OBS settings saved — checking connection…')
    void refresh()
  }

  const obs = data?.obs
  const twitch = data?.twitch
  const kick = data?.kick

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[960px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Stream Panel</h1>
              <span className="rounded-md bg-fil/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-fil">Beta</span>
            </div>
            <p className="m-0 mt-1 text-[13px] text-mut">
              Control OBS scenes, audio sources, live status, and multi-platform go-live announcements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {notice && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{notice}</span>}
            <button type="button" onClick={() => setShowSetup((s) => !s)}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
              <Plug size={13} className="text-fil" /> OBS Setup
            </button>
            <button type="button" onClick={() => void refresh()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] text-t2 hover:text-text">
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </header>

        {err && (
          <div role="alert" className="flex items-center justify-between rounded-xl border border-dng/40 bg-dng/10 px-4 py-2.5 text-[12.5px] text-dng">
            <span>{err}</span>
            <button type="button" onClick={() => setErr('')} className="text-[11px] underline">Dismiss</button>
          </div>
        )}

        {showSetup && (
          <form className="glass-card kl-popover-in grid gap-3 p-5 md:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void saveObsCredentials() }}>
            <div className="md:col-span-3 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-fil">OBS WebSocket v5 Connection</span>
              <button type="button" onClick={() => setShowSetup(false)} className="rounded p-1 text-mut hover:text-text"><X size={14} /></button>
            </div>
            <input value={obsUrl} onChange={(e) => setObsUrl(e.target.value)} placeholder="ws://127.0.0.1:4455"
              className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12px] text-text outline-none focus:border-lst" />
            <input type="password" value={obsPassword} onChange={(e) => setObsPassword(e.target.value)} placeholder="OBS WebSocket password (if set)"
              className="rounded-xl border border-line bg-inset px-3 py-2 font-mono text-[12px] text-text outline-none focus:border-lst" />
            <button type="submit" className="kl-btn-press rounded-xl bg-fil px-4 py-2 text-[12.5px] font-semibold text-on-fil">
              Save & Connect OBS
            </button>
          </form>
        )}

        <div className="grid gap-3 md:grid-cols-3">
          <div className="glass-card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[14px] font-medium text-text"><Video size={15} className="text-fil" /> OBS Studio</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                obs?.connected ? (obs.streaming ? 'bg-dng/20 text-dng' : 'bg-ok/15 text-ok') : 'surface-pill text-mut'
              }`}>
                <span className={`size-1.5 rounded-full ${obs?.connected ? (obs.streaming ? 'bg-dng animate-pulse' : 'bg-ok') : 'bg-lst'}`} />
                {obs?.connected ? (obs.streaming ? 'LIVE' : 'Connected') : 'Offline'}
              </span>
            </div>
            <p className="m-0 text-[12.5px] text-mut">
              {obs?.connected
                ? `Active scene: ${obs.currentScene || 'Default'}`
                : (obs?.error || 'Enable Tools -> WebSocket Server Settings in OBS Studio (port 4455).')}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!obs?.connected || busy}
                onClick={() => setConfirm({
                  title: obs?.streaming ? 'End live stream?' : 'Go Live on OBS?',
                  body: obs?.streaming
                    ? 'This will stop your active OBS broadcast output immediately.'
                    : `Start streaming scene "${obs?.currentScene || 'Current'}"?`,
                  confirmLabel: obs?.streaming ? 'Stop Stream' : 'Start Stream',
                  danger: !!obs?.streaming,
                  run: () => obsCall('/api/stream/obs/action', { action: obs?.streaming ? 'stop_stream' : 'start_stream', confirmed: true }, obs?.streaming ? 'Stream stopped' : 'Stream started'),
                })}
                className={`kl-btn-press rounded-lg px-3 py-1.5 text-[12px] font-semibold disabled:opacity-35 ${
                  obs?.streaming ? 'bg-dng text-white' : 'bg-fil text-on-fil'
                }`}
              >
                {obs?.streaming ? 'Stop Stream' : 'Start Stream'}
              </button>
              <button
                type="button"
                disabled={!obs?.connected || busy}
                onClick={() => void obsCall('/api/stream/obs/action', { action: obs?.recording ? 'stop_record' : 'start_record', confirmed: true }, obs?.recording ? 'Recording stopped' : 'Recording started')}
                className="kl-btn-press surface-pill rounded-lg px-3 py-1.5 text-[12px] text-t2 hover:text-text disabled:opacity-35"
              >
                <Film size={12} className="mr-1 inline" />
                {obs?.recording ? 'Stop Rec' : 'Record'}
              </button>
            </div>
          </div>

          <div className="glass-card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[14px] font-medium text-text"><Radio size={15} className="text-fil" /> Twitch</span>
              <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                twitch?.live ? 'bg-dng/20 text-dng' : twitch?.connected ? 'bg-ok/15 text-ok' : 'surface-pill text-mut'
              }`}>
                {twitch?.live ? `LIVE · ${twitch.viewers ?? 0}` : twitch?.connected ? 'Linked' : 'Not set'}
              </span>
            </div>
            <p className="m-0 text-[12.5px] text-mut">
              {twitch?.connected
                ? (twitch.title || `Channel @${twitch.channel || 'linked'}${twitch.game ? ` · ${twitch.game}` : ''}`)
                : (twitch?.error || 'Add Twitch Client ID & Token in Integrations to monitor stream info & chat moderation.')}
            </p>
            {!twitch?.connected && (
              <button type="button" onClick={onOpenIntegrations} className="mt-3 text-[12px] text-fil hover:underline">
                Connect Twitch →
              </button>
            )}
          </div>

          <div className="glass-card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[14px] font-medium text-text"><Sparkles size={15} className="text-fil" /> Stream Setup Routine</span>
              <span className="rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10px] uppercase text-ok">Ready</span>
            </div>
            <p className="m-0 text-[12.5px] text-mut">Launch your pre-flight setup or Going Live automation pipeline.</p>
            <button
              type="button"
              onClick={() => void obsCall('/api/workflow', { mode: 'going live' }, 'Triggered "Going Live" workflow')}
              className="kl-btn-press surface-pill mt-3 rounded-lg px-3 py-1.5 text-[12px] text-text hover:bg-fil hover:text-on-fil"
            >
              Run Going Live Setup
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass-card p-5 space-y-3">
            <h2 className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">OBS Scenes & Sources</h2>
            {!obs?.connected ? (
              <p className="m-0 text-[13px] text-mut">Connect OBS Studio above to switch scenes and toggle scene layers.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {(obs.scenes ?? []).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => void obsCall('/api/stream/obs/scene', { sceneName: sc }, `Switched to "${sc}"`)}
                      className={`rounded-lg px-3 py-1.5 text-[12.5px] transition-colors ${
                        sc === obs.currentScene ? 'bg-fil font-semibold text-on-fil' : 'surface-pill text-t2 hover:text-text'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
                {(obs.sources ?? []).length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-subtle">
                    {obs.sources!.map((src) => (
                      <div key={src.id} className="flex items-center justify-between rounded-lg bg-overlay/50 px-3 py-1.5 text-[12.5px]">
                        <span className="text-t2">{src.name}</span>
                        <button
                          type="button"
                          onClick={() => void obsCall('/api/stream/obs/source', {
                            sceneName: obs.currentScene || '',
                            sceneItemId: src.id,
                            enabled: !src.enabled,
                          }, `${src.name} ${!src.enabled ? 'shown' : 'hidden'}`)}
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] ${src.enabled ? 'bg-ok/15 text-ok' : 'bg-overlay text-mut'}`}
                        >
                          {src.enabled ? <><Eye size={11} /> Visible</> : <><EyeOff size={11} /> Hidden</>}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="glass-card p-5 space-y-3">
            <h2 className="m-0 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">OBS Audio Inputs</h2>
            {!obs?.connected || (obs.inputs ?? []).length === 0 ? (
              <p className="m-0 text-[13px] text-mut">
                {obs?.connected ? 'No OBS audio inputs reported.' : 'Audio channels appear automatically once OBS Studio is connected.'}
              </p>
            ) : (
              <div className="space-y-2">
                {obs.inputs!.map((inp, i) => {
                  const inName = inp.inputName || inp.name || `Input ${i + 1}`
                  return (
                    <div key={inName} className="flex items-center justify-between rounded-xl bg-overlay/60 px-3 py-2 text-[13px]">
                      <span className="text-text">{inName}</span>
                      <button
                        type="button"
                        onClick={() => void obsCall('/api/stream/obs/mute', { inputName: inName }, `Toggled mute for ${inName}`)}
                        className="surface-pill inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text"
                      >
                        <Mic size={12} /> Toggle Mute
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Megaphone size={13} className="text-fil" /> Go-Live Announcement
              </h2>
              <span className="text-[11px] text-mut">Confirmation required</span>
            </div>
            <textarea
              rows={2}
              value={announceText}
              onChange={(e) => setAnnounceText(e.target.value)}
              className="w-full resize-none rounded-xl border border-line bg-inset px-3 py-2 text-[13px] text-text outline-none focus:border-lst"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(['discord', 'telegram', 'twitch', 'kick'] as const).map((p) => {
                  const on = announceTargets.includes(p)
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setAnnounceTargets((prev) => on ? prev.filter((x) => x !== p) : [...prev, p])}
                      className={`rounded-full px-2.5 py-1 text-[11px] capitalize ${
                        on ? 'bg-fil/20 text-fil border border-fil/40' : 'surface-pill text-mut'
                      }`}
                    >
                      {p}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                disabled={!announceText.trim() || announceTargets.length === 0 || busy}
                onClick={() => setConfirm({
                  title: 'Send go-live announcement?',
                  body: `Post "${announceText.trim()}" to ${announceTargets.join(', ')}?`,
                  confirmLabel: 'Broadcast Announcement',
                  run: broadcastAnnouncements,
                })}
                className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-semibold text-on-fil disabled:opacity-40"
              >
                <Send size={12} /> Announce
              </button>
            </div>
          </div>

          <div className="glass-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="m-0 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <ShieldAlert size={13} className="text-fil" /> Twitch Moderation & Chat
              </h2>
              {kick?.connected && <span className="text-[11px] text-mut">Kick @{kick.channel}</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={modUser} onChange={(e) => setModUser(e.target.value)} disabled={!twitch?.connected}
                placeholder="Twitch username" className="rounded-xl border border-line bg-inset px-3 py-1.5 text-[12px] text-text outline-none disabled:opacity-45" />
              <input value={modReason} onChange={(e) => setModReason(e.target.value)} disabled={!twitch?.connected}
                placeholder="Reason" className="rounded-xl border border-line bg-inset px-3 py-1.5 text-[12px] text-text outline-none disabled:opacity-45" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={!twitch?.connected || !modUser.trim() || busy}
                onClick={() => setConfirm({
                  title: `Timeout @${modUser.trim()} for 5 minutes?`,
                  body: `Reason: ${modReason}`,
                  confirmLabel: 'Timeout User',
                  danger: true,
                  run: () => obsCall('/api/stream/twitch/moderate', { action: 'timeout', user: modUser.trim(), duration: 300, reason: modReason, confirmed: true }, `Timed out ${modUser.trim()}`),
                })}
                className="surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-t2 hover:text-text disabled:opacity-35">
                Timeout 5m
              </button>
              <button type="button" disabled={!twitch?.connected || !modUser.trim() || busy}
                onClick={() => setConfirm({
                  title: `Ban @${modUser.trim()} from Twitch chat?`,
                  body: 'This will permanently ban this user until unbanned.',
                  confirmLabel: 'Confirm Ban',
                  danger: true,
                  run: () => obsCall('/api/stream/twitch/moderate', { action: 'ban', user: modUser.trim(), reason: modReason, confirmed: true }, `Banned ${modUser.trim()}`),
                })}
                className="surface-pill rounded-lg px-2.5 py-1 text-[11.5px] text-dng hover:bg-dng/15 disabled:opacity-35">
                Ban User
              </button>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!chatMsg.trim()) return
                const txt = chatMsg.trim()
                setChatMsg('')
                void obsCall('/api/stream/announce', { platform: 'twitch', message: txt, confirmed: true }, 'Sent to Twitch chat')
              }}
            >
              <input
                value={chatMsg}
                onChange={(e) => setChatMsg(e.target.value)}
                disabled={!twitch?.connected}
                placeholder={twitch?.connected ? 'Send announcement to Twitch chat…' : 'Connect Twitch to post chat announcements'}
                className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-lst disabled:opacity-45"
              />
              <button type="submit" disabled={!twitch?.connected || !chatMsg.trim()} className="rounded-xl bg-fil px-3 py-1.5 text-[12px] font-semibold text-on-fil disabled:opacity-40">
                Send
              </button>
            </form>
          </div>
        </div>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="glass-card kl-modal-rise w-full max-w-[400px] space-y-4 p-5">
            <div className="flex items-start gap-2.5">
              {confirm.danger ? <AlertTriangle size={18} className="mt-0.5 shrink-0 text-dng" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-fil" />}
              <div>
                <h3 className="m-0 text-[15px] font-semibold text-text">{confirm.title}</h3>
                <p className="m-0 mt-1 text-[12.5px] leading-5 text-mut">{confirm.body}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className="surface-pill rounded-xl px-3.5 py-1.5 text-[12.5px] text-t2">Cancel</button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirm.run
                  setConfirm(null)
                  void fn()
                }}
                className={`rounded-xl px-4 py-1.5 text-[12.5px] font-semibold ${confirm.danger ? 'bg-dng text-white' : 'bg-fil text-on-fil'}`}
              >
                {confirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
