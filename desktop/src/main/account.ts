/**
 * The KALKI account on this PC.
 *
 * Signing in happens in the user's own browser on the KALKI account site (Clerk), never
 * inside the app. The app sends a random challenge; the site hands back a one-time code
 * through kalki://auth/callback; the app redeems it with the secret verifier only it holds
 * (PKCE-style), then keeps the returned desktop token encrypted with Windows (DPAPI via
 * Electron safeStorage). See web/lib/desktopAuth.ts for the other half.
 */
import { isStoreBuild } from './updater'
import { desktopChannel } from './desktopChannel'
import { app, safeStorage, shell } from 'electron'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { accessWindow } from '../shared/accessWindow'

export const PROTOCOL = 'kalki'

/** Where the account site lives. Local in development; the hosted site once deployed. */
export const ACCOUNT_URL = (process.env.KALKI_ACCOUNT_URL || (app.isPackaged ? 'https://www.getkalki.xyz' : 'http://localhost:3000')).replace(/\/$/, '')

export type Provider = 'oauth_google' | 'oauth_github' | 'oauth_discord' | 'oauth_microsoft'
const PROVIDERS = new Set<Provider>(['oauth_google', 'oauth_github', 'oauth_discord', 'oauth_microsoft'])

export interface TalkKeyProfile { kind: 'mouse' | 'key'; code: number; label: string }
export interface Profile {
  onboarded: boolean
  name: string
  persona: 'buddy' | 'savage' | 'calm' | ''
  humor: 0 | 1 | 2
  replyLength: 'short' | 'normal' | 'detailed'
  talkKey: TalkKeyProfile | null
  copilotKey?: TalkKeyProfile | null
  language?: string
  foundVia?: string
  workMode?: string
  ttsVoice?: string
  stylePreset?: string
  behaviorNotes?: string
  proactive?: boolean
  plan?: 'free' | 'pro' | 'ultra'
  appVersion?: string
  osInfo?: string
}
export interface FounderMemberInfo {
  memberNumber: number
  meetStatus: string
  userNote: string
  meetUrl: string
  bookingUrl: string
}
export interface FoundersStats {
  total: number
  claimed: number
  remaining: number
  available: boolean
  mySpot?: FounderMemberInfo | null
}
export interface UserBilling {
  plan: 'pro' | 'ultra'
  period: 'monthly' | 'yearly'
  status: string
  until: number
  accessEndsAt?: number
  startedAt?: number | null
  cyclesPaid?: number | null
  currency?: string | null
  provider?: 'razorpay' | 'manual' | 'trial'
}
export interface User {
  id: string
  name: string
  firstName: string
  email: string
  imageUrl: string
  profile: Profile
  billing?: UserBilling | null
  founderMember?: FounderMemberInfo | null
  foundersStats?: FoundersStats | null
  ownedMarketplaceIds?: string[]
}

export type AccountState =
  | { phase: 'checking' }
  | { phase: 'signedOut'; error?: string }
  | { phase: 'waiting'; provider?: Provider }
  | { phase: 'signedIn'; user: User; offline?: boolean; restoredSession?: boolean }

interface Stored { token: string; expiresAt: number; user?: User }

const PENDING_MS = 10 * 60_000

let state: AccountState = { phase: 'checking' }
let stored: Stored | null = null
interface PendingSignIn { state: string; verifier: string; at: number }
let pending: PendingSignIn | null = null
const listeners = new Set<(s: AccountState) => void>()

const file = (): string => join(app.getPath('userData'), 'account.bin')
const pendingFile = (): string => join(app.getPath('userData'), 'signin-pending.bin')

/** The sign-in in progress, kept encrypted on disk too: if KALKI restarts (or Windows starts a
 *  fresh copy for the kalki:// link) before the browser hands back, it can still finish. */
function savePending(next: PendingSignIn | null): void {
  pending = next
  try {
    if (!next) { rmSync(pendingFile(), { force: true }); return }
    if (safeStorage.isEncryptionAvailable()) writeFileSync(pendingFile(), safeStorage.encryptString(JSON.stringify(next)))
  } catch { /* memory copy still works for this run */ }
}

function loadPending(): PendingSignIn | null {
  if (pending) return pending
  try {
    if (!existsSync(pendingFile()) || !safeStorage.isEncryptionAvailable()) return null
    const v = JSON.parse(safeStorage.decryptString(readFileSync(pendingFile()))) as PendingSignIn
    return typeof v?.state === 'string' && typeof v.verifier === 'string' && typeof v.at === 'number' ? v : null
  } catch {
    return null
  }
}

let expiry: ReturnType<typeof setTimeout> | undefined

function set(next: AccountState): void {
  clearTimeout(expiry)
  if (next.phase === 'signedIn') {
    const user = next.user
    const until = user.billing?.accessEndsAt ?? user.billing?.until
    const plan = accessWindow(user.profile.plan, until, Date.now())
    if (plan !== user.profile.plan) {
      next = { ...next, user: { ...user, profile: { ...user.profile, plan } } }
    } else if (plan !== 'free' && until) {
      expiry = setTimeout(() => {
        if (state !== next) return
        set(next)
        if (Date.now() >= until) void refreshAccount(0)
      }, Math.max(1, Math.min(until - Date.now(), 2_000_000_000)))
      if (typeof expiry === 'object') expiry.unref()
    }
  }
  state = next
  for (const fn of listeners) fn(state)
}

export function accountState(): AccountState {
  return state
}

/** Hosted account URL + token for the local Python sidecar's KALKI Cloud fallback (in memory only). */
export function cloudCredentials(): { url: string; token: string } | null {
  if (state.phase !== 'signedIn' || !stored?.token) return null
  return { url: ACCOUNT_URL, token: stored.token }
}

export function onAccountChange(fn: (s: AccountState) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function save(next: Stored | null): void {
  stored = next
  if (!next) {
    rmSync(file(), { force: true })
    return
  }
  // Only ever written encrypted. If the OS can't encrypt, keep it in memory for this run.
  if (!safeStorage.isEncryptionAvailable()) return
  const tmp = `${file()}.tmp`
  writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(next)))
  renameSync(tmp, file())
}

function load(): Stored | null {
  if (!existsSync(file()) || !safeStorage.isEncryptionAvailable()) return null
  try {
    const value = JSON.parse(safeStorage.decryptString(readFileSync(file()))) as Stored
    if (typeof value.token !== 'string' || typeof value.expiresAt !== 'number') return null
    if (value.expiresAt * 1000 < Date.now()) return null
    return value
  } catch {
    return null
  }
}

export async function accountFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<{ status: number; data: T | null }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  }
  if (stored) headers.Authorization = `Bearer ${stored.token}`
  const res = await fetch(`${ACCOUNT_URL}${path}`, { ...init, headers, signal: AbortSignal.timeout(15_000) })
  let data: T | null = null
  try { data = (await res.json()) as T } catch { /* empty body */ }
  return { status: res.status, data }
}

let attempt = 0
let reload = 0
let pendingProfilePatch: Partial<Profile> | null = null

/** Ask the account site who we are. Offline? Keep the last known user. */
async function refreshUser(): Promise<void> {
  const request = ++reload
  const token = stored?.token
  const stale = () => request !== reload || !token || token !== stored?.token
  if (!token) return
  try {
    if (pendingProfilePatch && stored) {
      const sent = pendingProfilePatch
      const pr = await accountFetch<{ profile?: Profile }>('/api/desktop/profile', {
        method: 'POST',
        body: JSON.stringify(pendingProfilePatch),
      }).catch(() => null)
      if (stale()) return
      if (pr?.status === 200 && sent === pendingProfilePatch) pendingProfilePatch = null
    }
    const channel = desktopChannel(process.platform, isStoreBuild(), app.isPackaged)
    const r = await accountFetch<User>('/api/desktop/me', {
      headers: channel ? { 'X-Kalki-Channel': channel, 'X-Kalki-Version': app.getVersion() } : {},
    })
    if (stale()) return
    if (r.status === 200 && r.data) {
      save({ ...stored!, user: r.data })
      set({ phase: 'signedIn', user: r.data })
    } else if (r.status === 401 || r.status === 404) {
      pendingProfilePatch = null
      save(null)
      set({ phase: 'signedOut', error: r.status === 404 ? 'That account no longer exists.' : undefined })
    } else if (stored?.user) {
      set({ phase: 'signedIn', user: stored.user, offline: true })
    } else {
      set({ phase: 'signedOut', error: "KALKI's account service isn't responding. Try again in a moment." })
    }
  } catch {
    if (stale()) return
    if (stored?.user) set({ phase: 'signedIn', user: stored.user, offline: true })
    else set({ phase: 'signedOut', error: "Can't reach KALKI's account service. Check your internet and try again." })
  }
}

let lastRefresh = 0
let foundersCache: { at: number; data: FoundersStats } | null = null

/** Live Founders Circle count (cached for 15s, works both signed-out and signed-in). */
export async function getFoundersStats(): Promise<FoundersStats | null> {
  if (foundersCache && Date.now() - foundersCache.at < 15_000) return foundersCache.data
  try {
    const r = await accountFetch<FoundersStats>('/api/founders/stats')
    if (r.status === 200 && r.data && typeof r.data.total === 'number') {
      foundersCache = { at: Date.now(), data: r.data }
      return r.data
    }
  } catch { /* offline */ }
  return stored?.user?.foundersStats ?? null
}

/**
 * Ask the account site again (plan, profile) when the app comes back to the front, so a plan
 * bought or cancelled on getkalki.xyz shows up without a restart. At most once per minGapMs.
 */
export async function refreshAccount(minGapMs = 30_000): Promise<AccountState> {
  if (!stored || state.phase === 'waiting') return state
  const now = Date.now()
  if (now - lastRefresh < minGapMs) return state
  lastRefresh = now
  await refreshUser()
  return state
}

/** On start: restore a saved sign-in immediately, then refresh billing/profile in the background. */
export async function initAccount(): Promise<void> {
  stored = load()
  if (!stored) {
    set({ phase: 'signedOut' })
    return
  }
  if (stored.user) {
    set({ phase: 'signedIn', user: stored.user, restoredSession: true })
    void refreshUser()
    return
  }
  await refreshUser()
}

const b64url = (buf: Buffer): string => buf.toString('base64url')

/** Open the account site in the user's browser, straight to a provider if one was picked. */
export async function startSignIn(provider?: unknown): Promise<void> {
  const id = ++attempt
  ++reload
  const verifier = b64url(randomBytes(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  const nonce = b64url(randomBytes(24))
  savePending({ state: nonce, verifier, at: Date.now() })
  const query = new URLSearchParams({ state: nonce, challenge })
  const chosen = PROVIDERS.has(provider as Provider) ? (provider as Provider) : undefined
  if (chosen) query.set('provider', chosen)
  set({ phase: 'waiting', provider: chosen })
  try {
    await shell.openExternal(`${ACCOUNT_URL}/desktop/sign-in?${query}`)
  } catch {
    if (attempt !== id) return
    savePending(null)
    set(stored?.user ? { phase: 'signedIn', user: stored.user } : { phase: 'signedOut', error: 'Could not open your browser. Check the default browser and retry.' })
  }
}

export function cancelSignIn(): void {
  if (state.phase !== 'waiting') return
  ++attempt
  ++reload
  savePending(null)
  if (stored && !stored.user) save(null)
  set(stored?.user ? { phase: 'signedIn', user: stored.user } : { phase: 'signedOut' })
}

/** A kalki:// link arrived (from the browser, via Windows). Returns true if it was ours. */
export async function handleDeepLink(raw: string): Promise<boolean> {
  let url: URL
  try { url = new URL(raw) } catch { return false }
  if (url.protocol !== `${PROTOCOL}:` || url.hostname !== 'auth' || url.pathname !== '/callback') return false
  const code = url.searchParams.get('code') ?? ''
  const returned = url.searchParams.get('state') ?? ''
  const mine = loadPending()
  // An old tab or a repeated callback must never consume the current sign-in.
  if (!mine || mine.state !== returned) return true
  const id = ++attempt
  ++reload
  savePending(null)
  if (!code || Date.now() - mine.at > PENDING_MS) {
    set(stored?.user ? { phase: 'signedIn', user: stored.user } : { phase: 'signedOut', error: 'That sign-in link is out of date. Please sign in again.' })
    return true
  }
  try {
    const prevStored = stored
    const base = ACCOUNT_URL
    const raw = await fetch(`${base}/api/desktop/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, verifier: mine.verifier }),
      signal: AbortSignal.timeout(15_000),
    })
    let data: { token?: string; expiresAt?: number; error?: string } | null = null
    try { data = (await raw.json()) as { token?: string; expiresAt?: number; error?: string } } catch { /* empty */ }
    if (attempt !== id) return true
    if (raw.status !== 200 || !data?.token || !data.expiresAt) {
      if (prevStored?.user) {
        set({ phase: 'signedIn', user: prevStored.user, offline: state.phase === 'signedIn' ? state.offline : undefined })
      } else {
        set({ phase: 'signedOut', error: data?.error || "Sign-in didn't finish. Please try again." })
      }
      return true
    }
    pendingProfilePatch = null
    save({ token: data.token, expiresAt: data.expiresAt })
    await refreshUser()
  } catch {
    if (attempt !== id) return true
    if (stored?.user) set({ phase: 'signedIn', user: stored.user, offline: true })
    else set({ phase: 'signedOut', error: "Can't reach KALKI's account service. Check your internet and try again." })
  }
  return true
}

/** Save profile fields with the account; queues locally on transient offline failure. */
export async function saveProfile(patch: Partial<Profile>): Promise<Profile | null> {
  if (!stored || state.phase !== 'signedIn') return null
  const token = stored.token
  const sent = pendingProfilePatch = { ...(pendingProfilePatch ?? {}), ...patch }
  try {
    const r = await accountFetch<{ profile?: Profile }>('/api/desktop/profile', {
      method: 'POST',
      body: JSON.stringify(pendingProfilePatch),
    })
    if (token !== stored?.token || sent !== pendingProfilePatch || state.phase !== 'signedIn') return null
    if (r.status === 200 && r.data?.profile) {
      ++reload
      pendingProfilePatch = null
      const user = { ...state.user, profile: r.data.profile }
      save({ ...stored, user })
      set({ phase: 'signedIn', user })
      return r.data.profile
    }
  } catch { /* queued in pendingProfilePatch for next online refresh */ }
  return null
}

export function signOut(): void {
  ++attempt
  ++reload
  pendingProfilePatch = null
  savePending(null)
  save(null)
  set({ phase: 'signedOut' })
}

/** Register kalki:// with Windows. In development, point it at this Electron and app folder. */
export function registerProtocol(appPath: string): void {
  // A sandboxed test run must never take kalki:// away from the installed app.
  if (process.env.KALKI_SANDBOX_DATA_DIR?.trim()) return
  // The Store (MSIX) build declares kalki:// in its manifest; registering from code there only
  // writes into the package's private registry and does nothing.
  if (process.windowsStore) return
  if (process.defaultApp) app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [appPath])
  else app.setAsDefaultProtocolClient(PROTOCOL)
}

/** A kalki:// link among command-line arguments (how Windows hands it over). */
export function deepLinkIn(argv: string[]): string | undefined {
  for (const raw of argv) {
    const cleaned = String(raw || '').trim().replace(/^["']|["']$/g, '')
    if (cleaned.toLowerCase().startsWith(`${PROTOCOL}://`)) return cleaned
  }
  return undefined
}
