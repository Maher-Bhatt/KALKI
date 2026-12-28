import { SITE } from "./site.ts";

export const feedbackUrl = SITE.url + "/feedback";
export const reasons = {
  cost: "Price or payment options",
  voice: "Voice recognition or microphone",
  speed: "Speed or battery use",
  reliability: "Crashes or bugs",
  setup: "Setup was difficult",
  missing: "A feature I needed was missing",
  value: "I didn’t use it enough",
  other: "Something else",
} as const;
export type Reason = keyof typeof reasons;
export const invitePattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function readFeedback(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const { invite, reason, note } = input as Record<string, unknown>;
  if (typeof invite !== "string" || !invitePattern.test(invite)
    || typeof reason !== "string" || !Object.hasOwn(reasons, reason)
    || typeof note !== "string" || note.length > 1000 || note.includes("\0")) return null;
  return { invite, reason: reason as Reason, note: note.trim() };
}
