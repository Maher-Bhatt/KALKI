/**
 * Encrypted chat sync between KALKI's local Python SQLite store and the account site.
 *
 * - Per-account cursor and known timestamps live in userData/sync-<userId>.json.
 * - A separate userData/sync-owners.json maps each local thread id to the account that
 *   owns it, so signing in with a second account on the same PC never uploads the first
 *   account's local threads.
 * - One pass pulls pages until `more === false` (remote deletes remove locally if known;
 *   newer remote threads upsert locally), then pushes local changes and local deletions
 *   in batches of up to 50. Never runs two passes at once.
 */
import { app } from 'electron'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { accountFetch, accountState } from './account'
import type { Sidecar } from './sidecar'

export type SyncPhase = 'idle' | 'syncing' | 'synced' | 'offline' | 'error'

export interface SyncState {
  phase: SyncPhase
  lastSyncedAt: number | null
  error?: string
  notice?: string
}

interface LocalThread {
  id: string
  title?: string
  createdAt?: number
  updatedAt: number
  pinned?: boolean
  archived?: boolean
  model?: string
  messages?: unknown[]
  [key: string]: unknown
}

interface LocalThreadSummary {
  id: string
  updatedAt: number
}

interface RemoteItem {
  id: string
  updatedAt: number
  deleted: boolean
  thread: Record<string, unknown> | null
}

interface PullResponse {
  threads: RemoteItem[]
  cursor: number
  more: boolean
  error?: string
}

interface PushItem {
  id: string
  updatedAt: number
  deleted?: boolean
  thread?: LocalThread
}

interface PushResponse {
  saved?: number
  skipped?: string[]
  error?: string
}

interface AccountSyncFile {
  cursor: number
  known: Record<string, number>
  lastSyncedAt: number | null
}

const SYNC_EVERY_MS = 60_000
const BATCH_SIZE = 50

let sidecarRef: Sidecar | null = null
let broadcastFn: ((s: SyncState) => void) | null = null
let state: SyncState = { phase: 'idle', lastSyncedAt: null }
let intervalId: ReturnType<typeof setInterval> | null = null
let running: Promise<SyncState> | null = null
let rerun = false
let activeSession = 0
const oversized = new Map<string, number>()

const safeUserId = (userId: string): string => userId.replace(/[^A-Za-z0-9_-]/g, '_')
const syncFile = (userId: string): string => join(app.getPath('userData'), `sync-${safeUserId(userId)}.json`)
const ownersFile = (): string => join(app.getPath('userData'), 'sync-owners.json')

function writeAtomic(file: string, data: unknown): void {
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2))
  renameSync(tmp, file)
}

function loadSyncFile(userId: string): AccountSyncFile {
  const path = syncFile(userId)
  if (!existsSync(path)) return { cursor: 0, known: {}, lastSyncedAt: null }
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<AccountSyncFile>
    const cursor = typeof raw.cursor === 'number' && Number.isFinite(raw.cursor) && raw.cursor >= 0 ? Math.floor(raw.cursor) : 0
    const known: Record<string, number> = {}
    if (raw.known && typeof raw.known === 'object') {
      for (const [id, ts] of Object.entries(raw.known)) {
        if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) known[id] = ts
      }
    }
    const lastSyncedAt = typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? raw.lastSyncedAt : null
    return { cursor, known, lastSyncedAt }
  } catch {
    return { cursor: 0, known: {}, lastSyncedAt: null }
  }
}

function loadOwners(): Record<string, string> {
  const path = ownersFile()
  if (!existsSync(path)) return {}
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
    const out: Record<string, string> = {}
    if (raw && typeof raw === 'object') {
      for (const [id, owner] of Object.entries(raw)) {
        if (typeof owner === 'string' && owner) out[id] = owner
      }
    }
    return out
  } catch {
    return {}
  }
}

function setState(next: SyncState): SyncState {
  state = next
  broadcastFn?.(state)
  return state
}

function stillSignedIn(userId: string, session: number): boolean {
  if (session !== activeSession) return false
  const acc = accountState()
  return acc.phase === 'signedIn' && acc.user.id === userId
}

async function waitForSidecar(sidecar: Sidecar, ms = 15_000): Promise<boolean> {
  const phase = () => sidecar.state.phase
  if (phase() === 'ready') return true
  if (phase() !== 'starting') return false
  const until = Date.now() + ms
  while (phase() === 'starting' && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 250))
  }
  return phase() === 'ready'
}

async function listLocalSummary(sidecar: Sidecar): Promise<LocalThreadSummary[] | null> {
  const r = await sidecar.request('POST', '/api/threads/list', { summary: true })
  const threads = (r.data as { threads?: unknown } | null)?.threads
  if (!r.ok || !Array.isArray(threads)) return null
  return threads.filter(
    (t): t is LocalThreadSummary =>
      !!t && typeof t === 'object' && typeof (t as LocalThreadSummary).id === 'string' &&
      typeof (t as LocalThreadSummary).updatedAt === 'number',
  )
}

async function listLocalByIds(sidecar: Sidecar, ids: string[]): Promise<LocalThread[] | null> {
  if (!ids.length) return []
  const out: LocalThread[] = []
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const r = await sidecar.request('POST', '/api/threads/list', { ids: ids.slice(i, i + BATCH_SIZE) })
    const threads = (r.data as { threads?: unknown } | null)?.threads
    if (!r.ok || !Array.isArray(threads)) return null
    for (const t of threads) {
      if (t && typeof t === 'object' && typeof (t as LocalThread).id === 'string') out.push(t as LocalThread)
    }
  }
  return out
}

export function initSync(sidecar: Sidecar, onChange: (s: SyncState) => void): void {
  sidecarRef = sidecar
  broadcastFn = onChange
}

export function syncState(): SyncState {
  return state
}

/** True when a local thread belongs to a different account than the one currently signed in. */
export function isForeignThread(threadId: unknown): boolean {
  if (typeof threadId !== 'string' || !threadId) return false
  const owner = loadOwners()[threadId]
  if (!owner) return false
  const acc = accountState()
  return acc.phase !== 'signedIn' || owner !== acc.user.id
}

/** Filter local threads so an account never sees another account's threads on a shared PC. */
export function filterOwnedThreads<T>(threads: T[]): T[] {
  const owners = loadOwners()
  const acc = accountState()
  const currentUserId = acc.phase === 'signedIn' ? acc.user.id : null
  return threads.filter((item) => {
    if (!item || typeof item !== 'object') return false
    const id = (item as { id?: unknown }).id
    if (typeof id !== 'string') return false
    const owner = owners[id]
    return !owner || (currentUserId !== null && owner === currentUserId)
  })
}

/** Remember which account created/saved a local thread so another account won't upload it later. */
export function noteLocalThreadOwner(threadId: unknown): void {
  if (typeof threadId !== 'string' || !threadId) return
  const acc = accountState()
  if (acc.phase !== 'signedIn') return
  const owners = loadOwners()
  if (owners[threadId]) return
  owners[threadId] = acc.user.id
  writeAtomic(ownersFile(), owners)
}

export function startSync(): void {
  stopSync()
  activeSession++
  const acc = accountState()
  if (acc.phase !== 'signedIn') return
  const saved = loadSyncFile(acc.user.id)
  setState({ phase: 'idle', lastSyncedAt: saved.lastSyncedAt })
  intervalId = setInterval(() => { void syncNow() }, SYNC_EVERY_MS)
  void syncNow()
}

export function stopSync(): void {
  activeSession++
  rerun = false
  oversized.clear()
  if (intervalId) clearInterval(intervalId)
  intervalId = null
  setState({ phase: 'idle', lastSyncedAt: null })
}

export function syncNow(): Promise<SyncState> {
  if (running) {
    rerun = true
    return running
  }
  running = runLoop().finally(() => { running = null })
  return running
}

async function runLoop(): Promise<SyncState> {
  let latest = state
  do {
    rerun = false
    latest = await runPass()
  } while (rerun && accountState().phase === 'signedIn')
  return latest
}

async function runPass(): Promise<SyncState> {
  const acc = accountState()
  const sidecar = sidecarRef
  if (acc.phase !== 'signedIn' || !sidecar) return state

  const userId = acc.user.id
  const session = activeSession
  const isFirstSync = !existsSync(syncFile(userId))
  const syncData = loadSyncFile(userId)
  const owners = loadOwners()
  const prevSyncedAt = state.lastSyncedAt ?? syncData.lastSyncedAt
  const prevNotice = state.notice
  let claimedLegacy = 0

  if (!(await waitForSidecar(sidecar))) {
    return stillSignedIn(userId, session) ? state : setState({ phase: 'idle', lastSyncedAt: null })
  }
  if (!stillSignedIn(userId, session)) return state

  setState({ phase: 'syncing', lastSyncedAt: prevSyncedAt, ...(prevNotice ? { notice: prevNotice } : {}) })

  const initialSummary = await listLocalSummary(sidecar)
  if (!initialSummary) {
    return stillSignedIn(userId, session)
      ? setState({ phase: 'error', lastSyncedAt: prevSyncedAt, error: "Couldn't read local chats." })
      : state
  }
  const localMap = new Map<string, number>(initialSummary.map((t) => [t.id, t.updatedAt]))

  // ── 1. Pull ────────────────────────────────────────────────────────────────
  let more = true
  while (more) {
    if (!stillSignedIn(userId, session)) return state
    let res: { status: number; data: PullResponse | null }
    try {
      res = await accountFetch<PullResponse>(`/api/desktop/threads?after=${syncData.cursor}`)
    } catch {
      return stillSignedIn(userId, session)
        ? setState({ phase: 'offline', lastSyncedAt: prevSyncedAt })
        : state
    }
    if (!stillSignedIn(userId, session)) return state
    if (res.status === 401 || res.status === 403) {
      return setState({ phase: 'error', lastSyncedAt: prevSyncedAt, error: 'Sign in again to sync chats.' })
    }
    if (res.status !== 200 || !res.data || !Array.isArray(res.data.threads)) {
      return setState(res.status >= 500
        ? { phase: 'offline', lastSyncedAt: prevSyncedAt }
        : { phase: 'error', lastSyncedAt: prevSyncedAt, error: res.data?.error || 'Chat sync failed.' })
    }

    for (const item of res.data.threads) {
      if (!item || typeof item.id !== 'string' || typeof item.updatedAt !== 'number') continue
      const localUpdatedAt = localMap.get(item.id)
      const knownAt = syncData.known[item.id]

      if (item.deleted) {
        // Delete locally only if known to this account, and don't clobber a newer local edit.
        if (knownAt !== undefined) {
          if (localUpdatedAt !== undefined && localUpdatedAt > item.updatedAt) continue
          if (localUpdatedAt !== undefined) {
            const del = await sidecar.request('POST', '/api/threads/delete', { id: item.id })
            if (!del.ok) continue
            localMap.delete(item.id)
          }
          delete syncData.known[item.id]
          if (owners[item.id] === userId) delete owners[item.id]
        }
      } else if (item.thread && typeof item.thread === 'object') {
        if (owners[item.id] && owners[item.id] !== userId) continue
        if (localUpdatedAt === undefined || item.updatedAt > localUpdatedAt) {
          const toSave: LocalThread = { ...item.thread, id: item.id, updatedAt: item.updatedAt }
          const saved = await sidecar.request('POST', '/api/threads/save', { thread: toSave, replaceMessages: true })
          if (!saved.ok) continue
          localMap.set(item.id, item.updatedAt)
          syncData.known[item.id] = item.updatedAt
          owners[item.id] = userId
        } else {
          syncData.known[item.id] = Math.max(knownAt ?? 0, item.updatedAt)
          if (!owners[item.id]) owners[item.id] = userId
        }
      }
    }

    if (typeof res.data.cursor === 'number' && Number.isFinite(res.data.cursor) && res.data.cursor > syncData.cursor) {
      syncData.cursor = res.data.cursor
    }
    writeAtomic(syncFile(userId), syncData)
    writeAtomic(ownersFile(), owners)
    more = res.data.more === true
  }

  // ── 2. Push ────────────────────────────────────────────────────────────────
  if (!stillSignedIn(userId, session)) return state
  const currentSummary = await listLocalSummary(sidecar)
  if (!currentSummary) {
    return stillSignedIn(userId, session)
      ? setState({ phase: 'error', lastSyncedAt: prevSyncedAt, error: "Couldn't read local chats." })
      : state
  }
  const currentIds = new Set(currentSummary.map((t) => t.id))

  const changedIds: string[] = []
  for (const entry of currentSummary) {
    if (owners[entry.id] && owners[entry.id] !== userId) continue
    if (!Number.isFinite(entry.updatedAt) || entry.updatedAt <= 0) continue
    if (oversized.get(entry.id) === entry.updatedAt) continue
    if (entry.updatedAt > (syncData.known[entry.id] ?? 0)) {
      changedIds.push(entry.id)
    }
  }

  const toPush: PushItem[] = []
  if (changedIds.length > 0) {
    const changedThreads = await listLocalByIds(sidecar, changedIds)
    if (!changedThreads) {
      return stillSignedIn(userId, session)
        ? setState({ phase: 'error', lastSyncedAt: prevSyncedAt, error: "Couldn't read local chats." })
        : state
    }
    for (const thread of changedThreads) {
      if (typeof thread.updatedAt === 'number' && Number.isFinite(thread.updatedAt) && thread.updatedAt > 0) {
        toPush.push({ id: thread.id, updatedAt: thread.updatedAt, thread })
      }
    }
  }
  for (const [id, prevUpdatedAt] of Object.entries(syncData.known)) {
    if (!currentIds.has(id) && (!owners[id] || owners[id] === userId)) {
      toPush.push({ id, deleted: true, updatedAt: Math.max(Date.now(), prevUpdatedAt + 1) })
    }
  }

  for (let i = 0; i < toPush.length; i += BATCH_SIZE) {
    if (!stillSignedIn(userId, session)) return state
    const batch = toPush.slice(i, i + BATCH_SIZE)
    let res: { status: number; data: PushResponse | null }
    try {
      res = await accountFetch<PushResponse>('/api/desktop/threads', {
        method: 'POST',
        body: JSON.stringify({ threads: batch }),
      })
    } catch {
      return stillSignedIn(userId, session)
        ? setState({ phase: 'offline', lastSyncedAt: prevSyncedAt })
        : state
    }
    if (!stillSignedIn(userId, session)) return state
    if (res.status === 401 || res.status === 403) {
      return setState({ phase: 'error', lastSyncedAt: prevSyncedAt, error: 'Sign in again to sync chats.' })
    }
    if (res.status !== 200 || !res.data) {
      return setState(res.status >= 500
        ? { phase: 'offline', lastSyncedAt: prevSyncedAt }
        : { phase: 'error', lastSyncedAt: prevSyncedAt, error: res.data?.error || 'Chat sync failed.' })
    }

    const skipped = new Set(Array.isArray(res.data.skipped) ? res.data.skipped : [])
    for (const item of batch) {
      if (skipped.has(item.id)) {
        if (!item.deleted) oversized.set(item.id, item.updatedAt)
        continue
      }
      if (item.deleted) {
        delete syncData.known[item.id]
        if (owners[item.id] === userId) delete owners[item.id]
      } else {
        if (isFirstSync && !owners[item.id]) claimedLegacy++
        syncData.known[item.id] = item.updatedAt
        owners[item.id] = userId
      }
    }
    writeAtomic(syncFile(userId), syncData)
    writeAtomic(ownersFile(), owners)
  }

  if (!stillSignedIn(userId, session)) return state
  const now = Date.now()
  syncData.lastSyncedAt = now
  writeAtomic(syncFile(userId), syncData)
  const notice = claimedLegacy > 0
    ? `Moved ${claimedLegacy} existing local chat${claimedLegacy === 1 ? '' : 's'} to your account.`
    : prevNotice
  return setState({ phase: 'synced', lastSyncedAt: now, ...(notice ? { notice } : {}) })
}
