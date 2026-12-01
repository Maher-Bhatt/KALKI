/**
 * Scrubs secrets, credentials, email addresses, and local OS usernames before any
 * crash payload is written to disk or optionally uploaded.
 */

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]'],
  [/("?(?:x-kalki-token|authorization|api[_-]?key|secret|password|token)"?\s*[:=]\s*"?)[^\s"',}]+/gi, '$1[REDACTED]'],
  [/\b(?:gsk|sk|rk|pk|whsec|ghp|gho|github_pat)_[A-Za-z0-9_-]{8,}\b/g, '[REDACTED_KEY]'],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]'],
  [/([?&](?:token|code|key|secret|auth|signature)=)[^&\s]+/gi, '$1[REDACTED]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]'],
  [/([A-Za-z]:\\Users\\)[^\\/\s"']+/gi, '$1<user>'],
  [/(\/(?:Users|home)\/)[^/\s"']+/g, '$1<user>'],
]

export function redactCrashText(input: unknown, maxLen = 8000): string {
  let out = typeof input === 'string'
    ? input
    : input instanceof Error
      ? `${input.name}: ${input.message}\n${input.stack ?? ''}`
      : (() => {
          try { return JSON.stringify(input) } catch { return String(input) }
        })()

  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement)
  }
  return out.length > maxLen ? `${out.slice(0, maxLen)}\n…[truncated]` : out
}

export function parseSentryDsn(dsn: string): { endpoint: string; authHeader: string } | null {
  try {
    const u = new URL(dsn.trim())
    const key = u.username
    const projectId = u.pathname.replace(/^\/+|\/+$/g, '').split('/').pop()
    if (!key || !projectId || !/^https?:$/.test(u.protocol)) return null
    return {
      endpoint: `${u.protocol}//${u.host}/api/${projectId}/envelope/`,
      authHeader: `Sentry sentry_version=7, sentry_key=${key}, sentry_client=kalki-desktop/2`,
    }
  } catch {
    return null
  }
}
