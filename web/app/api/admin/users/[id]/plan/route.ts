import { after } from "next/server";
import { PLAN_NAME } from "@/lib/account";
import { requireAdmin } from "@/lib/adminAuth";
import { grantBilling, parseGrant, revokeGift } from "@/lib/billing/grant";
import { BillingBusy, withBillingLock } from "@/lib/billing/ledger";
import { readBilling, writeBilling } from "@/lib/billing/razorpay";
import { deliverGiftedPlanMail } from "@/lib/emailReceipts";
import { refuseCrossSite } from "@/lib/sameOrigin";

/**
 * Give a user a plan for free (POST {plan, months}) or take a gift back (DELETE). Admin only.
 * Paid Razorpay plans are never touched (lib/billing/grant.ts).
 */

const NO_STORE = { "Cache-Control": "no-store" };

async function guard(context: { params: Promise<{ id: string }> }) {
  const check = await requireAdmin();
  if (!check.ok) {
    const status = check.reason === "unauthenticated" ? 401 : 403;
    return { error: Response.json({ error: status === 401 ? "Sign in required." : "Forbidden." }, { status }) };
  }
  const { id } = await context.params;
  if (!/^user_[A-Za-z0-9]{8,64}$/.test(id)) return { error: Response.json({ error: "Unknown user." }, { status: 400 }) };
  return { id, admin: check.userId };
}

async function current(id: string) {
  try {
    return { billing: await readBilling(id) };
  } catch {
    return { error: Response.json({ error: "That user couldn't be loaded." }, { status: 404 }) };
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const g = await guard(context);
  if ("error" in g) return g.error;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const choice = parseGrant(body);
  if (!choice) return Response.json({ error: "Choose Pro or Ultra and 1 to 24 months." }, { status: 400 });
  try {
    return await withBillingLock(g.id, async () => {
      const c = await current(g.id);
      if ("error" in c) return c.error;
      const r = grantBilling(c.billing, choice.plan, choice.months);
      if (!r.ok) return Response.json({ error: r.error }, { status: 409 });
      await writeBilling(g.id, r.billing);
      console.info(`[admin] ${g.admin} gave ${g.id} ${choice.plan} for ${choice.months} month(s), until ${new Date(r.billing.until).toISOString()}`);
      const notify = (body as { notifyEmail?: unknown } | null)?.notifyEmail !== false;
      if (notify) {
        const planLabel = PLAN_NAME[r.billing.plan];
        const untilMs = r.billing.until;
        after(async () => {
          await deliverGiftedPlanMail({ userId: g.id, planName: planLabel, untilMs });
        });
      }
      return Response.json({ ok: true, plan: r.billing.plan, until: r.billing.until }, { headers: NO_STORE });
    });
  } catch (err) {
    if (err instanceof BillingBusy) return Response.json({ error: "This account's billing is being updated. Try again in a few seconds." }, { status: 409 });
    throw err;
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const crossSite = refuseCrossSite(request);
  if (crossSite) return crossSite;
  const g = await guard(context);
  if ("error" in g) return g.error;
  try {
    return await withBillingLock(g.id, async () => {
      const c = await current(g.id);
      if ("error" in c) return c.error;
      const r = revokeGift(c.billing);
      if (!r.ok) return Response.json({ error: r.error }, { status: 409 });
      await writeBilling(g.id, null);
      console.info(`[admin] ${g.admin} removed the gifted plan of ${g.id}`);
      return Response.json({ ok: true }, { headers: NO_STORE });
    });
  } catch (err) {
    if (err instanceof BillingBusy) return Response.json({ error: "This account's billing is being updated. Try again in a few seconds." }, { status: 409 });
    throw err;
  }
}
