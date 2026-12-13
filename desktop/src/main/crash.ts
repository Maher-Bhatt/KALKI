/**
 * Local redacted crash logging and strictly opt-in Sentry reporting (M7).
 * Never transmits anything off-device unless `prefs().crashReporting === true`
 * and `KALKI_SENTRY_DSN` is explicitly configured.
 */
import { app, net, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { prefs } from './prefs'
import { reportUsage } from './usageTelemetry'
import { parseSentryDsn, redactCrashText } from './redact'

export interface DiagnosticsState {
  enabled: boolean
  sentryConfigured: boolean
  localCount: number
  folder: string
}

const MAX_CRASH_FILES = 10
let installed = false

function crashDir(): string {
  return join(app.getPath('userData'), 'crashes')
}

function sentryDsn(): string {
  return (process.env.KALKI_SENTRY_DSN ?? '').trim()
}

function listCrashFiles(): string[] {
  const dir = crashDir()
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
}

export function diagnosticsState(): DiagnosticsState {
  return {
    enabled: prefs().crashReporting,
    sentryConfigured: Boolean(parseSentryDsn(sentryDsn())),
    localCount: listCrashFiles().length,
    folder: crashDir(),
  }
}

export function openCrashFolder(): void {
  const dir = crashDir()
  mkdirSync(dir, { recursive: true })
  void shell.openPath(dir)
}

export function clearCrashLogs(): DiagnosticsState {
  const dir = crashDir()
  if (existsSync(dir)) {
    for (const file of listCrashFiles()) {
      try { unlinkSync(join(dir, file)) } catch { /* ignore locked */ }
    }
    try { rmSync(join(dir, '.tmp'), { force: true }) } catch { /* ignore */ }
  }
  return diagnosticsState()
}

function writeLocalReport(payload: Record<string, unknown>): void {
  try {
    const dir = crashDir()
    mkdirSync(dir, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    writeFileSync(join(dir, `crash-${stamp}.json`), JSON.stringify(payload, null, 2), 'utf-8')
    const files = listCrashFiles()
    while (files.length > MAX_CRASH_FILES) {
      const oldest = files.shift()
      if (oldest) {
        try { unlinkSync(join(dir, oldest)) } catch { /* ignore */ }
      }
    }
  } catch {
    /* Disk errors during crash handling must not recurse. */
  }
}

async function sendToSentry(kind: string, message: string, detail: string): Promise<void> {
  if (!prefs().crashReporting) return
  const parsed = parseSentryDsn(sentryDsn())
  if (!parsed) return
  try {
    const eventId = randomUUID().replace(/-/g, '')
    const sentAt = new Date().toISOString()
    const event = {
      event_id: eventId,
      timestamp: Math.floor(Date.now() / 1000),
      platform: 'node',
      level: 'error',
      release: `kalki-desktop@${app.getVersion()}`,
      environment: app.isPackaged ? 'production' : 'development',
      tags: { kind, os: process.platform, arch: process.arch },
      message: { formatted: `[${kind}] ${message}` },
      extra: { detail },
    }
    const envelope = [
      JSON.stringify({ event_id: eventId, sent_at: sentAt }),
      JSON.stringify({ type: 'event', content_type: 'application/json' }),
      JSON.stringify(event),
    ].join('\n')
    const resp = await net.fetch(parsed.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': parsed.authHeader,
      },
      body: envelope,
    })
    if (!resp.ok) {
      console.info(`[diagnostics] Sentry upload returned HTTP ${resp.status}`)
    }
  } catch (err) {
    console.info('[diagnostics] Sentry upload skipped:', (err as Error)?.message || 'network unavailable')
  }
}

export function recordCrash(kind: string, err: unknown): void {
  const redacted = redactCrashText(err)
  const firstLine = redacted.split('\n')[0].slice(0, 240)
  const payload = {
    ts: new Date().toISOString(),
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    kind: redactCrashText(kind, 64),
    detail: redacted,
  }
  writeLocalReport(payload)
  void reportUsage({ event: 'crash' })
  void sendToSentry(kind, firstLine, redacted)
}

export function initCrashReporting(): void {
  if (installed) return
  installed = true
  process.on('uncaughtException', (err) => {
    console.error('[kalki] uncaughtException:', redactCrashText(err, 600))
    recordCrash('main_uncaught', err)
  })
  process.on('unhandledRejection', (reason) => {
    console.error('[kalki] unhandledRejection:', redactCrashText(reason, 600))
    recordCrash('main_rejection', reason)
  })
}
