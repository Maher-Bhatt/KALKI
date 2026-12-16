/**
 * Closed-beta bug reporting client for KALKI Desktop.
 * Sends bug descriptions, safe diagnostics, and screenshots to /api/desktop/bugs
 * under the signed-in user's account so points & future contributor rewards persist server-side.
 */
import { app, desktopCapturer, screen } from 'electron'
import os from 'node:os'
import { accountFetch, accountState } from './account'
import { diagnosticsState } from './crash'

export interface BugSubmitPayload {
  title: string
  category: string
  severity: string
  description: string
  steps?: string
  includeDiagnostics?: boolean
  screenshots?: string[]
  model?: string
  sidecarPhase?: string
}

export interface BugAccountInfo {
  userId: string
  email: string
  displayName: string
  totalPoints: number
  reportsCount: number
  tier: string
  nextTier: string | null
  nextTierAt: number | null
}

export interface BugReportSummary {
  id: string
  title: string
  category: string
  severity: string
  pointsAwarded: number
  screenshotCount: number
  status: string
  createdAt: number
}

export interface BugDashboardResult {
  ok: boolean
  signedIn: boolean
  account?: BugAccountInfo
  recentReports?: BugReportSummary[]
  error?: string
}

export async function getBugDashboard(extra?: { sidecarPhase?: string }): Promise<BugDashboardResult> {
  if (accountState().phase !== 'signedIn') {
    return { ok: false, signedIn: false, error: 'Sign in under Settings → Account to track contributor points.' }
  }
  try {
    const r = await accountFetch<Record<string, unknown>>('/api/desktop/bugs')
    if (r.status === 200 && r.data && r.data.ok) {
      return {
        ok: true,
        signedIn: true,
        account: r.data.account as BugAccountInfo | undefined,
        recentReports: Array.isArray(r.data.recentReports) ? (r.data.recentReports as BugReportSummary[]) : [],
      }
    }
    const err = (r.data as { error?: string } | null)?.error || `Backend returned HTTP ${r.status || 'unreachable'}`
    return { ok: false, signedIn: true, error: err }
  } catch (err) {
    void extra
    return { ok: false, signedIn: true, error: err instanceof Error ? err.message : 'Unable to reach contributor rewards backend.' }
  }
}

export async function submitBugReport(raw: unknown, sidecarPhase: string): Promise<Record<string, unknown>> {
  if (accountState().phase !== 'signedIn') {
    return { ok: false, signedIn: false, error: 'Sign in under Settings → Account first so points are saved to your account.' }
  }
  const input = (raw && typeof raw === 'object' ? raw : {}) as BugSubmitPayload
  const diag = diagnosticsState()
  const body = {
    title: String(input.title || '').trim(),
    category: String(input.category || 'ui'),
    severity: String(input.severity || 'medium'),
    description: String(input.description || '').trim(),
    steps: String(input.steps || '').trim(),
    appVersion: app.getVersion(),
    osInfo: `Windows ${os.release()} (${process.arch})`,
    diagnostics: input.includeDiagnostics === false
      ? {}
      : {
          platform: process.platform,
          arch: process.arch,
          osRelease: os.release(),
          electron: process.versions.electron,
          sidecarPhase,
          model: String(input.model || ''),
          crashCount: diag.localCount,
        },
    screenshots: Array.isArray(input.screenshots) ? input.screenshots.slice(0, 3) : [],
  }

  try {
    const r = await accountFetch<Record<string, unknown>>('/api/desktop/bugs', {
      method: 'POST',
      body: JSON.stringify(body),
    })
    if ((r.status === 200 || r.status === 201) && r.data?.ok) {
      return { ok: true, signedIn: true, ...r.data }
    }
    const err = (r.data as { error?: string } | null)?.error || `HTTP ${r.status || 'network error'}`
    return { ok: false, signedIn: true, error: err }
  } catch (err) {
    return { ok: false, signedIn: true, error: err instanceof Error ? err.message : 'Failed to upload bug report.' }
  }
}

export async function captureBugScreenshot(): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  try {
    const primary = screen.getPrimaryDisplay()
    const maxW = Math.min(1440, Math.max(960, Math.round(primary.size.width * 0.75)))
    const maxH = Math.round((maxW / Math.max(1, primary.size.width)) * primary.size.height)
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: maxW, height: maxH },
    })
    const hit = sources.find((s) => s.display_id === String(primary.id) && !s.thumbnail.isEmpty())
      ?? (sources.length === 1 && !sources[0].thumbnail.isEmpty() ? sources[0] : undefined)
    if (!hit) return { ok: false, error: 'Screen capture returned an empty image.' }
    let jpg = hit.thumbnail.toJPEG(80)
    if (jpg.length > 262144) jpg = hit.thumbnail.resize({ width: 960 }).toJPEG(65)
    if (jpg.length > 262144) jpg = hit.thumbnail.resize({ width: 720 }).toJPEG(55)
    return { ok: true, dataUrl: `data:image/jpeg;base64,${jpg.toString('base64')}` }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Screen capture failed.' }
  }
}
