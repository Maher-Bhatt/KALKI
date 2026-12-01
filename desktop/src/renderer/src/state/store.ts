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
  storeError: string
  cpu?: number
  ram?: number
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

interface State {
  sidecar: SidecarState
  status: Status | null
  statusError: string
  homeMode: 'voice' | 'chat'
  threadId: string
  messages: Message[]
  streamingId: string | null
  startupGreeting: string
  setStartupGreeting(text: string): void
  setHomeMode(mode: 'voice' | 'chat'): void
  send(text: string): Promise<void>
  stop(): Promise<void>
  newConversation(): void
  loadThread(threadId: string): Promise<void>
}

export const useStore = create<State>((set, get) => ({
  sidecar: { phase: 'starting', port: 0, owned: false, detail: '' },
  status: null,
  statusError: '',
  homeMode: 'voice',
  threadId: uid('t_'),
  messages: [],
  streamingId: null,
  startupGreeting: '',

  setStartupGreeting: (text) => set({ startupGreeting: text }),
  setHomeMode: (mode) => set({ homeMode: mode }),

  newConversation: () => {
    if (get().streamingId) return
    set({ threadId: uid('t_'), messages: [] })
  },

  loadThread: async (targetId) => {
    if (get().streamingId) return
    const r = await kalki().get<{ threads?: Array<{ id: string; messages?: Message[] }> }>('/api/threads/list')
    if (!r.ok || !Array.isArray(r.data?.threads)) return
    const hit = r.data.threads.find((t) => t.id === targetId)
    if (hit) {
      set({
        threadId: hit.id,
        messages: Array.isArray(hit.messages) ? hit.messages : [],
        homeMode: 'chat',
      })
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
  const { threadId, messages } = useStore.getState()
  const first = messages.find((m) => m.role === 'user')
  if (!first) return
  const r = await kalki().post('/api/threads/save', {
    thread: {
      id: threadId,
      title: first.content.slice(0, 60),
      updatedAt: Date.now(),
      messages: messages.filter((m) => m.content).map((m) => ({
        id: m.id, role: m.role, content: m.content, ts: m.ts, done: m.done, ...(m.model ? { model: m.model } : {}),
      })),
    },
  })
  if (r.ok) void kalki().sync.now()
}

function onFrame({ id, payload }: ChatFrame): void {
  if (payload.tool) {
    const tool = payload.tool
    patchMessage(id, (m) => ({ tools: [...(m.tools ?? []), tool] }))
  }
  if (typeof payload.token === 'string' && payload.token) {
    const token = payload.token
    patchMessage(id, (m) => ({ content: m.content + token }))
  }
  if (payload.done && payload.model) patchMessage(id, () => ({ model: payload.model }))
}

async function fetchStatusOnce(): Promise<void> {
  const { sidecar } = useStore.getState()
  if (sidecar.phase !== 'ready') return
  const r = await kalki().get<Status>('/api/status')
  if (r.ok) useStore.setState({ status: r.data, statusError: '' })
  else useStore.setState({ statusError: (r.data as unknown as { error?: string })?.error || `HTTP ${r.status}` })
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
    if (ev.type === 'status' && ev.data && typeof ev.data === 'object') {
      useStore.setState({ status: ev.data as Status, statusError: '' })
    } else if (ev.type === 'speaking' && ev.data && typeof ev.data === 'object') {
      const cur = useStore.getState().status
      if (cur) useStore.setState({ status: { ...cur, speaking: Boolean((ev.data as { speaking?: unknown }).speaking) } })
    } else if (ev.type === 'exchange' && ev.data && typeof ev.data === 'object') {
      const cur = useStore.getState().status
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
    }
  })
  k.account.onChange((acc) => {
    if (acc.phase === 'signedOut') {
      useStore.setState({ threadId: uid('t_'), messages: [], streamingId: null, homeMode: 'voice' })
    }
  })
  k.chat.onFrame(onFrame)
  k.chat.onEnd((end) => finish(end.id, end))
}
