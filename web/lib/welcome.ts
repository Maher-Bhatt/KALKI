import { emailLayout, escEmailHtml } from "./emailLayout.ts";
import { SITE } from "./site.ts";

export const NEW_MEMBER_MS = 24 * 60 * 60_000;

export function welcomeEligible(created: number, enabledSince: number, now: number) {
  return enabledSince > 0 && created >= enabledSince && created <= now && now - created < NEW_MEMBER_MS;
}

export function welcomeMessage(name: string) {
  const subject = "Welcome to KALKI";
  const first = name.trim().split(/\s+/)[0]?.slice(0, 50);
  return { subject, ...emailLayout(subject, [
    first ? `Hi ${escEmailHtml(first)},` : "Hi there,",
    "Your KALKI account is ready. Sign in on Windows with this email address and choose the language and voice you like.",
    "For a first try, hold your Talk button, say “Set a timer for five minutes,” then release it. You can also type in Chat.",
    "You can check your plan and any trial end date in your account. If setup gets stuck, the support link below will take you to us.",
    "Thanks for giving KALKI a try.<br>Maher and the KALKI team",
  ], { label: "Open my account", url: SITE.url + "/account" }, undefined, "welcome") };
}
