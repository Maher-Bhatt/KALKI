import "server-only";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { cleanBilling, effectivePlan, GRACE_MS, type Billing, type Plan } from "@/lib/billing/core";
import { ensureUserTrial } from "@/lib/billing/trial";

/**
 * Everything the account pages show about the signed-in person, read on the server from Clerk.
 * The plan comes only from the billing record (written after a verified payment or a signed
 * webhook), through effectivePlan: the same rule the desktop API and the limits use.
 */
export interface AccountView {
  userId: string;
  name: string;
  billingName: string;
  email: string;
  imageUrl: string;
  createdAt: number;
  plan: Plan;
  billing: Billing | null;
  /** Human state of the subscription, from the stored status and dates. */
  state: "free" | "active" | "trial" | "gift" | "cancelling" | "retrying" | "grace" | "ended";
}

export async function currentAccount(): Promise<AccountView | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const email = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ?? "";
  let billing = cleanBilling((user.privateMetadata as Record<string, unknown>)?.kalkiBilling);
  if (!billing) {
    billing = await ensureUserTrial(userId, "account", null);
  }
  const plan = effectivePlan(billing);
  const billingName = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return {
    userId,
    billingName,
    name: billingName || user.username || email.split("@")[0] || "KALKI user",
    email,
    imageUrl: user.imageUrl,
    createdAt: user.createdAt,
    plan,
    billing,
    state: stateOf(billing, plan),
  };
}

export function stateOf(billing: Billing | null, plan: Plan, now = Date.now()): AccountView["state"] {
  if (!billing) return "free";
  if (plan === "free") return "ended";
  if (billing.provider === "trial") return "trial";
  if (billing.provider === "manual") return "gift";
  if (billing.status === "cancelled") return "cancelling";
  if (billing.status === "pending" || billing.status === "halted") return now > billing.until && now <= billing.until + GRACE_MS ? "grace" : "retrying";
  return "active";
}

export const PLAN_NAME: Record<Plan, string> = { free: "Free", pro: "Pro", ultra: "Ultra" };

export const longDate = (ms: number) =>
  new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export function money(amount: number, currency: string): string {
  const cur = /^[A-Za-z]{3}$/.test(currency || "") ? currency.toUpperCase() : "INR";
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(cur === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency: cur,
    minimumFractionDigits: Number.isInteger(safeAmount) ? 0 : 2,
  }).format(safeAmount);
}

/** One plain sentence about where the plan stands. */
export function planSentence(a: AccountView): string {
  const b = a.billing;
  switch (a.state) {
    case "free":
      return "You're on Free. Everything on your PC works, with a daily allowance of cloud AI and voice.";
    case "active":
      return `Renews on ${longDate(b!.until)}, ${b!.period === "yearly" ? "yearly" : "monthly"}.`;
    case "trial":
      return `Your 3-day KALKI Ultra trial is active until ${longDate(b!.until)}. Nothing is charged, and it moves to Free after that unless you subscribe.`;
    case "gift":
      return `${PLAN_NAME[a.plan]} is a gift from KALKI until ${longDate(b!.until)}. Nothing is charged, and it moves to Free after that unless you subscribe.`;
    case "cancelling":
      return `Cancelled. You keep ${PLAN_NAME[a.plan]} until ${longDate(b!.until)}, then move to Free. You won't be charged again.`;
    case "retrying":
      return "Your last renewal payment didn't go through. Razorpay is retrying your payment method.";
    case "grace":
      return `Your renewal payment failed. You keep ${PLAN_NAME[a.plan]} for a few days while the payment is retried.`;
    case "ended":
      return "Your paid plan has ended. You're on Free now.";
  }
}

