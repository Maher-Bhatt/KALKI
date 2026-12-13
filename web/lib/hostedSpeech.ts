import type { Plan } from "./billing/core.ts";

export function hostedSpeechRestriction(plan: Plan, text: string, language: string) {
  if (plan !== "pro" && plan !== "ultra") return "PAID_PLAN_REQUIRED";
  const locale = language.trim().replaceAll("_", "-");
  if (!/^en(?:-Latn)?(?:-[a-z]{2}|-\d{3})?$/i.test(locale)) return "ENGLISH_REQUIRED";
  if ([...text].some((character) => /\p{L}/u.test(character) && !/\p{Script=Latin}/u.test(character))) {
    return "ENGLISH_REQUIRED";
  }
  return null;
}
