import "server-only";

/**
 * What KALKI remembers with the account, so a new PC or reinstall restores it and skips
 * setup. Kept in Clerk privateMetadata AND mirrored into Neon `kalki_user_profiles`
 * for founder visibility, analytics, and multi-device consistency.
 */
export interface DesktopProfile {
  onboarded: boolean
  name: string
  persona: "buddy" | "savage" | "calm" | ""
  humor: 0 | 1 | 2
  replyLength: "short" | "normal" | "detailed"
  talkKey: { kind: "mouse" | "key"; code: number; label: string } | null
  copilotKey?: { kind: "mouse" | "key"; code: number; label: string } | null
  language: string
  foundVia: string
  workMode: string
  ttsVoice: string
  stylePreset: string
  behaviorNotes: string
  proactive: boolean
  plan: "free" | "pro" | "ultra"
  appVersion: string
  osInfo: string
}

export const EMPTY_PROFILE: DesktopProfile = {
  onboarded: false,
  name: "",
  persona: "",
  humor: 1,
  replyLength: "normal",
  talkKey: null,
  language: "en-IN",
  foundVia: "",
  workMode: "",
  ttsVoice: "en-US-AndrewNeural",
  stylePreset: "",
  behaviorNotes: "",
  proactive: true,
  plan: "free",
  appVersion: "",
  osInfo: "",
}

/** Keep only known fields with valid values. Never lets client self-promote `plan`. */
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
  const ck = v.copilotKey as Record<string, unknown> | null | undefined
  if (ck === null) out.copilotKey = null
  else if (ck && (ck.kind === "mouse" || ck.kind === "key") && Number.isInteger(ck.code) && typeof ck.label === "string") {
    out.copilotKey = { kind: ck.kind, code: ck.code as number, label: ck.label.slice(0, 40) }
  }
  if (typeof v.language === "string" && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(v.language.trim())) {
    out.language = v.language.trim().slice(0, 20)
  }
  if (typeof v.foundVia === "string") out.foundVia = v.foundVia.trim().slice(0, 80)
  if (typeof v.workMode === "string") out.workMode = v.workMode.trim().slice(0, 40)
  if (typeof v.ttsVoice === "string" && v.ttsVoice.trim()) {
    const cleanVoice = v.ttsVoice.trim().slice(0, 80)
    out.ttsVoice = cleanVoice.toLowerCase() === "en-us-andrewmultilingualneural" ? "en-US-AndrewNeural" : cleanVoice
  }
  if (typeof v.stylePreset === "string") out.stylePreset = v.stylePreset.trim().slice(0, 40)
  if (typeof v.behaviorNotes === "string") out.behaviorNotes = v.behaviorNotes.trim().slice(0, 800)
  if (typeof v.proactive === "boolean") out.proactive = v.proactive
  if (typeof v.appVersion === "string") out.appVersion = v.appVersion.trim().slice(0, 40)
  if (typeof v.osInfo === "string") out.osInfo = v.osInfo.trim().slice(0, 100)
  out.plan = base.plan === "pro" || base.plan === "ultra" ? base.plan : "free"
  return out
}
