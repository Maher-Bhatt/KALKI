/**
 * App state. Everything shown comes from the service: the sidecar phase, the polled
 * /api/status, and the conversation as it streams. Nothing here is made up.
 */
import { create } from 'zustand'
import { kalki, uid, type ChatEnd, type ChatFrame, type SidecarState, type ToolCard } from '@/lib/bridge'

export interface FocusStatus {
  active?: boolean
  paused?: boolean
  pauseRemainingSec?: number
  remainingSec?: number
  minutes?: number
  label?: string
  id?: number
  startedAt?: number | null
  endsAt?: number | null
  todayMinutes?: number
  todaySessions?: number
  cycle?: number
  phase?: 'work' | 'break' | string
  mode?: 'standard' | 'pomodoro' | string
  distractionsCount?: number
  deferredCount?: number
  serverTime?: number
}

export interface FocusNudge {
  app?: string
  message?: string
  ts: number
}

/** A voice timer ("set a timer for 5 minutes"). endsAt is epoch ms. */
export interface VoiceTimer {
  id: string
  label: string
  seconds: number
  endsAt: number
}

export interface Status {
  timers?: VoiceTimer[]
  online: boolean
  model: string
  speaking: boolean
  listenerOnline: boolean
  listenerState: 'idle' | 'listening' | 'thinking' | 'asleep' | string
  listenerPaused: boolean
  listenerMicMuted: boolean | null
  listenMode: string
  micLevel: number
  pendingApprovals: number
  groqConfigured: boolean
  cloudConfigured?: boolean
  /** Whether KALKI Cloud can actually answer: true, false, or null when not checked yet. */
  cloudHealth?: { ready: boolean | null; detail: string }
  aiConfigured?: boolean
  ollamaOnline: boolean
  gcalConfigured: boolean
  spotifyConfigured: boolean
  githubConfigured: boolean
  mailConfigured: boolean
  owner: string
  title: string
  persona?: 'buddy' | 'savage' | 'calm' | string
  roastMode?: boolean
  sttLanguage?: string
  humorLevel?: number
  stylePreset?: string
  storeError: string
  cpu?: number
  ram?: number
  disk?: number
  osLabel?: string
  ramTotalGb?: number
  unreadImportant?: number
  todayEvents?: Array<{ summary: string; when: string; id: string }>
  focus?: FocusStatus | null
  conversationSeq?: number
  recentExchange?: { seq?: number; threadId?: string | null; user?: string; reply?: string; ts?: number; source?: string } | null
  quietActive?: boolean
}

export interface Message {
  reviewable?: boolean // ephemeral, never persisted to history or sync
  id: string
  role: 'user' | 'assistant'
  content: string
  ts: number
  tools?: ToolCard[]
  done?: boolean
  failed?: boolean
  error?: string
  model?: string
}

export interface ThreadSummary {
  id: string
  title: string
  updatedAt: number
  messages?: Message[]
}

interface State {
  sidecar: SidecarState
  status: Status | null
  saveErrorFor: string | null
  statusError: string
  homeMode: 'voice' | 'chat'
  threadId: string
  messages: Message[]
  recentThreads: ThreadSummary[]
  streamingId: string | null
  startupGreeting: string
  unreadAlertsCount: number
  emailUnreadCount: number
  focusNudge: FocusNudge | null
  focusServerOffsetSec: number
  setUnreadAlertsCount(count: number): void
  refreshUnreadAlerts(): Promise<void>
  dismissFocusNudge(): void
  startFocus(minutes?: number, opts?: { label?: string; mode?: 'standard' | 'pomodoro'; workMinutes?: number; breakMinutes?: number; cycle?: number; phase?: 'work' | 'break' }): Promise<boolean>
  pauseFocus(): Promise<boolean>
  resumeFocus(): Promise<boolean>
  extendFocus(minutes?: number): Promise<boolean>
  stopFocus(): Promise<boolean>
  setStartupGreeting(text: string): void
  setHomeMode(mode: 'voice' | 'chat'): void
  send(text: string, source?: 'typed'): Promise<void>
  retry(assistantMsgId: string): Promise<void>
  stop(): Promise<void>
  newConversation(): void
  loadThread(threadId: string): Promise<void>
  refreshThreads(): Promise<void>
}

const windowKind = (() => {
  try {
    return new URLSearchParams(window.location.search).get('win') || 'main'
  } catch {
    return 'main'
  }
})()

function dedupeMessages(items: Message[]): Message[] {
  const out: Message[] = []
  for (let i = 0; i < items.length; i++) {
    const m = items[i]
    const prev = out[out.length - 1]
    if (prev && prev.role === m.role && (prev.content || '').trim() === (m.content || '').trim() && Math.abs((m.ts || 0) - (prev.ts || 0)) < 5000) {
      continue
    }
    // Collapse back-to-back identical (user, assistant) duplicate pairs created by multi-window exchange saves
    if (
      m.role === 'user' &&
      i + 1 < items.length &&
      items[i + 1].role === 'assistant' &&
      out.length >= 2 &&
      out[out.length - 2].role === 'user' &&
      out[out.length - 1].role === 'assistant' &&
      (out[out.length - 2].content || '').trim() === (m.content || '').trim() &&
      (out[out.length - 1].content || '').trim() === (items[i + 1].content || '').trim() &&
      Math.abs((m.ts || 0) - (out[out.length - 2].ts || 0)) < 5000
    ) {
      i += 1
      continue
    }
    out.push(m)
  }
  return out
}

export function computeFocusRemainingSec(
  focus: FocusStatus | null | undefined,
  serverOffsetSec = 0,
  nowMs = Date.now(),
): number {
  if (!focus?.active) return 0
  if (focus.paused) {
    return Math.max(0, Math.round(focus.pauseRemainingSec ?? focus.remainingSec ?? 0))
  }
  if (typeof focus.endsAt === 'number' && Number.isFinite(focus.endsAt) && focus.endsAt > 0) {
    return Math.max(0, Math.round(focus.endsAt - (nowMs / 1000 + serverOffsetSec)))
  }
  return Math.max(0, Math.round(focus.remainingSec ?? 0))
}

function applyFocusSnapshot(focus: FocusStatus | null | undefined): void {
  useStore.setState((s) => {
    const nextOffset = typeof focus?.serverTime === 'number' && Number.isFinite(focus.serverTime)
      ? focus.serverTime - Date.now() / 1000
      : s.focusServerOffsetSec
    return {
      focusServerOffsetSec: nextOffset,
      status: s.status ? { ...s.status, focus: focus ?? null } : s.status,
    }
  })
}

async function postFocusAction(path: string, body: Record<string, unknown>): Promise<boolean> {
  const r = await kalki().post<FocusStatus & { ok?: boolean }>(path, body)
  if (r.ok && r.data && typeof r.data === 'object' && 'active' in r.data) {
    applyFocusSnapshot(r.data)
  }
  return r.ok
}

// A later navigation or send wins over any outstanding thread read.
let navigation = 0

export const useStore = create<State>((set, get) => ({
  sidecar: { phase: 'starting', port: 0, owned: false, detail: '' },
  status: null,
  saveErrorFor: null,
  statusError: '',
  homeMode: 'voice',
  threadId: uid('t_'),
  messages: [],
  recentThreads: [],
  streamingId: null,
  startupGreeting: '',
  unreadAlertsCount: 0,
  emailUnreadCount: 0,
  focusNudge: null,
  focusServerOffsetSec: 0,

  setUnreadAlertsCount: (count) => set({ unreadAlertsCount: Math.max(0, count) }),
  refreshUnreadAlerts: async () => {
    if (get().sidecar.phase !== 'ready') return
    const r = await kalki().get<{ unreadCount?: number; alerts?: Array<{ acknowledged?: boolean; dismissed?: boolean }> }>('/api/alerts/list?limit=150')
    if (r.ok && r.data) {
      if (typeof r.data.unreadCount === 'number') {
        set({ unreadAlertsCount: Math.max(0, r.data.unreadCount) })
      } else if (Array.isArray(r.data.alerts)) {
        set({ unreadAlertsCount: r.data.alerts.filter((a) => !a.acknowledged && !a.dismissed).length })
      }
    }
  },
  dismissFocusNudge: () => set({ focusNudge: null }),
  startFocus: (minutes = 25, opts) => postFocusAction('/api/focus/start', { minutes, ...(opts ?? {}) }),
  pauseFocus: () => postFocusAction('/api/focus/pause', {}),
  resumeFocus: () => postFocusAction('/api/focus/resume', {}),
  extendFocus: (minutes = 5) => postFocusAction('/api/focus/extend', { minutes }),
  stopFocus: () => postFocusAction('/api/focus/stop', {}),
  setStartupGreeting: (text) => set({ startupGreeting: text }),
  setHomeMode: (mode) => set({ homeMode: mode }),

  newConversation: () => {
    if (get().streamingId) return
    navigation++
    const nextTid = uid('t_')
    set({ saveErrorFor: null, threadId: nextTid, messages: [], homeMode: 'voice' })
    kalki().activeThread?.set(nextTid)
  },

  refreshThreads: async () => {
    const r = await kalki().post<{ threads?: ThreadSummary[] }>('/api/threads/list', {})
    if (!r.ok || !Array.isArray(r.data?.threads)) return
    const sorted = [...r.data.threads].sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    set({ recentThreads: sorted.slice(0, 12) })
  },

  loadThread: async (targetId) => {
    if (get().streamingId) return
    const request = ++navigation
    const r = await kalki().post<{ threads?: ThreadSummary[] }>('/api/threads/list', {})
    if (request !== navigation || get().streamingId) return
    if (!r.ok || !Array.isArray(r.data?.threads)) return
    const sorted = [...r.data.threads].sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    const hit = sorted.find((t) => t.id === targetId)
    if (hit) {
      set({
        saveErrorFor: null,
        threadId: hit.id,
        messages: Array.isArray(hit.messages) ? dedupeMessages(hit.messages) : [],
        recentThreads: sorted.slice(0, 12),
        homeMode: 'chat',
      })
      kalki().activeThread?.set(hit.id)
    }
  },

  send: async (text, source) => {
    const content = text.trim()
    if (!content || get().streamingId) return
    const user: Message = { id: uid('m_'), role: 'user', content, ts: Date.now(), done: true }
    navigation++
    const reply: Message = { id: uid('m_'), role: 'assistant', content: '', ts: Date.now(), tools: [], reviewable: source === 'typed' && get().messages.length === 0 }
    const history = [...get().messages, user]
    set({ messages: [...history, reply], streamingId: reply.id, homeMode: 'chat' })
    const started = await kalki().chat.start(reply.id, {
      messages: history.filter((m) => !m.failed).map(({ role, content }) => ({ role, content })),
      stream: true,
      threadId: get().threadId,
    }).catch(() => false)
    if (!started) finish(reply.id, { id: reply.id, error: "Couldn't start the request." })
  },

  retry: async (assistantMsgId) => {
    if (get().streamingId) return
    const msgs = get().messages
    const idx = msgs.findIndex((m) => m.id === assistantMsgId && m.role === 'assistant')
    if (idx < 0) return
    let promptText = ''
    for (let i = idx - 1; i >= 0; i--) {
      if (msgs[i].role === 'user' && msgs[i].content.trim()) {
        promptText = msgs[i].content.trim()
        break
      }
    }
    if (!promptText) return
    const priorHistory = msgs.slice(0, idx)
    navigation++
    const reply: Message = { id: uid('m_'), role: 'assistant', content: '', ts: Date.now(), tools: [] }
    set({ messages: [...priorHistory, reply], streamingId: reply.id, homeMode: 'chat' })
    const started = await kalki().chat.start(reply.id, {
      messages: priorHistory.filter((m) => !m.failed).map(({ role, content }) => ({ role, content })),
      stream: true,
      threadId: get().threadId,
    }).catch(() => false)
    if (!started) finish(reply.id, { id: reply.id, error: "Couldn't restart the request." })
  },

  stop: async () => {
    const id = get().streamingId
    if (id) {
      patchMessage(id, () => ({reviewable:false}))
      await kalki().chat.stop(id)
    }
  },
}))

function patchMessage(id: string, patch: (m: Message) => Partial<Message>): void {
  useStore.setState((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)) }))
}

function finish(id: string, end: ChatEnd): void {
  if (useStore.getState().streamingId !== id) return
  patchMessage(id, (m) => ({
    done: true,
    reviewable: !!m.reviewable && !end.stopped && !end.error,
    failed: Boolean(end.error || end.stopped),
    error: end.stopped ? 'Stopped by you.' : end.error || undefined,
  }))
  useStore.setState({ streamingId: null })
  void saveThread()
}

/** Keep the conversation in KALKI's history, so it's there in the classic app and for voice. */
export async function saveThread(): Promise<void> {
  if (windowKind !== 'main') return
  const { threadId, messages, streamingId } = useStore.getState()
  if (streamingId) return
  const first = messages.find((m) => m.role === 'user')
  if (!first) return
  useStore.setState({ saveErrorFor: null })
  const r = await kalki().post<{ ok?: boolean }>('/api/threads/save', {
    replaceMessages: true,
    thread: {
      id: threadId,
      title: first.content.slice(0, 60),
      updatedAt: Date.now(),
      messages: messages.filter((m) => m.content || (m.tools && m.tools.length > 0)).map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        ts: m.ts,
        done: m.done,
        ...(m.failed ? { failed: true, error: m.error } : {}),
        ...(m.model ? { model: m.model } : {}),
        ...(m.tools && m.tools.length > 0 ? { tools: m.tools } : {}),
      })),
    },
  }).catch(() => null)
  const current = useStore.getState()
  if (current.threadId !== threadId || current.messages !== messages) return
  if (!r?.ok || r.data?.ok === false) {
    useStore.setState({ saveErrorFor: threadId })
  } else {
    void useStore.getState().refreshThreads()
    // Main schedules one sync for the whole burst of successful saves.
  }
}

function onFrame({ id, payload }: ChatFrame): void {
  if (useStore.getState().streamingId !== id) return
  if (payload.tool) {
    const tool = payload.tool
    patchMessage(id, (m) => {
      const existing = m.tools ?? []
      if (tool.id) {
        const idx = existing.findIndex((t) => t.id === tool.id)
        if (idx >= 0) {
          const copy = [...existing]
          copy[idx] = { ...copy[idx], ...tool }
          return { tools: copy }
        }
      }
      return { tools: [...existing, tool] }
    })
  }
  if (typeof payload.token === 'string' && payload.token) {
    const token = payload.token
    patchMessage(id, (m) => ({ content: m.content + token }))
  }
  if (payload.done && payload.model) patchMessage(id, () => ({ model: payload.model }))
}

let restoredInitialThreads = false
let lastExchangeSeq = -1

async function restoreRecentConversations(): Promise<void> {
  if (restoredInitialThreads || navigation !== 0) return
  restoredInitialThreads = true
  const st = useStore.getState()
  const stale = () => navigation !== 0 || useStore.getState().messages !== st.messages || useStore.getState().threadId !== st.threadId
  const r = await kalki().post<{ threads?: ThreadSummary[] }>('/api/threads/list', {})
  if (stale()) return
  if (r.ok && Array.isArray(r.data?.threads) && r.data.threads.length > 0) {
    const sorted = [...r.data.threads].sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    useStore.setState({ recentThreads: sorted.slice(0, 12) })
    const newest = sorted[0]
    if (st.messages.length === 0 && Array.isArray(newest.messages) && newest.messages.length > 0) {
      useStore.setState({
        threadId: newest.id,
        messages: dedupeMessages(newest.messages),
      })
      kalki().activeThread?.set(newest.id)
    }
    return
  }
  // Fallback: hydrate from backend rolling /api/history if threads table is empty
  const hr = await kalki().get<{ history?: Array<{ role?: string; content?: string }> }>('/api/history')
  if (stale()) return
  if (hr.ok && Array.isArray(hr.data?.history) && hr.data.history.length > 0 && st.messages.length === 0) {
    const hydrated: Message[] = hr.data.history
      .filter((h) => h.content && (h.role === 'user' || h.role === 'assistant'))
      .map((h) => ({
        id: uid('m_'),
        role: h.role as 'user' | 'assistant',
        content: String(h.content || ''),
        ts: Date.now(),
        done: true,
      }))
    if (hydrated.length > 0) useStore.setState({ messages: hydrated })
  }
}

async function fetchStatusOnce(): Promise<void> {
  const { sidecar } = useStore.getState()
  if (sidecar.phase !== 'ready') return
  const hiddenParam = windowKind === 'main' ? (document.hidden ? '?hidden=1' : '?hidden=0') : ''
  const r = await kalki().get<Status>(`/api/status${hiddenParam}`)
  if (r.ok) {
    const nextOffset = typeof r.data?.focus?.serverTime === 'number' && Number.isFinite(r.data.focus.serverTime)
      ? r.data.focus.serverTime - Date.now() / 1000
      : useStore.getState().focusServerOffsetSec
    useStore.setState((s) => ({
      status: r.data,
      statusError: '',
      focusServerOffsetSec: nextOffset,
      emailUnreadCount: typeof r.data?.unreadImportant === 'number' ? r.data.unreadImportant : s.emailUnreadCount,
    }))
    void useStore.getState().refreshUnreadAlerts()
    void restoreRecentConversations()
  } else {
    useStore.setState({ statusError: (r.data as unknown as { error?: string })?.error || `HTTP ${r.status}` })
  }
}

let storeStarted = false
let focusNudgeTimer: ReturnType<typeof setTimeout> | null = null

export function startStore(): void {
  if (storeStarted) return
  storeStarted = true
  const k = kalki()
  k.sidecar?.()?.then((s) => {
    useStore.setState({ sidecar: s })
    if (s.phase === 'ready') void fetchStatusOnce()
  })
  k.onSidecar?.((s) => {
    const prev = useStore.getState().sidecar.phase
    useStore.setState({ sidecar: s })
    if (s.phase === 'ready' && prev !== 'ready') void fetchStatusOnce()
  })
  if (windowKind === 'main') {
    document.addEventListener('visibilitychange', () => {
      if (useStore.getState().sidecar.phase === 'ready') void fetchStatusOnce()
    })
  }
  k.events?.on?.((ev) => {
    if (ev.type === 'alert') {
      useStore.setState((s) => ({ unreadAlertsCount: s.unreadAlertsCount + 1 }))
      void useStore.getState().refreshUnreadAlerts()
    } else if (ev.type === 'alerts_changed') {
      void useStore.getState().refreshUnreadAlerts()
    } else if (ev.type === 'focus' && ev.data && typeof ev.data === 'object') {
      applyFocusSnapshot(ev.data as FocusStatus)
    } else if (ev.type === 'focus_nudge' && ev.data && typeof ev.data === 'object') {
      const d = ev.data as { app?: unknown; message?: unknown; title?: unknown; text?: unknown }
      const nudge: FocusNudge = {
        app: typeof d.app === 'string' ? d.app : undefined,
        message: String(d.message || d.text || d.title || 'Stay locked in — distraction detected.'),
        ts: Date.now(),
      }
      useStore.setState({ focusNudge: nudge })
      if (focusNudgeTimer) clearTimeout(focusNudgeTimer)
      focusNudgeTimer = setTimeout(() => {
        focusNudgeTimer = null
        useStore.setState({ focusNudge: null })
      }, 9000)
    } else if (ev.type === 'status' && ev.data && typeof ev.data === 'object') {
      const nextStatus = ev.data as Status
      useStore.setState((s) => ({
        status: nextStatus,
        statusError: '',
        emailUnreadCount:
          typeof nextStatus.unreadImportant === 'number' ? nextStatus.unreadImportant : s.emailUnreadCount,
        focusServerOffsetSec:
          typeof nextStatus.focus?.serverTime === 'number' && Number.isFinite(nextStatus.focus.serverTime)
            ? nextStatus.focus.serverTime - Date.now() / 1000
            : s.focusServerOffsetSec,
      }))
    } else if (ev.type === 'speaking' && ev.data && typeof ev.data === 'object') {
      const cur = useStore.getState().status
      if (cur) useStore.setState({ status: { ...cur, speaking: Boolean((ev.data as { speaking?: unknown }).speaking) } })
    } else if (ev.type === 'exchange' && ev.data && typeof ev.data === 'object') {
      const state = useStore.getState()
      const cur = state.status
      const ex = ev.data as Status['recentExchange'] & { seq?: number }
      if (cur && ex) {
        useStore.setState({
          status: {
            ...cur,
            conversationSeq: typeof ex.seq === 'number' ? ex.seq : cur.conversationSeq,
            recentExchange: ex,
          },
        })
      }
      const seqNum = typeof ex?.seq === 'number' ? ex.seq : -1
      const userLine = String(ex?.user || '').trim()
      const botLine = String(ex?.reply || '').trim()
      const isLiveExchange = ex?.source === 'live'
      if ((seqNum < 0 || seqNum !== lastExchangeSeq) && (userLine || botLine) && !state.streamingId) {
        if (seqNum >= 0) lastExchangeSeq = seqNum
        const curMsgs = useStore.getState().messages
        const switchingLiveThread = Boolean(isLiveExchange && ex?.threadId && state.threadId !== ex.threadId)
        const lastBot = curMsgs[curMsgs.length - 1]
        const lastUser = curMsgs[curMsgs.length - 2]
        const alreadyTrailing =
          !switchingLiveThread &&
          Boolean(userLine && botLine && lastUser?.role === 'user' && lastBot?.role === 'assistant'
            && lastUser.content.trim() === userLine && lastBot.content.trim() === botLine)
        if (!alreadyTrailing) {
          const nowTs = Date.now()
          const appended: Message[] = []
          if (userLine) appended.push({ id: uid('m_'), role: 'user', content: userLine, ts: nowTs, done: true })
          if (botLine) appended.push({ id: uid('m_'), role: 'assistant', content: botLine, ts: nowTs, done: true })
          if (appended.length > 0) {
            useStore.setState((s) => ({
              messages: switchingLiveThread ? appended : dedupeMessages([...s.messages, ...appended]),
              ...(ex?.threadId && (s.messages.length === 0 || switchingLiveThread) ? { threadId: ex.threadId } : {}),
            }))
            if (switchingLiveThread && ex?.threadId && windowKind === 'main') {
              kalki().activeThread?.set(ex.threadId)
            }
          }
        }
        // Backend _share_exchange already wrote this exchange to SQLite: refresh sidebar & sync from main.
        if (windowKind === 'main') {
          void useStore.getState().refreshThreads().then(() => {
            if (!switchingLiveThread || !ex?.threadId) return
            const hit = useStore.getState().recentThreads.find((t) => t.id === ex.threadId)
            if (hit && Array.isArray(hit.messages) && hit.messages.length > useStore.getState().messages.length && !useStore.getState().streamingId) {
              useStore.setState({ threadId: hit.id, messages: dedupeMessages(hit.messages) })
            }
          })
          void kalki().sync.now()
        }
      }
    }
  })
  k.account?.onChange?.((acc) => {
    if (acc.phase === 'signedOut') {
      navigation++
      useStore.setState({ threadId: uid('t_'), messages: [], streamingId: null, homeMode: 'voice' })
    }
  })
  k.activeThread?.onChange?.((tid) => {
    if (!tid || useStore.getState().streamingId) return
    if (useStore.getState().threadId !== tid) {
      navigation++
      useStore.setState({ threadId: tid, messages: [] })
    }
  })
  k.chat?.onFrame?.(onFrame)
  k.chat?.onEnd?.((end) => finish(end.id, end))
}
