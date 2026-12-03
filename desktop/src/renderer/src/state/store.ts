/**
 * App state. Everything shown comes from the service: the sidecar phase, the polled
 * /api/status, and the conversation as it streams. Nothing here is made up.
 */
import { create } from 'zustand'
import { kalki, uid, type ChatEnd, type ChatFrame, type SidecarState, type ToolCard } from '@/lib/bridge'

export interface Status {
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
  focus?: { active?: boolean; remainingSec?: number; minutes?: number; label?: string } | null
  conversationSeq?: number
  recentExchange?: { seq?: number; threadId?: string | null; user?: string; reply?: string; ts?: number } | null
  quietActive?: boolean
}

export interface Message {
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
  statusError: string
  homeMode: 'voice' | 'chat'
  threadId: string
  messages: Message[]
  recentThreads: ThreadSummary[]
  streamingId: string | null
  startupGreeting: string
  unreadAlertsCount: number
  setUnreadAlertsCount(count: number): void
  setStartupGreeting(text: string): void
  setHomeMode(mode: 'voice' | 'chat'): void
  send(text: string): Promise<void>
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

export const useStore = create<State>((set, get) => ({
  sidecar: { phase: 'starting', port: 0, owned: false, detail: '' },
  status: null,
  statusError: '',
  homeMode: 'voice',
  threadId: uid('t_'),
  messages: [],
  recentThreads: [],
  streamingId: null,
  startupGreeting: '',
  unreadAlertsCount: 0,

  setUnreadAlertsCount: (count) => set({ unreadAlertsCount: Math.max(0, count) }),
  setStartupGreeting: (text) => set({ startupGreeting: text }),
  setHomeMode: (mode) => set({ homeMode: mode }),

  newConversation: () => {
    if (get().streamingId) return
    const nextTid = uid('t_')
    set({ threadId: nextTid, messages: [], homeMode: 'voice' })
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
    const r = await kalki().post<{ threads?: ThreadSummary[] }>('/api/threads/list', {})
    if (!r.ok || !Array.isArray(r.data?.threads)) return
    const sorted = [...r.data.threads].sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    const hit = sorted.find((t) => t.id === targetId)
    if (hit) {
      set({
        threadId: hit.id,
        messages: Array.isArray(hit.messages) ? dedupeMessages(hit.messages) : [],
        recentThreads: sorted.slice(0, 12),
        homeMode: 'chat',
      })
      kalki().activeThread?.set(hit.id)
    }
  },

  send: async (text) => {
    const content = text.trim()
    if (!content || get().streamingId) return
    const user: Message = { id: uid('m_'), role: 'user', content, ts: Date.now(), done: true }
    const reply: Message = { id: uid('m_'), role: 'assistant', content: '', ts: Date.now(), tools: [] }
    const history = [...get().messages, user]
    set({ messages: [...history, reply], streamingId: reply.id, homeMode: 'chat' })
    const started = await kalki().chat.start(reply.id, {
      messages: history.filter((m) => !m.failed).map(({ role, content }) => ({ role, content })),
      stream: true,
      threadId: get().threadId,
    })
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
    const reply: Message = { id: uid('m_'), role: 'assistant', content: '', ts: Date.now(), tools: [] }
    set({ messages: [...priorHistory, reply], streamingId: reply.id, homeMode: 'chat' })
    const started = await kalki().chat.start(reply.id, {
      messages: priorHistory.filter((m) => !m.failed).map(({ role, content }) => ({ role, content })),
      stream: true,
      threadId: get().threadId,
    })
    if (!started) finish(reply.id, { id: reply.id, error: "Couldn't restart the request." })
  },

  stop: async () => {
    const id = get().streamingId
    if (id) await kalki().chat.stop(id)
  },
}))

function patchMessage(id: string, patch: (m: Message) => Partial<Message>): void {
  useStore.setState((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch(m) } : m)) }))
}

function finish(id: string, end: ChatEnd): void {
  patchMessage(id, (m) => ({
    done: true,
    failed: !!end.error && !m.content,
    error: end.error && !m.content ? end.error : undefined,
  }))
  useStore.setState({ streamingId: null })
  void saveThread()
}

/** Keep the conversation in KALKI's history, so it's there in the classic app and for voice. */
async function saveThread(): Promise<void> {
  if (windowKind !== 'main') return
  const { threadId, messages } = useStore.getState()
  const first = messages.find((m) => m.role === 'user')
  if (!first) return
  const r = await kalki().post('/api/threads/save', {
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
        ...(m.model ? { model: m.model } : {}),
        ...(m.tools && m.tools.length > 0 ? { tools: m.tools } : {}),
      })),
    },
  })
  if (r.ok) {
    void useStore.getState().refreshThreads()
    void kalki().sync.now()
  }
}

function onFrame({ id, payload }: ChatFrame): void {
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
  if (restoredInitialThreads) return
  restoredInitialThreads = true
  const st = useStore.getState()
  const r = await kalki().post<{ threads?: ThreadSummary[] }>('/api/threads/list', {})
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
  const r = await kalki().get<Status>('/api/status')
  if (r.ok) {
    useStore.setState({ status: r.data, statusError: '' })
    void restoreRecentConversations()
  } else {
    useStore.setState({ statusError: (r.data as unknown as { error?: string })?.error || `HTTP ${r.status}` })
  }
}

let storeStarted = false

export function startStore(): void {
  if (storeStarted) return
  storeStarted = true
  const k = kalki()
  k.sidecar().then((s) => {
    useStore.setState({ sidecar: s })
    if (s.phase === 'ready') void fetchStatusOnce()
  })
  k.onSidecar((s) => {
    const prev = useStore.getState().sidecar.phase
    useStore.setState({ sidecar: s })
    if (s.phase === 'ready' && prev !== 'ready') void fetchStatusOnce()
  })
  k.events.on((ev) => {
    if (ev.type === 'alert') {
      useStore.setState((s) => ({ unreadAlertsCount: s.unreadAlertsCount + 1 }))
    } else if (ev.type === 'status' && ev.data && typeof ev.data === 'object') {
      const nextStatus = ev.data as Status
      useStore.setState((s) => ({
        status: nextStatus,
        statusError: '',
        unreadAlertsCount:
          typeof nextStatus.unreadImportant === 'number' ? nextStatus.unreadImportant : s.unreadAlertsCount,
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
      if ((seqNum < 0 || seqNum !== lastExchangeSeq) && (userLine || botLine) && !state.streamingId) {
        if (seqNum >= 0) lastExchangeSeq = seqNum
        const curMsgs = useStore.getState().messages
        const lastBot = curMsgs[curMsgs.length - 1]
        const lastUser = curMsgs[curMsgs.length - 2]
        const alreadyTrailing =
          Boolean(userLine && botLine && lastUser?.role === 'user' && lastBot?.role === 'assistant'
            && lastUser.content.trim() === userLine && lastBot.content.trim() === botLine)
        if (!alreadyTrailing) {
          const nowTs = Date.now()
          const appended: Message[] = []
          if (userLine) appended.push({ id: uid('m_'), role: 'user', content: userLine, ts: nowTs, done: true })
          if (botLine) appended.push({ id: uid('m_'), role: 'assistant', content: botLine, ts: nowTs, done: true })
          if (appended.length > 0) {
            useStore.setState((s) => ({
              messages: dedupeMessages([...s.messages, ...appended]),
              ...(ex?.threadId && s.messages.length === 0 ? { threadId: ex.threadId } : {}),
            }))
          }
        }
        // Backend _share_exchange already wrote this exchange to SQLite: only refresh sidebar & sync once from main.
        if (windowKind === 'main') {
          void useStore.getState().refreshThreads()
          void kalki().sync.now()
        }
      }
    }
  })
  k.account.onChange((acc) => {
    if (acc.phase === 'signedOut') {
      useStore.setState({ threadId: uid('t_'), messages: [], streamingId: null, homeMode: 'voice' })
    }
  })
  k.activeThread?.onChange((tid) => {
    if (!tid || useStore.getState().streamingId) return
    if (useStore.getState().threadId !== tid) {
      useStore.setState({ threadId: tid })
    }
  })
  k.chat.onFrame(onFrame)
  k.chat.onEnd((end) => finish(end.id, end))
}
