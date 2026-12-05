const PLAN_NAME = { free: "Free", pro: "Pro", ultra: "Ultra" } as const;

export function PlanBadge({ plan }: { plan: "free" | "pro" | "ultra" }) {
  const tone = plan === "ultra" ? "bg-violet-400/15 text-violet-200" : plan === "pro" ? "bg-orange-400/15 text-orange-200" : "bg-white/[0.06] text-neutral-400";
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${tone}`}>{PLAN_NAME[plan]}</span>;
}
