import "server-only";

/**
 * What KALKI remembers with the account, so a new PC or reinstall restores it and skips
 * setup. Kept in Clerk privateMetadata: readable and writable only by our server.
 * Chats are not here: they need encrypted cloud storage (planned with KALKI Cloud).
 */
export interface DesktopProfile {
  onboarded: boolean
  name: string
  persona: "buddy" | "savage" | "calm" | ""
  humor: 0 | 1 | 2
  replyLength: "short" | "normal" | "detailed"
  talkKey: { kind: "mouse" | "key"; code: number; label: string } | null
}

export const EMPTY_PROFILE: DesktopProfile = {
  onboarded: false, name: "", persona: "", humor: 1, replyLength: "normal", talkKey: null,
}

/** Keep only known fields with valid values. Anything else is dropped. */
export function cleanProfile(value: unknown, base: DesktopProfile = EMPTY_PROFILE): DesktopProfile {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>
  const out: DesktopProfile = { ...base }
  if (typeof v.onboarded === "boolean") out.onboarded = v.onboarded
  if (typeof v.name === "string") out.name = v.name.trim().slice(0, 60)
  if (v.persona === "buddy" || v.persona === "savage" || v.persona === "calm" || v.persona === "") out.persona = v.persona
  if (v.humor === 0 || v.humor === 1 || v.humor === 2) out.humor = v.humor
  if (v.replyLength === "short" || v.replyLength === "normal" || v.replyLength === "detailed") out.replyLength = v.replyLength
  const k = v.talkKey as Record<string, unknown> | null | undefined
  if (k === null) out.talkKey = null
  else if (k && (k.kind === "mouse" || k.kind === "key") && Number.isInteger(k.code) && typeof k.label === "string") {
    out.talkKey = { kind: k.kind, code: k.code as number, label: k.label.slice(0, 40) }
  }
  return out
}
