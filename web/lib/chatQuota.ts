/** Pure helpers for desktop chat tool-continuation quota validation (unit-tested in web/tests/chatQuota.test.ts). */

import { DEFAULT_LIMITS } from "./billing/core.ts";

export interface ChatQuotaMessage {
  role: string;
  content?: unknown;
  tool_calls?: unknown[];
}

/** Daily tool-continuation cap derived from the plan's message limit (supports multi-step tool hops without unbounded chat bypass). */
export function dailyToolContinuationLimit(messagesLimit: number): number {
  const safe = Number.isFinite(messagesLimit) && messagesLimit > 0 ? Math.floor(messagesLimit) : DEFAULT_LIMITS.free.messages;
  return Math.max(safe, safe * 4);
}

/**
 * A request only qualifies as a tool continuation when it ends with a "tool" response AND
 * follows an assistant message with tool_calls after the most recent user turn.
 */
export function isValidToolContinuationMessages(messages: readonly ChatQuotaMessage[]): boolean {
  if (messages.length < 2) return false;
  if (messages[messages.length - 1]?.role !== "tool") return false;
  let lastUserIdx = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === "user") {
      lastUserIdx = i;
      break;
    }
  }
  for (let i = messages.length - 2; i > lastUserIdx; i -= 1) {
    const msg = messages[i];
    if (msg?.role === "assistant" && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
      return true;
    }
  }
  return false;
}
