import { uiText } from '@/lib/uiText'
/**
 * NotchWindow subviews: closed pill rest face, approvals/alerts queue,
 * deck customization view, and inline quick chat view.
 */
import {
  AppWindow, ArrowLeft, Bell, Check, Eye, EyeOff, Film, LayoutGrid, MessageSquare, Mic, MicOff,
  MonitorOff, MousePointerClick, MoveLeft, MoveRight, Play, Plus, RotateCcw, RotateCw,
  SlidersHorizontal, Sparkles, Square, Timer, Trash2, Undo2, Volume2, VolumeX, X,
} from 'lucide-react'
import { useState } from 'react'
import { ask } from '@/audio/voiceEngine'
import { play } from '@/audio/sfx'
import { FixButton } from '@/components/FixButton'
import { kalki, type GuideState, type LiveCopilotState, type Prefs, type SidecarState, type VoiceState } from '@/lib/bridge'
import type { Status } from '@/state/store'
import type { PetProfile } from '../../../shared/pets'
import { Bolt } from '@/pet/Bolt'
import { AppSceneArt, type AppSceneData } from './AppScenes'
import {
  type AlertItem, type ApprovalItem, formatSeconds, IconButton, NOTCH_TILE_CATALOG, type NowPlaying,
  voiceWords, Waveform,
} from './NotchPrimitives'

export function NotchRestFace(p: {
  open: boolean
  restKind: string
  showRibbon: boolean
  live: boolean
  voice: VoiceState
  liveCopilot?: LiveCopilotState | null
  replyRibbon: string
  guide: GuideState
  undoOffer: { id: string; action: string; until: number } | null
  undoNote: string
  undoNow: (id: string) => Promise<void>
  burst: { text: string; count: number } | null
  sceneOn: boolean
  scene: AppSceneData | null
  prefs: Prefs | null
  focusActive: boolean
  focus: Status['focus']
  focusSec: number
  focusRingR: number
  focusRingCirc: number
  focusProgress: number
  nextTimer: NonNullable<Status['timers']>[number] | undefined
  timerLeft: number
  timerText: string
  showMediaPill: boolean
  docked: boolean
  pet: PetProfile
  media: NowPlaying | null
  isVideoMedia: boolean
  artTint: string | null
  cinemaQuiet: boolean
  appVol: { text: string; until: number } | null
  lyricLine: string
  badge: { text: string; dot: string; tone: string }
}) {
  const {
    open, restKind, showRibbon, live, voice, liveCopilot, replyRibbon, guide, undoOffer, undoNote, undoNow,
    burst, sceneOn, scene, prefs, focusActive, focus, focusSec, focusRingR, focusRingCirc,
    focusProgress, nextTimer, timerLeft, timerText, showMediaPill, docked, pet, media,
    isVideoMedia, artTint, cinemaQuiet, appVol, lyricLine, badge,
  } = p

  return (
    <div aria-hidden={open} inert={open} className={`notch-face absolute inset-0 flex items-center justify-center gap-1.5 px-2.5 ${open ? 'is-hidden' : ''}`}>
      <div key={restKind} data-activity={restKind} className="notch-morph flex w-full min-w-0 items-center justify-center gap-1.5">
        {showRibbon ? (
          <>
            {live
              ? <Waveform level={voice.level} phase={voice.phase} bars={8} />
              : <span className={`size-1.5 shrink-0 rounded-full ${voice.phase === 'error' ? 'n-dot-dng' : 'n-dot-accent'}`} aria-hidden="true" />}
            <span className="n-text truncate text-[10.5px] font-medium" role="status">
              {replyRibbon || (voice.phase === 'speaking' && voice.reply ? voice.reply : voice.heard || voiceWords(voice))}
            </span>
          </>
        ) : guide.active ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="notch-guide-dot n-dot-accent size-1.5 shrink-0 rounded-full" aria-hidden="true" />
            <span className="n-accent-text truncate text-[10.5px] font-medium" role="status">
              Step {guide.stepIndex ?? 1}{guide.targetLabel ? ` · ${guide.targetLabel}` : ' · Scanning…'}
            </span>
          </div>
        ) : liveCopilot?.active ? (
          <div className="flex min-w-0 items-center gap-1.5" role="status">
            <span className="n-dot-ok size-1.5 shrink-0 rounded-full animate-pulse" aria-hidden="true" />
            <Mic size={10} className="n-accent-solid shrink-0" aria-hidden="true" />
            <span className="n-text truncate text-[10.5px] font-medium">
              Live{liveCopilot.streamingScreen ? ' + Screen' : ''} · {liveCopilot.phase === 'speaking' ? 'Speaking' : liveCopilot.phase === 'connecting' ? 'Connecting…' : 'Listening'}
            </span>
          </div>
        ) : undoOffer || undoNote ? (
          <div className="flex w-full min-w-0 items-center justify-between gap-2 px-0.5">
            <span className="n-text flex min-w-0 items-center gap-1.5 truncate text-[10.5px]" role="status">
              <span className="n-dot-ok size-1.5 shrink-0 rounded-full" aria-hidden="true" />
              <span className="truncate">{undoNote || undoOffer?.action}</span>
            </span>
            {undoOffer && !undoNote && (
              <button type="button" onClick={(e) => { e.stopPropagation(); void undoNow(undoOffer.id) }}
                aria-label={`Undo: ${undoOffer.action}`}
                className="n-btn-soft flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold">
                <Undo2 size={10} /> Undo
              </button>
            )}
          </div>
        ) : burst ? (
          <div key={`${burst.count}:${burst.text}`} className="notch-notice flex min-w-0 items-center gap-1.5">
            <span className="n-dot-accent size-1.5 shrink-0 rounded-full" aria-hidden="true" />
            <span className="n-accent-text truncate text-[10.5px]" role="status">
              {burst.count > 1 ? `${burst.count} notices · ${burst.text}` : burst.text}
            </span>
          </div>
        ) : sceneOn && scene ? (
          <AppSceneArt scene={scene} still={Boolean(prefs?.lowEndMode)} />
        ) : focusActive ? (
          <div className="flex w-full min-w-0 items-center justify-between gap-2 px-0.5" role="status">
            <div className="flex min-w-0 items-center gap-1.5">
              <svg className="size-4 shrink-0 -rotate-90" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r={focusRingR} fill="none" stroke="var(--n-hair)" strokeWidth="2" />
                <circle
                  className="notch-focus-progress"
                  cx="8"
                  cy="8"
                  r={focusRingR}
                  fill="none"
                  stroke={focus?.paused ? 'var(--n-faint)' : focus?.phase === 'break' ? 'var(--n-ok)' : 'var(--n-accent)'}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={focusRingCirc}
                  strokeDashoffset={focusRingCirc * (1 - focusProgress)}
                />
              </svg>
              <span className="n-t2 truncate text-[10px] font-medium">
                {focus?.paused
                  ? 'Paused'
                  : focus?.mode === 'pomodoro'
                    ? `C${focus.cycle ?? 1} · ${focus.phase === 'break' ? 'Break' : 'Work'}`
                    : focus?.label || 'Focus'}
              </span>
            </div>
            <span className={`font-mono text-[11px] font-semibold tabular-nums ${focus?.paused ? 'n-mut' : 'n-accent-text'}`}>
              {formatSeconds(focusSec)}
            </span>
          </div>
        ) : nextTimer && !showMediaPill ? (
          <div className="flex w-full min-w-0 items-center justify-between gap-2 px-0.5" role="timer" aria-label={`${nextTimer.label ? `${nextTimer.label} timer` : 'Timer'}, ${formatSeconds(timerLeft)} left`}>
            <div className="flex min-w-0 items-center gap-1.5">
              <Timer size={12} className="n-accent-solid shrink-0" aria-hidden="true" />
              <span className="n-t2 truncate text-[10px] font-medium">{nextTimer.label || 'Timer'}</span>
            </div>
            <span className="n-accent-text font-mono text-[11px] font-semibold tabular-nums">{formatSeconds(timerLeft)}</span>
          </div>
        ) : docked ? (
          <button type="button" onPointerDown={(e) => { if (e.button === 0) { play('petPop'); kalki().pet.pullOut() } }}
            title="Drag companion out"
            aria-label="Drag companion out of the notch"
            className="notch-dock-pet flex items-center gap-1.5 px-2">
            {!open && <Bolt pose="sleep" size={24} headOnly paused species={pet.species} outfit={pet.outfit} />}
            <span className="n-accent-text font-mono text-[9.5px] tracking-wider">{pet.name} · drag out</span>
          </button>
        ) : showMediaPill && media ? (
          <div className="flex w-full min-w-0 items-center gap-2 px-0.5">
            {media?.thumbnail
              ? (
                <div className={`notch-disc size-5 shrink-0 ${!isVideoMedia ? 'notch-art-spin' : ''}`}>
                  <img src={media.thumbnail} alt="" className="size-full object-cover" />
                </div>
              )
              : <span className={`grid size-5 shrink-0 place-items-center rounded-full ring-1 ring-[var(--n-hair)] ${
                  isVideoMedia ? 'n-pill n-accent-solid' : 'notch-art-spin text-[var(--n-on-accent)]'
                }`} style={isVideoMedia ? undefined : { background: artTint ? `rgb(${artTint})` : 'var(--n-accent)' }} aria-hidden="true">
                  {isVideoMedia ? <Film size={9} /> : <Play size={8} fill="currentColor" />}
                </span>}
            <div key={`${media.title}|${media.artist}`} className="notch-track-enter min-w-0 flex-1 leading-tight">
              <p className="n-text m-0 truncate text-[10.5px] font-medium">{media.title}</p>
              <p className="n-mut m-0 truncate text-[8.5px]">
                {cinemaQuiet && isVideoMedia
                  ? `${media?.source || 'Cinema'} · Quiet`
                  : appVol?.text || (nextTimer ? `Timer ${timerText}` : '') || lyricLine || media.artist || media.source || 'Media'}
              </p>
            </div>
            {!isVideoMedia && (
              <span className="notch-eq-5" aria-hidden="true">
                <span className="notch-eq-bar" />
                <span className="notch-eq-bar" />
                <span className="notch-eq-bar" />
                <span className="notch-eq-bar" />
                <span className="notch-eq-bar" />
                <span className="notch-eq-bar" />
              </span>
            )}
          </div>
        ) : (
          <span className={`notch-status-dot size-1.5 rounded-full ${badge.dot}`} aria-label={badge.text} />
        )}
      </div>
    </div>
  )
}

export function NotchApprovalsView(p: {
  approvals: ApprovalItem[]
  alerts: AlertItem[]
  unackedAlerts: number
  onBack: () => void
  onDecideApproval: (id: string, decision: 'approve' | 'deny') => Promise<void>
  onAckAlert: (id: string) => Promise<void>
  onDismissAlert: (id: string) => Promise<void>
  onAckAllAlerts: () => Promise<void>
  onClearAllAlerts: () => Promise<void>
}) {
  const { approvals, alerts, unackedAlerts, onBack, onDecideApproval, onAckAlert, onDismissAlert, onAckAllAlerts, onClearAllAlerts } = p
  return (
    <div className="notch-tile notch-tab-in flex min-h-0 flex-1 flex-col rounded-[12px] p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="n-t2 hover:n-text inline-flex items-center gap-1 text-[11px]">
          <ArrowLeft size={12} /> Back
        </button>
        <span className="n-mut truncate font-mono text-[10px] uppercase tracking-wider">
          Approvals ({approvals.length}) · Alerts ({alerts.length})
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {unackedAlerts > 0 && (
            <button type="button" onClick={() => void onAckAllAlerts()} className="n-pill hover:n-text rounded px-1.5 py-0.5 text-[9.5px] font-medium">
              Read all
            </button>
          )}
          {alerts.length > 0 && (
            <button type="button" onClick={() => void onClearAllAlerts()} className="n-chip-dng rounded px-1.5 py-0.5 text-[9.5px] font-semibold">
              Clear all
            </button>
          )}
          <button type="button" onClick={() => void kalki().showMain('alerts')} className="n-accent-text text-[10px] hover:underline">
            All →
          </button>
        </div>
      </div>
      <div className="scroll-quiet flex-1 space-y-1.5 overflow-y-auto">
        {approvals.length === 0 && alerts.length === 0 ? (
          <div className="n-faint grid h-full place-items-center text-[11.5px]">No pending approvals or alerts right now.</div>
        ) : (
          <>
            {approvals.map((a) => (
              <div key={a.id} className="n-pill flex items-center justify-between gap-2 rounded-lg p-2">
                <span className="n-text min-w-0 flex-1 text-[11px] leading-4">{a.description}</span>
                <div className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => void onDecideApproval(a.id, 'approve')}
                    className="n-btn-accent inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold">
                    <Check size={10} /> Allow
                  </button>
                  <button type="button" onClick={() => void onDecideApproval(a.id, 'deny')}
                    className="n-pill inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px]">
                    <X size={10} /> Deny
                  </button>
                </div>
              </div>
            ))}
            {alerts.map((al) => (
              <div key={al.id} className={`n-pill flex items-center justify-between gap-2 rounded-lg p-2 ${al.acknowledged ? 'opacity-65' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className="n-text truncate text-[11px] font-medium">{al.title || 'System notice'}</div>
                  {al.message && <div className="n-mut line-clamp-2 text-[10px] leading-3.5">{al.message}</div>}
                </div>
                <div className="flex shrink-0 gap-1">
                  {!al.acknowledged && (
                    <button type="button" onClick={() => void onAckAlert(al.id)} title="Acknowledge"
                      className="n-btn-accent inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold">
                      <Check size={9} /> Ack
                    </button>
                  )}
                  <button type="button" onClick={() => void onDismissAlert(al.id)} title="Dismiss"
                    className="n-pill inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px]">
                    <X size={9} />
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  )
}

export function NotchCustomizeView(p: {
  prefs: Prefs | null
  setPrefs: (p: Prefs) => void
  visibleTiles: string[]
  restoreDefaultLayout: () => void
  setCustomizing: (v: boolean) => void
  toggleDeckTile: (id: string) => void
  moveTile: (id: string, dir: -1 | 1) => void
  customShortcuts: NonNullable<Prefs['notchCustomShortcuts']>
  onSaveShortcuts: (next: NonNullable<Prefs['notchCustomShortcuts']>) => void
}) {
  const {
    prefs, setPrefs, visibleTiles, restoreDefaultLayout, setCustomizing, toggleDeckTile,
    moveTile, customShortcuts, onSaveShortcuts,
  } = p
  const [newShortLabel, setNewShortLabel] = useState('')
  const [newShortTarget, setNewShortTarget] = useState('')
  const addShortcut = () => {
    const label = newShortLabel.trim()
    const target = newShortTarget.trim()
    if (!label || !target) return
    setNewShortLabel('')
    setNewShortTarget('')
    onSaveShortcuts([...customShortcuts, { label, target }].slice(0, 8))
  }
  const removeShortcut = (idx: number) => onSaveShortcuts(customShortcuts.filter((_, i) => i !== idx))
  return (
    <div className="notch-tile notch-tab-in flex min-h-0 flex-1 flex-col gap-2 rounded-[12px] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="n-t2 font-mono text-[10px] uppercase tracking-wider">Customize Deck ({visibleTiles.length}/12)</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void kalki().prefs.set({ notchPositionMode: prefs?.notchPositionMode === 'desktop' ? 'notch' : 'desktop' }).then(setPrefs)}
            className="n-pill rounded-md px-2 py-0.5 text-[10px]"
          >
            Mode: {prefs?.notchPositionMode === 'desktop' ? 'Desktop' : 'Notch'}
          </button>
          <button type="button" onClick={restoreDefaultLayout} className="n-pill inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px]">
            <RotateCcw size={9} /> Reset
          </button>
          <button type="button" onClick={() => setCustomizing(false)} className="n-btn-accent rounded-md px-2.5 py-0.5 text-[10.5px] font-semibold">Done</button>
        </div>
      </div>
      <div className="scroll-quiet flex-1 space-y-2 overflow-y-auto pr-1">
        <div className="grid grid-cols-3 gap-1">
          {NOTCH_TILE_CATALOG.map((t) => {
            const idx = visibleTiles.indexOf(t.id)
            const active = idx >= 0
            return (
              <div key={t.id} className={`flex items-center justify-between rounded-lg px-2 py-1 text-[10px] transition-colors ${
                active ? 'n-pill-active shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb,243_185_104)/0.45)]' : 'n-pill opacity-65'
              }`}>
                <button type="button" onClick={() => toggleDeckTile(t.id)} className="flex-1 truncate text-left">{uiText(t.label)}</button>
                {active && (
                  <div className="ml-1 flex items-center gap-0.5">
                    <button type="button" aria-label={`Move ${t.label} earlier`} onClick={() => moveTile(t.id, -1)} className="n-pill rounded p-0.5"><MoveLeft size={9} /></button>
                    <button type="button" aria-label={`Move ${t.label} later`} onClick={() => moveTile(t.id, 1)} className="n-pill rounded p-0.5"><MoveRight size={9} /></button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="border-t border-[var(--n-hair)] pt-1.5">
          <div className="n-mut mb-1 flex items-center justify-between text-[9.5px] uppercase tracking-wider">
            <span>Custom Shortcuts</span>
          </div>
          <div className="mb-1 flex flex-wrap gap-1">
            {customShortcuts.map((s, i) => (
              <span key={`${s.label}-${i}`} className="n-pill inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px]">
                {s.label}
                <button type="button" onClick={() => removeShortcut(i)} aria-label="Remove shortcut" className="n-mut hover:n-text"><Trash2 size={8} /></button>
              </span>
            ))}
          </div>
          <div className="flex gap-1">
            <input value={newShortLabel} onChange={(e) => setNewShortLabel(e.target.value)}
              onMouseDown={() => kalki().overlay.focus(true)}
              onFocus={() => { kalki().overlay.focus(true); window.dispatchEvent(new CustomEvent('kalki:notch-input-focus', { detail: true })) }}
              onBlur={() => window.dispatchEvent(new CustomEvent('kalki:notch-input-focus', { detail: false }))}
              placeholder="Label" className="n-input w-24 rounded px-1.5 py-0.5 text-[10px] outline-none" />
            <input value={newShortTarget} onChange={(e) => setNewShortTarget(e.target.value)}
              onMouseDown={() => kalki().overlay.focus(true)}
              onFocus={() => { kalki().overlay.focus(true); window.dispatchEvent(new CustomEvent('kalki:notch-input-focus', { detail: true })) }}
              onBlur={() => window.dispatchEvent(new CustomEvent('kalki:notch-input-focus', { detail: false }))}
              placeholder="route:planner or https://..." className="n-input min-w-0 flex-1 rounded px-1.5 py-0.5 text-[10px] outline-none" />
            <button type="button" onClick={addShortcut} className="n-pill inline-flex items-center gap-0.5 rounded px-2 py-0.5 text-[10px]">
              <Plus size={9} /> Add
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function NotchTopToolbar(p: {
  badge: { text: string; dot: string; tone: string }
  sidecar: SidecarState
  restarting: boolean
  handleRestartService: () => Promise<void>
  tab: 'grid' | 'chat' | 'approvals'
  setTab: React.Dispatch<React.SetStateAction<'grid' | 'chat' | 'approvals'>>
  customizing: boolean
  setCustomizing: React.Dispatch<React.SetStateAction<boolean>>
  docked: boolean
  open: boolean
  pet: PetProfile
  voice: VoiceState
  status: Status | null
  prefs: Prefs | null
  setPrefs: (p: Prefs) => void
  micMuted: boolean
  pendingCount: number
  unackedAlerts: number
}) {
  const {
    badge, sidecar, restarting, handleRestartService, tab, setTab, customizing, setCustomizing,
    docked, open, pet, voice, status, prefs, setPrefs, micMuted, pendingCount, unackedAlerts,
  } = p
  return (
    <div className="mb-2 flex items-center gap-1">
      <span className={`n-pill inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider ${badge.tone}`}>
        <span className={`notch-status-dot size-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />{badge.text}
      </span>
      {sidecar.phase === 'failed' && (
        <button type="button" onClick={() => void handleRestartService()} disabled={restarting}
          className="n-chip-dng inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-medium">
          <RotateCw size={9} className={restarting ? 'animate-spin' : ''} /> {restarting ? 'Restarting…' : 'Restart'}
        </button>
      )}
      <IconButton label="Open KALKI" onClick={() => kalki().showMain()}><AppWindow size={11} /></IconButton>
      {tab === 'grid' && (
        <IconButton label="Customize deck tiles" active={customizing} onClick={() => setCustomizing((c) => !c)}><SlidersHorizontal size={11} /></IconButton>
      )}
      {docked && open && (
        <button type="button" onPointerDown={(e) => { if (e.button === 0) { play('petPop'); kalki().pet.pullOut() } }}
          title="Drag companion out" className="n-btn-soft flex h-6 items-center gap-1 overflow-hidden rounded-full pl-1 pr-2 text-[10px] font-medium">
          <Bolt pose="sleep" size={20} headOnly paused species={pet.species} outfit={pet.outfit} />Pop out
        </button>
      )}
      <div className="ml-auto flex items-center gap-1">
        {(voice.phase === 'speaking' || status?.speaking) && (
          <IconButton label="Stop talking" onClick={() => void kalki().voice.stop()}><Square size={9} fill="currentColor" /></IconButton>
        )}
        <IconButton label={prefs?.speechMuted ? 'Unmute KALKI voice' : 'Mute KALKI voice'} active={!!prefs?.speechMuted}
          onClick={() => void kalki().prefs.set({ speechMuted: !prefs?.speechMuted }).then(setPrefs)}>
          {prefs?.speechMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
        </IconButton>
        <IconButton label={prefs?.notchContentProtected ? 'Hidden from screen share (click to show)' : 'Hide notch from screen share'}
          active={!!prefs?.notchContentProtected}
          onClick={() => void kalki().prefs.set({ notchContentProtected: !prefs?.notchContentProtected }).then(setPrefs)}>
          <MonitorOff size={11} />
        </IconButton>
        {status?.listenerOnline && (
          <IconButton label={micMuted ? 'Resume wake listener' : 'Pause wake listener'} active={micMuted}
            onClick={() => void kalki().post(micMuted ? '/api/listener/resume' : '/api/listener/pause', {})}>
            {micMuted ? <MicOff size={11} /> : <Mic size={11} />}
          </IconButton>
        )}
        <IconButton label={prefs?.petVisible ? 'Hide companion' : 'Show companion'} onClick={() => void kalki().prefs.set({ petVisible: !prefs?.petVisible, companionVisibility: prefs?.petVisible ? 'hidden' : 'always' })}>
          {prefs?.petVisible ? <Eye size={11} /> : <EyeOff size={11} />}
        </IconButton>
        <IconButton label="Approvals & Alerts" badge={pendingCount + unackedAlerts} active={tab === 'approvals'}
          onClick={() => { setCustomizing(false); setTab((t) => (t === 'approvals' ? 'grid' : 'approvals')) }}>
          <Bell size={11} />
        </IconButton>
        <div className="flex rounded-full p-0.5" style={{ background: 'var(--n-pill)' }} role="tablist" aria-label="Notch view"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault(); setCustomizing(false); setTab((prev) => (prev === 'grid' ? 'chat' : 'grid'))
            }
          }}>
          {([['grid', 'Tiles', LayoutGrid], ['chat', 'Chat', MessageSquare]] as const).map(([id, name, Icon]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} aria-label={name} tabIndex={tab === id ? 0 : -1}
              onClick={() => { setCustomizing(false); setTab(id) }}
              className={`grid size-5.5 place-items-center rounded-full ${tab === id ? 'n-pill-active n-text' : 'n-mut hover:n-text'}`}><Icon size={11} /></button>
          ))}
        </div>
      </div>
    </div>
  )
}

export function NotchGuideBanner({ guide }: { guide: GuideState }) {
  if (!guide.active) return null
  const isPaused = guide.status === 'paused'
  const stepNum = guide.stepIndex ?? 1
  const maxSteps = guide.maxAutoSteps ?? 8
  const stepText = guide.autoRun || isPaused ? `Step ${stepNum} / ${maxSteps}` : `Step ${stepNum}`
  const msg = isPaused ? (guide.pauseReason || 'Paused · Review required.') : (guide.instruction || 'Scanning…')
  return (
    <div className="notch-tile notch-tab-in mb-1.5 flex items-center gap-1.5 rounded-xl px-2.5 py-1">
      <MousePointerClick size={12} className={`${isPaused ? 'text-amber-300' : 'n-accent-solid'} shrink-0`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <span className={`${isPaused ? 'text-amber-300' : 'n-accent-solid'} font-mono text-[9.5px] uppercase tracking-wider`}>
          {stepText}{guide.targetLabel ? ` · ${guide.targetLabel}` : ''}
        </span>
        <p className="n-text m-0 truncate text-[10.5px]" title={msg}>{msg}</p>
      </div>
      {isPaused ? (
        <button type="button" onClick={() => void kalki().guide?.resume?.()} className="n-btn-accent rounded-md px-2 py-0.5 text-[9.5px] font-semibold hover:opacity-90">Resume</button>
      ) : (
        <>
          {guide.status === 'pointing' && (
            <button type="button" onClick={() => void kalki().guide?.clickStep?.()} className="n-btn-accent rounded-md px-2 py-0.5 text-[9.5px] font-semibold hover:opacity-90">Click</button>
          )}
          <button type="button" onClick={() => void kalki().guide?.setAutoRun?.(!guide.autoRun)} className={`rounded-md px-2 py-0.5 text-[9.5px] font-medium ${guide.autoRun ? 'n-chip-ok' : 'n-pill'}`}>
            {guide.autoRun ? 'Auto ON' : 'Auto'}
          </button>
          <button type="button" onClick={() => void kalki().guide?.next()} className="n-pill rounded-md px-1.5 py-0.5 text-[9.5px] font-medium">Next</button>
        </>
      )}
      <button type="button" onClick={() => void kalki().guide?.stop()} className="n-chip-dng rounded-md px-1.5 py-0.5 text-[9.5px] font-medium hover:opacity-85">Stop</button>
    </div>
  )
}

export function NotchChatView(p: {
  voice: VoiceState
  liveCopilot?: LiveCopilotState | null
  replyRibbon: string
  live: boolean
  talkLabel: string
  ready: boolean
}) {
  const { voice, liveCopilot, replyRibbon, live, talkLabel, ready } = p
  const [question, setQuestion] = useState('')
  const copilotLive = Boolean(liveCopilot?.active)
  const send = () => {
    const q = question.trim()
    if (!q) return
    setQuestion('')
    if (copilotLive && kalki().live) {
      void kalki().live!.sendText(q)
      return
    }
    void ask(q)
  }
  return (
    <div className="notch-tile notch-tab-in flex min-h-0 flex-1 flex-col rounded-[12px] p-2.5">
      {copilotLive && (
        <div className="mb-1.5 flex items-center justify-between gap-1.5 rounded-lg bg-emerald-500/12 px-2 py-1 text-[10px]">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-emerald-300">
            <span className="n-dot-ok size-1.5 shrink-0 rounded-full animate-pulse" aria-hidden="true" />
            <span className="truncate">
              Live{liveCopilot?.streamingScreen ? ' + Screen' : ''} · {liveCopilot?.phase}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {liveCopilot?.phase === 'speaking' && (
              <button type="button" onClick={() => void kalki().live?.bargeIn()} className="n-pill rounded px-1.5 py-0.5 text-[9.5px] font-medium">
                Interrupt
              </button>
            )}
            <button type="button" onClick={() => void kalki().live?.stop()} className="n-chip-dng rounded px-1.5 py-0.5 text-[9.5px] font-semibold">
              Stop
            </button>
          </div>
        </div>
      )}
      <div className="scroll-quiet flex-1 space-y-2 overflow-y-auto text-[11.5px] leading-4.5">
        {copilotLive && (liveCopilot?.transcript || liveCopilot?.replyText) ? (
          <>
            {liveCopilot?.transcript && <p className="n-pill n-text m-0 ml-auto w-fit max-w-[82%] rounded-xl px-2.5 py-1">{liveCopilot.transcript}</p>}
            {liveCopilot?.replyText && <p className="n-t2 m-0 max-w-[92%]">{liveCopilot.replyText}</p>}
          </>
        ) : voice.heard || voice.reply || replyRibbon ? (
          <>
            {voice.heard && <p className="n-pill n-text m-0 ml-auto w-fit max-w-[82%] rounded-xl px-2.5 py-1">{voice.heard}</p>}
            {(voice.reply || replyRibbon) && <p className="n-t2 m-0 max-w-[92%]">{voice.reply || replyRibbon}</p>}
            {!live && <FixButton text={voice.reply || replyRibbon} onRetry={voice.heard ? () => void ask(voice.heard || '') : undefined} className="!px-2 !py-0.5 !text-[10.5px]" />}
          </>
        ) : (
          <div className="n-faint grid h-full place-items-center text-center">
            <div><Sparkles size={16} className="mx-auto mb-1" />Ask anything, or {talkLabel.toLowerCase()}.</div>
          </div>
        )}
      </div>
      <form className="mt-1.5 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); send() }}>
        <label htmlFor="notch-ask" className="sr-only">Ask KALKI</label>
        <input id="notch-ask" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask KALKI anything…"
          onMouseDown={() => kalki().overlay.focus(true)}
          onFocus={() => { kalki().overlay.focus(true); window.dispatchEvent(new CustomEvent('kalki:notch-input-focus', { detail: true })) }}
          onBlur={() => window.dispatchEvent(new CustomEvent('kalki:notch-input-focus', { detail: false }))}
          className="n-input min-w-0 flex-1 rounded-lg px-2.5 py-1 text-[11.5px] outline-none" />
        <button type="submit" disabled={!question.trim() || !ready} className="n-btn-accent rounded-lg px-3 text-[11px] font-semibold disabled:opacity-40">Ask</button>
      </form>
    </div>
  )
}
