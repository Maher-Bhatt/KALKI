import { useUiLanguage } from '@/lib/uiText'
/**
 * The Dynamic Island Notch & Quick Access Command Centre:
 * - Slim floating pill at rest with synced voice ribbon, music status & sleeping pet dock
 * - Expanded Bento command panel supporting 12 customizable tiles + Focus & Next Up
 * - Add/remove/reorder tiles, edit custom shortcuts, switch Notch vs Desktop mode & restore defaults
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { SCENE_MS, type AppSceneData } from './AppScenes'
import { deckHeight, packDeck } from './deckLayout'
import { IDLE_VOICE, kalki, type GuideState, type LiveCopilotState, type Prefs, type VoiceState } from '@/lib/bridge'
import {LiveShaderArt} from '../components/scenes/LiveShaderScenes'
import { applyTheme, getActiveLiveSpec, subscribeActiveLive } from '@/lib/theme'
import { isVideoMediaKind, shouldShowNotchMediaPill } from '../../../shared/theme'
import { usePlan, usePlanSync } from '@/lib/plan'
import { useActivePet } from '@/lib/pets'
import { computeFocusRemainingSec, startStore, useStore } from '@/state/store'
import { ask, startVoiceEngine } from '@/audio/voiceEngine'
import { play, setQuietMode, setSoundsEnabled } from '@/audio/sfx'
import { SceneArt } from '@/components/SceneBackdrop'
import {
  type AlertItem, type ApprovalItem, computeNotchBadge, computeVoicePhaseClass,
  DEFAULT_TILES, formatSeconds, isNotchCinemaQuiet, type LyricRow, NOTCH_TILE_CATALOG, type NowPlaying,
  type TaskItem, useArtTint, useRootScene,
} from './NotchPrimitives'
import { NotchTilesDeck } from './NotchTilesDeck'
import { NotchApprovalsView, NotchChatView, NotchCustomizeView, NotchGuideBanner, NotchRestFace, NotchTopToolbar } from './NotchViews'
import {
  computeRestSize,
  initialNotchFsmState,
  isNotchExpanded,
  nextNotchCloseDurationMs,
  reduceNotchFsm,
} from './notchFsm'
import { useNotchClipsAndShelf, useNotchQuickSystem } from './useNotchUtilities'
import './notch.css'

export { NOTCH_TILE_CATALOG }

const MEDIA_PEEK_MS = 2000
const CLOSE_GRACE_MS = 280
const POST_REPLY_HOLD_MS = 3400
const PANEL = { width: 556, height: 424 }

export function NotchWindow() {
  useUiLanguage()
  const [fsm, dispatch] = useReducer(reduceNotchFsm, undefined, initialNotchFsmState)
  const open = isNotchExpanded(fsm.phase)
  const closing = fsm.phase === 'closing'
  const fsmRef = useRef(fsm)
  fsmRef.current = fsm
  const shellRef = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<'grid' | 'chat' | 'approvals'>('grid')
  const [customizing, setCustomizing] = useState(false)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [liveCopilot, setLiveCopilot] = useState<LiveCopilotState | null>(null)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [installedThemes, setInstalledThemes] = useState<import('@/lib/theme').CustomThemeManifest[]>([])
  const sidecarPhase = useStore((s) => s.sidecar.phase)
  usePlanSync(sidecarPhase === 'ready')
  const { plan, ownedMarketplaceIds } = usePlan()
  const ownershipKey = JSON.stringify([plan,...ownedMarketplaceIds])
  useEffect(()=>{
    let current=true
    void kalki().themes?.list().then(items=>{if(current)setInstalledThemes(items??[])})
      .catch(()=>{if(current)setInstalledThemes([])})
    return ()=>{current=false}
  },[ownershipKey])
  useEffect(() => { if (prefs) applyTheme(prefs, plan, installedThemes, ownedMarketplaceIds) }, [prefs, plan, installedThemes, ownedMarketplaceIds])
  useEffect(() => {
    const k = kalki()
    return k.themes?.onChanged((items) => setInstalledThemes(items ?? []))
  }, [])
  const pet = useActivePet(prefs)
  const themeScene = useRootScene()
  const [wall,setWall] = useState(getActiveLiveSpec)
  useEffect(()=>subscribeActiveLive(setWall),[])
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const setOpenCompat = useCallback((want: boolean) => {
    if (want) dispatch({ type: 'pointerEnter' })
    else dispatch({ type: 'closeRequest', force: true })
  }, [])
  const { clipText, clips, copiedId, copyClip, shelf, setShelf, fileDrag, dropOnShelf } = useNotchClipsAndShelf(open, setOpenCompat)
  const isMusicPlaying = media?.status === 'Playing' && !!media.title && media.title !== 'Nothing playing'
  const { sys, sysBusy, loadSys, sysAction, appVol, onMusicWheel } = useNotchQuickSystem(isMusicPlaying, media)

  const [undoOffer, setUndoOffer] = useState<{ id: string; action: string; until: number } | null>(null)
  useEffect(() => {
    if (!undoOffer) return
    const t = setTimeout(() => setUndoOffer(null), Math.max(0, undoOffer.until - Date.now()))
    return () => clearTimeout(t)
  }, [undoOffer])
  const [undoNote, setUndoNote] = useState('')
  const undoNow = async (id: string) => {
    setUndoOffer(null)
    const r = await kalki().post<{ ok?: boolean; error?: string }>('/api/undo', { id }).catch(() => null)
    setUndoNote(r?.ok && r.data?.ok !== false ? 'Undone' : (r?.data?.error || "Couldn't undo that"))
    window.setTimeout(() => setUndoNote(''), 2200)
  }

  const touringRef = useRef(false)
  useEffect(() => {
    return kalki().tour?.onStep(({ step, text }) => {
      touringRef.current = step !== 'done'
      if (normalizeTimer.current) { clearTimeout(normalizeTimer.current); normalizeTimer.current = null }
      if (step === 'notch-open') {
        setTab('grid')
        dispatch({ type: 'setPin', key: 'tourOpen', value: true })
        window.setTimeout(() => {
          dispatch({ type: 'setPin', key: 'tourOpen', value: false })
        }, 3600)
        return
      }
      if (step === 'done') {
        dispatch({ type: 'setPin', key: 'tourOpen', value: false })
        setReplyRibbon('')
        return
      }
      if (text) {
        dispatch({ type: 'closeRequest', force: true })
        setReplyRibbon(text)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [burst, setBurst] = useState<{ text: string; count: number } | null>(null)
  const [scene, setScene] = useState<AppSceneData | null>(null)
  const [beat, setBeat] = useState<{ period: number; delay: number; at: number } | null>(null)
  useEffect(() => {
    if (!beat) return
    const t = window.setTimeout(() => setBeat(null), 6000)
    return () => window.clearTimeout(t)
  }, [beat])
  const sceneBlockedRef = useRef(false)
  useEffect(() => kalki().onAppScene?.((s) => { if (!touringRef.current && !sceneBlockedRef.current) setScene(s) }), [])
  useEffect(() => {
    if (!scene) return
    const t = window.setTimeout(() => setScene(null), SCENE_MS)
    return () => window.clearTimeout(t)
  }, [scene])

  const [watchingScreen, setWatchingScreen] = useState<string | null>(null)
  const [guide, setGuide] = useState<GuideState>({ active: false })
  const [replyRibbon, setReplyRibbon] = useState('')
  const [activeMode, setActiveMode] = useState<string | null>(null)
  const [restarting, setRestarting] = useState(false)
  const [focusSec, setFocusSec] = useState(0)
  const [clock, setClock] = useState(() => Date.now())
  const [lyricRows, setLyricRows] = useState<LyricRow[]>([])
  const [seekDraft, setSeekDraft] = useState<number | null>(null)
  const mediaAt = useRef(Date.now())
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastBurstAt = useRef(0)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastTouchUntil = useRef(0)
  const normalizeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const voiceWasActive = useRef(false)
  const cinemaQuietRef = useRef(false)
  const prefsRef = useRef<Prefs | null>(null)
  const status = useStore((s) => s.status)
  const sidecar = useStore((s) => s.sidecar)
  const focusServerOffsetSec = useStore((s) => s.focusServerOffsetSec)
  const startFocus = useStore((s) => s.startFocus)
  const pauseFocus = useStore((s) => s.pauseFocus)
  const resumeFocus = useStore((s) => s.resumeFocus)
  const extendFocus = useStore((s) => s.extendFocus)
  const stopFocus = useStore((s) => s.stopFocus)
  const refreshUnreadAlerts = useStore((s) => s.refreshUnreadAlerts)
  const unreadAlertsCount = useStore((s) => s.unreadAlertsCount)

  const scheduleNormalize = (textToHold: string) => {
    setReplyRibbon(textToHold)
    if (normalizeTimer.current) clearTimeout(normalizeTimer.current)
    normalizeTimer.current = setTimeout(() => {
      normalizeTimer.current = null
      setReplyRibbon('')
      dispatch({ type: 'closeRequest' })
    }, POST_REPLY_HOLD_MS)
  }

  useEffect(() => {
    const activeVoice = voice.phase !== 'idle' && voice.phase !== 'error'
    if (activeVoice) {
      voiceWasActive.current = true
      if (normalizeTimer.current) { clearTimeout(normalizeTimer.current); normalizeTimer.current = null }
      if (voice.reply) setReplyRibbon(voice.reply)
      return
    }
    if (!voiceWasActive.current && voice.phase !== 'error') return
    voiceWasActive.current = false
    const finalLine = voice.phase === 'error' ? (voice.error || 'Voice error') : (voice.reply || replyRibbon)
    scheduleNormalize(finalLine)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.phase, voice.reply, voice.error])

  useEffect(() => () => { if (normalizeTimer.current) clearTimeout(normalizeTimer.current) }, [])

  const cinemaQuiet = isNotchCinemaQuiet(prefs?.cinemaQuietEnabled, status, media)
  cinemaQuietRef.current = cinemaQuiet

  useEffect(() => { setQuietMode(cinemaQuiet || Boolean(status?.quietActive)) }, [cinemaQuiet, status?.quietActive])

  const focusObj = status?.focus
  useEffect(() => {
    const syncRemaining = () => setFocusSec(computeFocusRemainingSec(focusObj, focusServerOffsetSec))
    syncRemaining()
    if (!focusObj?.active || focusObj?.paused) return
    const id = setInterval(syncRemaining, 500)
    return () => clearInterval(id)
  }, [focusObj, focusObj?.active, focusObj?.paused, focusObj?.endsAt, focusObj?.pauseRemainingSec, focusObj?.remainingSec, focusServerOffsetSec])

  useEffect(() => {
    document.documentElement.classList.add('overlay')
    startStore()
    startVoiceEngine()
    const k = kalki()
    const applyLowEnd = (p: Prefs) => { document.documentElement.dataset.lowEnd = p.lowEndMode ? 'true' : 'false' }
    k.prefs.get().then((p) => { prefsRef.current = p; setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offPrefs = k.prefs.onChange((p) => { prefsRef.current = p; setPrefs(p); setSoundsEnabled(p.sounds); applyLowEnd(p) })
    const offVoice = k.voice.onState((next) => {
      // Update --voice-level directly on the DOM node at 20Hz without re-rendering NotchWindow.
      const isLive = next.phase !== 'idle' && next.phase !== 'error'
      shellRef.current?.style.setProperty('--voice-level', isLive ? Math.min(1, Math.max(0, next.level)).toFixed(2) : '0')
      setVoice((prev) => (
        prev.phase === next.phase &&
        prev.heard === next.heard &&
        prev.reply === next.reply &&
        prev.error === next.error
          ? prev
          : next
      ))
    })
    const offCursor = k.notch.onCursorInside((inside) => {
      if (inside) enter()
      else leave()
    })
    const offBlur = k.notch.onBlur?.(() => {
      dispatch({ type: 'setPin', key: 'inputFocused', value: false })
      dispatch({ type: 'closeRequest' })
    }) ?? (() => {})
    const onInputFocus = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail
      dispatch({ type: 'setPin', key: 'inputFocused', value: Boolean(detail) })
    }
    let shelfTimer: ReturnType<typeof setTimeout> | null = null
    const onShelfDrag = () => {
      dispatch({ type: 'setPin', key: 'shelfDragging', value: true })
      if (shelfTimer) clearTimeout(shelfTimer)
      shelfTimer = setTimeout(() => dispatch({ type: 'setPin', key: 'shelfDragging', value: false }), 1500)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isNotchExpanded(fsmRef.current.phase)) {
        dispatch({ type: 'escape' })
      }
    }
    window.addEventListener('kalki:notch-input-focus', onInputFocus)
    window.addEventListener('kalki:shelf-drag', onShelfDrag)
    window.addEventListener('keydown', onKeyDown)
    const offGuide = k.guide?.onState(setGuide) ?? (() => {})
    void k.guide?.getState().then((g) => { if (g) setGuide(g) })
    let acceptInitialLive = true
    const offLive = k.live?.onState((st) => {
      acceptInitialLive = false
      setLiveCopilot(st)
    }) ?? (() => {})
    void k.live?.getState().then((r) => {
      if (acceptInitialLive && r?.ok && r.data) {
        setLiveCopilot(r.data)
      }
    }).catch(() => undefined)
    const offPreview = k.notch.onPreview(({ open: wantOpen, tab: wantTab }) => {
      if (wantTab) setTab(wantTab)
      if (wantOpen) dispatch({ type: 'pointerEnter' })
      else dispatch({ type: 'closeRequest', force: true })
    })
    const offEvents = k.events.on((ev) => {
      if (ev.type === 'greeting' && ev.data && typeof ev.data === 'object') {
        const g = ev.data as { text?: string }
        if (g.text && !touringRef.current) scheduleNormalize(g.text)
        return
      }
      if (ev.type === 'screen_watch' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { active?: boolean; window?: string }
        setWatchingScreen(d.active ? (d.window || 'Screen') : null)
        return
      }
      if (ev.type === 'beat' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { bpm?: number; beatAt?: number }
        const bpm = Number(d.bpm) || 0
        if (bpm >= 50 && bpm <= 220) {
          const period = 60 / bpm
          const since = Math.max(0, (Date.now() - (Number(d.beatAt) || Date.now())) / 1000)
          setBeat({ period, delay: -(since % period), at: Date.now() })
        } else {
          setBeat(null)
        }
        return
      }
      if (ev.type === 'music' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as {
          action?: string; status?: string; title?: string; artist?: string; thumbnail?: string | null
          source?: string; appId?: string; mediaKind?: 'audio' | 'video' | 'cinema' | 'unknown'
          confidence?: 'high' | 'medium' | 'low'; position?: number; duration?: number
        }
        const st = d.action === 'pause' || d.action === 'stop' ? 'Paused' : d.action === 'play' ? 'Playing' : (d.status || 'NoMedia')
        setMedia((prev) => ({
          status: st,
          title: d.title !== undefined ? d.title : (prev?.title || ''),
          artist: d.artist !== undefined ? d.artist : (prev?.artist || ''),
          thumbnail: d.thumbnail !== undefined ? d.thumbnail : (prev?.thumbnail ?? null),
          source: d.source !== undefined ? d.source : (prev?.source || ''),
          appId: d.appId !== undefined ? d.appId : prev?.appId,
          mediaKind: d.mediaKind !== undefined ? d.mediaKind : prev?.mediaKind,
          confidence: d.confidence !== undefined ? d.confidence : prev?.confidence,
          position: d.position !== undefined ? d.position : (d.title === undefined || d.title === prev?.title ? prev?.position : 0),
          duration: d.duration !== undefined ? d.duration : (d.title === undefined || d.title === prev?.title ? prev?.duration : 0),
        }))
        mediaAt.current = Date.now()
        return
      }
      let msg = ''
      if (ev.type === 'undo_offer' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { id?: string; action?: string; until?: number }
        if (d.id && d.action) setUndoOffer({ id: String(d.id), action: String(d.action), until: Number(d.until) || Date.now() + 15000 })
      } else if (ev.type === 'undo_done' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { id?: string }
        setUndoOffer((cur) => (cur && cur.id === d.id ? null : cur))
      }
      if (ev.type === 'approvals' && ev.data && typeof ev.data === 'object') {
        const cnt = Number((ev.data as { count?: unknown }).count ?? 0)
        void kalki().post<{ pending?: ApprovalItem[] }>('/api/approvals/list', {}).then((r) => {
          if (r.ok && Array.isArray(r.data?.pending)) {
            setApprovals(r.data.pending)
            const hasWaiting = r.data.pending.length > 0
            if (hasWaiting && !cinemaQuietRef.current) {
              setTab('approvals')
              dispatch({ type: 'setPin', key: 'approvalPending', value: true })
            } else if (!hasWaiting) {
              dispatch({ type: 'setPin', key: 'approvalPending', value: false })
            }
          }
        }).catch(() => undefined)
        if (cnt > 0) msg = cnt === 1 ? '1 approval waiting' : `${cnt} approvals waiting`
        else dispatch({ type: 'setPin', key: 'approvalPending', value: false })
      } else if (ev.type === 'focus_nudge' && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { app?: unknown; message?: unknown; text?: unknown; title?: unknown }
        msg = String(d.message || d.text || d.title || (d.app ? `Focus nudge · ${d.app}` : 'Stay locked in'))
      } else if (ev.type === 'alerts_changed') {
        void kalki().get<{ alerts?: AlertItem[]; unreadCount?: number }>('/api/alerts/list?limit=50').then((r) => {
          if (r.ok && r.data) {
            const list = Array.isArray(r.data.alerts) ? r.data.alerts.filter((a) => !a.dismissed) : []
            setAlerts(list)
            useStore.getState().setUnreadAlertsCount(
              typeof r.data.unreadCount === 'number'
                ? r.data.unreadCount
                : list.filter((a) => !a.acknowledged).length,
            )
          }
        }).catch(() => undefined)
        return
      } else if ((ev.type === 'alert' || ev.type === 'reminder') && ev.data && typeof ev.data === 'object') {
        const d = ev.data as { title?: unknown; text?: unknown; message?: unknown }
        msg = String(d.title || d.text || d.message || 'New notice')
        if (ev.type === 'alert' && prefsRef.current?.sounds !== false && !cinemaQuietRef.current) play('tick')
      }
      const screenShot = ev.type === 'screen_capture' && !!ev.data && typeof ev.data === 'object'
      if (screenShot) msg = `Screen captured · ${String((ev.data as { reason?: unknown }).reason || 'on request')}`
      if (!msg || (cinemaQuietRef.current && !screenShot)) return
      const now = Date.now()
      const within6s = now - lastBurstAt.current < 6000
      lastBurstAt.current = now
      setBurst((prev) => within6s && prev ? { text: msg, count: prev.count + 1 } : { text: msg, count: 1 })
      if (burstTimer.current) clearTimeout(burstTimer.current)
      burstTimer.current = setTimeout(() => setBurst(null), 4500)
    })
    return () => {
      offPrefs(); offVoice(); offCursor(); offBlur(); offGuide()
      window.removeEventListener('kalki:notch-input-focus', onInputFocus)
      window.removeEventListener('kalki:shelf-drag', onShelfDrag)
      window.removeEventListener('keydown', onKeyDown)
      if (shelfTimer) clearTimeout(shelfTimer)
      if (closeTimer.current) clearTimeout(closeTimer.current)
      if (burstTimer.current) clearTimeout(burstTimer.current)
      closeTimer.current = burstTimer.current = null
      acceptInitialLive = false; offLive(); offPreview(); offEvents()
    }
  }, [])

  // Keep FSM pins synced with fileDrag & customizing.
  useEffect(() => {
    dispatch({ type: 'setPin', key: 'fileDrag', value: fileDrag })
  }, [fileDrag])

  useEffect(() => {
    dispatch({ type: 'setPin', key: 'customizing', value: customizing })
  }, [customizing])

  // Deterministic opening/closing phase completion timers.
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (fsm.phase === 'opening') {
      const t = setTimeout(() => dispatch({ type: 'openDone' }), reduced ? 1 : prefs?.lowEndMode ? 180 : 460)
      return () => clearTimeout(t)
    }
    if (fsm.phase === 'closing') {
      const delay = nextNotchCloseDurationMs(Boolean(reduced), Boolean(prefs?.lowEndMode))
      const t = setTimeout(() => dispatch({ type: 'closeDone' }), delay)
      return () => clearTimeout(t)
    }
    return undefined
  }, [fsm.phase, prefs?.lowEndMode])

  useEffect(() => {
    if (!open && !closing) setCustomizing(false)
  }, [open, closing])

  useEffect(() => {
    if (sidecar.phase !== 'ready') return
    let stop = false
    const load = async () => {
      const [mRes, aRes, tRes, alRes] = await Promise.all([
        kalki().get<NowPlaying>('/api/media/now_json'),
        open ? kalki().post<{ pending?: ApprovalItem[] }>('/api/approvals/list', {}) : Promise.resolve({ ok: false, data: {} as { pending?: ApprovalItem[] } }),
        open ? kalki().post<{ tasks?: TaskItem[] }>('/api/tasks/list', {}) : Promise.resolve({ ok: false, data: {} as { tasks?: TaskItem[] } }),
        open ? kalki().get<{ alerts?: AlertItem[] }>('/api/alerts/list?limit=50') : Promise.resolve({ ok: false, data: null as { alerts?: AlertItem[] } | null }),
      ])
      if (!stop && mRes.ok) { mediaAt.current = Date.now(); setMedia(mRes.data) }
      if (!stop && aRes.ok && Array.isArray(aRes.data?.pending)) setApprovals(aRes.data.pending)
      if (!stop && tRes.ok && Array.isArray(tRes.data?.tasks)) setTasks(tRes.data.tasks.filter((t) => !t.done))
      if (!stop && alRes.ok && Array.isArray(alRes.data?.alerts)) {
        setAlerts(alRes.data.alerts)
        useStore.getState().setUnreadAlertsCount(alRes.data.alerts.filter((a) => !a.acknowledged).length)
      }
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async () => {
      await load().catch(() => undefined)
      if (!stop) timer = setTimeout(poll, open ? 2200 : 30_000)
    }
    void poll()
    return () => { stop = true; clearTimeout(timer) }
  }, [open, sidecar.phase, status?.pendingApprovals])

  const enter = () => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null }
    dispatch({ type: 'pointerEnter' })
  }
  const leave = () => {
    dispatch({ type: 'pointerLeave' })
    // The main process polls on every frame outside the panel. Do not postpone closing indefinitely.
    if (closeTimer.current) return
    // Windows may report the old mouse location while a finger is using the panel.
    const delay = Math.max(CLOSE_GRACE_MS, lastTouchUntil.current - performance.now())
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      dispatch({ type: 'closeRequest' })
    }, delay)
  }

  const live = voice.phase !== 'idle' && voice.phase !== 'error'
  useEffect(() => {
    if (!replyRibbon || live) return
    const failsafe = setTimeout(() => {
      setReplyRibbon('')
      dispatch({ type: 'closeRequest' })
    }, 4500)
    return () => clearTimeout(failsafe)
  }, [replyRibbon, live])

  const ready = sidecar.phase === 'ready' && !!status
  const docked = !!prefs?.petDocked
  const hoverOnly = prefs?.notchMode === 'hover'
  const talkLabel = prefs?.talkKey ? `Hold ${prefs.talkKey.label}` : 'Click to talk'

  const badge = computeNotchBadge({
    sidecarPhase: sidecar.phase, ready, pendingApprovals: status?.pendingApprovals, watchingScreen, live, voice,
  })

  const micMuted = !!(status?.listenerPaused || status?.listenerMicMuted)
  const focus = status?.focus
  const playing = Boolean(media && media.status !== 'NoMedia' && !!media.title && media.title !== 'Nothing playing')

  const allowedSet = new Set(NOTCH_TILE_CATALOG.map((t) => t.id))
  const savedTiles = Array.from(new Set((prefs?.notchDeckTiles ?? []).filter((id) => allowedSet.has(id))))
  const baseTiles = savedTiles.length ? savedTiles : [...DEFAULT_TILES]
  const visibleTiles = (fileDrag || shelf.length > 0) && !baseTiles.includes('shelf') ? [...baseTiles, 'shelf'].slice(-12) : baseTiles
  const togglesShown = visibleTiles.includes('toggles')
  const deckRows = packDeck(visibleTiles.slice(0, 12))
  useEffect(() => {
    if (open && togglesShown && sidecar.phase === 'ready') loadSys()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, togglesShown, sidecar.phase])
  const pendingCount = approvals.length || status?.pendingApprovals || 0
  const unackedAlerts = open
    ? alerts.filter((a) => !a.acknowledged && !a.dismissed).length
    : unreadAlertsCount
  const customShortcuts = prefs?.notchCustomShortcuts ?? []

  const toggleDeckTile = (id: string) => {
    const next = visibleTiles.includes(id) ? visibleTiles.filter((t) => t !== id) : [...visibleTiles, id].slice(0, 12)
    if (next.length === 0) return
    void kalki().prefs.set({ notchDeckTiles: next }).then(setPrefs)
  }
  const moveTile = (id: string, dir: -1 | 1) => {
    const idx = visibleTiles.indexOf(id)
    if (idx < 0) return
    const nextIdx = idx + dir
    if (nextIdx < 0 || nextIdx >= visibleTiles.length) return
    const copy = [...visibleTiles]
    ;[copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]]
    void kalki().prefs.set({ notchDeckTiles: copy }).then(setPrefs)
  }
  const restoreDefaultLayout = () => { play('tick'); void kalki().prefs.set({ notchDeckTiles: [...DEFAULT_TILES] }).then(setPrefs) }
  const triggerShortcut = (target: string) => {
    play('tick')
    if (target.startsWith('route:')) void kalki().showMain(target.slice('route:'.length))
    else if (/^https?:\/\//i.test(target)) void kalki().openExternal?.(target)
    else { void ask(target); setTab('chat') }
  }
  const decideApproval = async (id: string, decision: 'approve' | 'deny') => {
    await kalki().post('/api/approvals/decide', { id, decision })
    setApprovals((cur) => {
      const next = cur.filter((a) => a.id !== id)
      if (next.length === 0) dispatch({ type: 'setPin', key: 'approvalPending', value: false })
      return next
    })
  }
  const ackAlert = async (id: string) => {
    if (prefsRef.current?.sounds !== false && !cinemaQuietRef.current) play('tick')
    await kalki().post('/api/alerts/ack', { id })
    setAlerts((cur) => cur.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)))
    void refreshUnreadAlerts()
  }
  const dismissAlert = async (id: string) => {
    if (prefsRef.current?.sounds !== false && !cinemaQuietRef.current) play('tick')
    await kalki().post('/api/alerts/dismiss', { id })
    setAlerts((cur) => cur.filter((a) => a.id !== id))
    void refreshUnreadAlerts()
  }
  const ackAllAlerts = async () => {
    if (prefsRef.current?.sounds !== false && !cinemaQuietRef.current) play('tick')
    await kalki().post('/api/alerts/ack_all', {})
    setAlerts((cur) => cur.map((a) => ({ ...a, acknowledged: true })))
    useStore.getState().setUnreadAlertsCount(0)
  }
  const clearAllAlerts = async () => {
    if (prefsRef.current?.sounds !== false && !cinemaQuietRef.current) play('tick')
    await kalki().post('/api/alerts/clear', {})
    setAlerts([])
    useStore.getState().setUnreadAlertsCount(0)
  }

  const modeBusy = useRef(false)
  const triggerMode = async (mode: string) => {
    if (modeBusy.current) return
    modeBusy.current = true
    setActiveMode(mode)
    try {
      const r = await kalki().post<{ ok?: boolean; alreadyOn?: boolean; alreadyRunning?: boolean }>('/api/workflow', { mode })
      if (r.ok && r.data?.alreadyOn) scheduleNormalize(`${mode} is already on`)
      else if (r.ok && r.data?.alreadyRunning) scheduleNormalize(`${mode} is starting`)
      else if (r.ok) scheduleNormalize(`Activated ${mode}`)
    } finally {
      modeBusy.current = false
      setTimeout(() => setActiveMode(null), 1600)
    }
  }

  const handleRestartService = async () => {
    if (restarting || !kalki().sidecarRestart) return
    setRestarting(true)
    await kalki().sidecarRestart?.().catch(() => undefined)
    setRestarting(false)
  }
  const refreshMedia = () => void kalki().get<NowPlaying>('/api/media/now_json').then((r) => { if (r.ok) { mediaAt.current = Date.now(); setMedia(r.data) } })
  const commitSeek = (to: number) => {
    setSeekDraft(null)
    void kalki().post<{ ok?: boolean; error?: string }>('/api/media/seek', { position: Math.round(to) }).then((r) => {
      if (r.ok && r.data?.ok) refreshMedia()
      else scheduleNormalize(r.data?.error || "This player doesn't allow seeking.")
    })
  }
  const isVideoMedia = isVideoMediaKind(media?.mediaKind)
  const peekKey = isMusicPlaying && isVideoMedia ? `${media?.title}\u0000${media?.artist}` : ''
  const [mediaPeek, setMediaPeek] = useState(false)
  useEffect(() => {
    if (!peekKey) { setMediaPeek(false); return }
    setMediaPeek(true)
    const t = window.setTimeout(() => setMediaPeek(false), MEDIA_PEEK_MS)
    return () => window.clearTimeout(t)
  }, [peekKey])
  const showMediaPill = shouldShowNotchMediaPill(isMusicPlaying, media?.mediaKind, mediaPeek)
  const duration = Math.max(0, Number(media?.duration) || 0)
  const elapsed = media?.status === 'Playing' ? (clock - mediaAt.current) / 1000 : 0
  const position = Math.min(duration || Infinity, Math.max(0, (Number(media?.position) || 0) + elapsed))
  const canSeek = isMusicPlaying && duration > 1 && !isVideoMedia
  let lyricLine = ''
  for (const row of lyricRows) { if (row.t <= position + 0.25) lyricLine = row.line; else break }
  const showRibbon = live || !!replyRibbon
  const hasTimer = !!status?.timers?.length
  const liveActive = Boolean(liveCopilot?.active)
  const sceneBlocked = open || showRibbon || guide.active || liveActive || !!undoOffer || !!undoNote || !!burst
  sceneBlockedRef.current = sceneBlocked
  const sceneOn = !!scene && !sceneBlocked
  const isHoverGhost = hoverOnly && !open
  const rest = computeRestSize({
    showRibbon, guideActive: Boolean(guide.active || liveActive), hasUndo: Boolean(undoOffer || undoNote),
    hasBurst: Boolean(burst), sceneOn, focusActive: Boolean(status?.focus?.active),
    hasTimer, showMediaPill, docked, isHoverGhost,
  })
  const openHeight = tab === 'chat' || tab === 'approvals' || customizing
    ? (guide.active ? 326 : 272)
    : guide.active ? Math.min(PANEL.height, deckHeight(visibleTiles, PANEL.height) + 52) : deckHeight(visibleTiles, PANEL.height)
  // Keep the native window large enough for the exit animation, but start
  // shrinking the visible surface immediately instead of clipping it at closeDone.
  const expandedSize = { width: PANEL.width, height: openHeight }
  const size = open || closing ? expandedSize : rest
  const surface = open ? expandedSize : rest

  useEffect(() => {
    if (prefs?.notchMode === 'off') return
    kalki().notch.resize?.({
      width: size.width,
      height: size.height,
      expanded: open || closing,
      closing,
      focusable: open && (tab === 'chat' || customizing),
    })
  }, [size.width, size.height, open, closing, tab, customizing, prefs?.notchMode])

  const nextTimer = status?.timers?.[0]
  useEffect(() => {
    if (!nextTimer && !(open && tab === 'grid' && !customizing && isMusicPlaying)) return
    const id = setInterval(() => setClock(Date.now()), (open && tab === 'grid' && !customizing && isMusicPlaying) ? 250 : 1000)
    return () => clearInterval(id)
  }, [isMusicPlaying, open, tab, customizing, nextTimer])
  const timerLeft = nextTimer ? Math.max(0, Math.ceil((nextTimer.endsAt - clock) / 1000)) : 0
  const timerText = nextTimer ? `${formatSeconds(timerLeft)}${nextTimer.label ? ` · ${nextTimer.label}` : ''}` : ''

  const lyricsOn = prefs?.lyrics !== false
  const lyricKey = isMusicPlaying && lyricsOn && media?.mediaKind !== 'cinema' && media?.mediaKind !== 'video' ? `${media?.title}\u0000${media?.artist}` : ''
  useEffect(() => {
    setLyricRows([])
    if (!lyricKey || !media) return
    let alive = true
    const q = new URLSearchParams({ title: media.title, artist: media.artist || '', duration: String(Math.round(Number(media.duration) || 0)) })
    void kalki().get<{ synced?: LyricRow[] }>(`/api/media/lyrics?${q}`).then((r) => {
      if (alive && r.ok && Array.isArray(r.data?.synced)) setLyricRows(r.data.synced)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lyricKey])

  const artTint = useArtTint(media?.thumbnail, (media?.source || '').toLowerCase())
  const mediaSrcClass = showMediaPill && !open && media?.mediaKind === 'cinema' ? 'is-cinema' : ''
  if (prefs?.notchMode === 'off') return null

  const focusActive = Boolean(focus?.active)
  const focusTotalSec = Math.max(1, (focus?.minutes || 25) * 60)
  const focusProgress = focusActive ? Math.min(1, Math.max(0, (focusTotalSec - focusSec) / focusTotalSec)) : 0
  const focusRingR = 6
  const focusRingCirc = 2 * Math.PI * focusRingR
  const voicePhaseClass = computeVoicePhaseClass(voice, showRibbon)
  const restKind = showRibbon ? 'ribbon' : guide.active ? 'guide' : liveActive ? 'live' : undoOffer || undoNote ? 'undo' : burst ? 'burst' : sceneOn ? `scene:${scene?.name}` : focusActive ? 'focus'
    : nextTimer && !showMediaPill ? 'timer' : docked ? 'docked' : showMediaPill ? 'music' : 'idle'
  const focusPillClass = focusActive && !open && !showRibbon && !guide.active && !burst ? `is-focus ${focus?.paused ? 'is-paused' : ''}` : ''

  return (
    <div
      onDragOver={(e) => { if (fileDrag) e.preventDefault() }}
      onDrop={(e) => { if (fileDrag) dropOnShelf(e) }}
      className={`notch-stage fixed inset-x-0 top-0 flex select-none justify-center ${prefs?.notchPositionMode === 'desktop' ? 'notch-stage-end' : ''}`}
    >
      <div ref={shellRef} data-hit data-hit-anchor={prefs?.notchPositionMode === 'desktop' ? 'end' : 'center'} onMouseEnter={enter} onMouseLeave={leave}
        onPointerDownCapture={(event) => {
          if (event.pointerType !== 'mouse' && event.isPrimary) {
            lastTouchUntil.current = performance.now() + 3500
            if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null }
            enter()
          } else if (event.pointerType === 'mouse') lastTouchUntil.current = 0
        }}
        onWheel={open ? undefined : onMusicWheel} onClick={() => { if (!open) enter() }}
        className={`notch-shell ${open ? 'is-open' : ''} ${closing ? 'is-closing' : ''} ${guide.active ? 'is-guiding' : ''} ${voicePhaseClass} ${focusPillClass} ${showMediaPill && !open && !focusActive ? 'is-music' : ''} ${isMusicPlaying && beat ? 'is-beat-synced' : ''} ${mediaSrcClass} ${docked && !open && !focusActive ? 'is-docked' : ''} ${isHoverGhost ? 'is-ghost' : ''}`}
        style={{ ...(artTint ? { '--art': artTint } : {}), '--beat': beat ? beat.period.toFixed(3) : '0.5', '--beat-delay': beat ? `${beat.delay.toFixed(3)}s` : '0s', width: surface.width, height: surface.height, '--fold-time': nextNotchCloseDurationMs(false, !!prefs?.lowEndMode) + 'ms', borderBottomLeftRadius: open ? 22 : (showMediaPill || focusActive ? 14 : 10), borderBottomRightRadius: open ? 22 : (showMediaPill || focusActive ? 14 : 10) } as React.CSSProperties}>
        <div className="notch-clip">
          {(themeScene || wall) && (
            <div className={`notch-scene ${open ? 'is-open' : ''}`}
              data-still={prefs?.lowEndMode || cinemaQuiet || status?.quietActive || undefined} aria-hidden="true" inert>
              {themeScene ? <SceneArt scene={themeScene} className="size-full"/> : wall && <LiveShaderArt spec={wall} compact/>}
            </div>
          )}
          <span className="notch-light" aria-hidden="true" />
          <NotchRestFace
            open={open} restKind={restKind} showRibbon={showRibbon} live={live} voice={voice} liveCopilot={liveCopilot} replyRibbon={replyRibbon}
            guide={guide} undoOffer={undoOffer} undoNote={undoNote} undoNow={undoNow} burst={burst} sceneOn={sceneOn}
            scene={scene} prefs={prefs} focusActive={focusActive} focus={focus} focusSec={focusSec} focusRingR={focusRingR}
            focusRingCirc={focusRingCirc} focusProgress={focusProgress} nextTimer={nextTimer} timerLeft={timerLeft}
            timerText={timerText} showMediaPill={showMediaPill} docked={docked} pet={pet} media={media}
            isVideoMedia={isVideoMedia} artTint={artTint} cinemaQuiet={cinemaQuiet} appVol={appVol} lyricLine={lyricLine} badge={badge}
          />
          <div aria-hidden={!open} inert={!open ? true : undefined}
            className={`notch-panel absolute top-0 flex flex-col px-3 pt-2.5 pb-2.5 ${open ? 'is-shown' : ''}`}
            style={{ width: PANEL.width, height: openHeight }}>
            <NotchTopToolbar
              badge={badge} sidecar={sidecar} restarting={restarting} handleRestartService={handleRestartService}
              tab={tab} setTab={setTab} customizing={customizing} setCustomizing={setCustomizing} docked={docked}
              open={open} pet={pet} voice={voice} status={status} prefs={prefs} setPrefs={setPrefs}
              micMuted={micMuted} pendingCount={pendingCount} unackedAlerts={unackedAlerts}
            />

            <NotchGuideBanner guide={guide} />

            {tab === 'approvals' ? (
              <NotchApprovalsView approvals={approvals} alerts={alerts} unackedAlerts={unackedAlerts} onBack={() => { dispatch({ type: 'setPin', key: 'approvalPending', value: false }); setTab('grid') }}
                onDecideApproval={decideApproval} onAckAlert={ackAlert} onDismissAlert={dismissAlert}
                onAckAllAlerts={ackAllAlerts} onClearAllAlerts={clearAllAlerts} />
            ) : tab === 'grid' ? (
              customizing ? (
                <NotchCustomizeView prefs={prefs} setPrefs={setPrefs} visibleTiles={visibleTiles} restoreDefaultLayout={restoreDefaultLayout}
                  setCustomizing={setCustomizing} toggleDeckTile={toggleDeckTile} moveTile={moveTile} customShortcuts={customShortcuts}
                  onSaveShortcuts={(next) => void kalki().prefs.set({ notchCustomShortcuts: next }).then(setPrefs)} />
              ) : (
                <NotchTilesDeck deckRows={deckRows} live={live} voice={voice} talkLabel={talkLabel} replyRibbon={replyRibbon}
                  setTab={setTab} media={media} playing={playing} isMusicPlaying={isMusicPlaying} appVol={appVol} lyricLine={lyricLine}
                  onMusicWheel={onMusicWheel} refreshMedia={refreshMedia} canSeek={canSeek} seekDraft={seekDraft} setSeekDraft={setSeekDraft}
                  position={position} duration={duration} commitSeek={commitSeek} focus={focus} focusSec={focusSec} startFocus={startFocus}
                  pauseFocus={pauseFocus} resumeFocus={resumeFocus} extendFocus={extendFocus} stopFocus={stopFocus} activeMode={activeMode}
                  triggerMode={triggerMode} watchingScreen={watchingScreen} clips={clips} clipText={clipText} copiedId={copiedId}
                  copyClip={copyClip} shelf={shelf} setShelf={setShelf} fileDrag={fileDrag} dropOnShelf={dropOnShelf} sys={sys}
                  sysBusy={sysBusy} sysAction={sysAction} pendingCount={pendingCount} unackedAlerts={unackedAlerts} tasks={tasks}
                  customShortcuts={customShortcuts} triggerShortcut={triggerShortcut} status={status} />
              )
            ) : (
              <NotchChatView voice={voice} liveCopilot={liveCopilot} replyRibbon={replyRibbon} live={live} talkLabel={talkLabel} ready={ready} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
