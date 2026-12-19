import "server-only";
import { longDate, money, PLAN_NAME } from "@/lib/account";
import type { PaidPlan, Period } from "@/lib/billing/core";
import {
  fetchRazorpayPayment,
  invoiceById,
  listInvoices,
  razorpayConfig,
  toPaymentRow,
} from "@/lib/billing/razorpay";
import { buildReceiptPdf, canRenderReceiptPdf, receiptFilename } from "@/lib/billing/receipt";
import {
  adminReceiptParty,
  marketplaceKindTitle,
  marketplaceOrderKey,
  marketplaceReceiptDoc,
  planLine,
  receiptDoc,
  receiptIssueFor,
} from "@/lib/billing/receiptStore";
import {
  emailConfigured,
  foundersMeetScheduledEmail,
  giftedPlanEmail,
  marketplaceReceiptEmail,
  marketplaceRefundEmail,
  paymentReceiptEmail,
  recipientOf,
  sendEmail,
  type Mail,
} from "@/lib/email";
import {
  claimEmailDelivery,
  markEmailFailed,
  markEmailSent,
} from "@/lib/emailDeliveries";
import {
  findMarketplaceOrderById,
  findRazorpayFallbackOrderById,
} from "@/lib/marketplaceDb";

async function dispatchSingleTrackedMail(params: {
  dedupeKey: string;
  kind: string;
  userId?: string | null;
  to: string;
  mail: Omit<Mail, "to">;
}): Promise<{ ok: boolean; deduped?: boolean; deferred?: boolean; error?: string }> {
  if (!emailConfigured()) return { ok: false, deferred: true, error: "email not configured" };

  const claim = await claimEmailDelivery({
    dedupeKey: params.dedupeKey,
    kind: params.kind,
    userId: params.userId ?? null,
    recipientEmail: params.to,
    subject: params.mail.subject,
  });
  if (!claim.claimed) {
    if (claim.reason === "no_db") return { ok: false, deferred: true, error: "database unavailable" };
    return { ok: true, deduped: true };
  }

  const res = await sendEmail({
    to: params.to,
    ...params.mail,
    idempotencyKey: params.dedupeKey,
  });
  if (!res.ok) {
    await markEmailFailed(params.dedupeKey, res.error || (res.skipped ? "skipped" : "send failed")).catch(() => {});
    return { ok: false, error: res.error || "send failed" };
  }
  await markEmailSent(params.dedupeKey, res.id ?? null).catch(() => {});
  return { ok: true };
}

export async function deliverSubscriptionReceipt(params: {
  userId: string;
  paymentId?: string;
  invoiceId?: string;
  subscriptionId?: string;
  plan?: PaidPlan;
  period?: Period;
  untilMs?: number | null;
  founderNumber?: number;
  forceResend?: boolean;
}): Promise<{ ok: boolean; deduped?: boolean; deferred?: boolean; error?: string }> {
  try {
    if (!emailConfigured()) return { ok: false, deferred: true, error: "email not configured" };
    const cfg = razorpayConfig();
    if (!cfg) return { ok: false, deferred: true, error: "razorpay not configured" };

    let invoiceId = (params.invoiceId || "").trim();
    if (!invoiceId && params.paymentId && /^pay_[A-Za-z0-9]+$/.test(params.paymentId)) {
      const payment = await fetchRazorpayPayment(cfg, params.paymentId).catch(() => null);
      if (payment?.invoice_id) invoiceId = payment.invoice_id;
    }
    if (!invoiceId && params.subscriptionId && /^sub_[A-Za-z0-9]+$/.test(params.subscriptionId)) {
      const invs = await listInvoices(cfg, params.subscriptionId).catch(() => []);
      const match = invs.find((i) => i.status === "paid" && (!params.paymentId || i.payment_id === params.paymentId));
      if (match?.id) invoiceId = match.id;
    }
    if (!invoiceId || !/^inv_[A-Za-z0-9]+$/.test(invoiceId)) {
      return { ok: false, deferred: true, error: "invoice id pending" };
    }

    const inv = await invoiceById(cfg, invoiceId);
    if (!inv || inv.status !== "paid") {
      return { ok: false, deferred: true, error: "invoice not paid yet" };
    }

    const row = toPaymentRow(inv);
    const party = params.userId ? null : await adminReceiptParty(inv);
    const clerkRecipient = params.userId ? await recipientOf(params.userId) : null;
    const to = clerkRecipient?.email || party?.billedEmail || inv.customer_details?.email || "";
    const billedName = inv.customer_details?.name?.trim() || clerkRecipient?.billingName || party?.billedName || "";
    if (!to) return { ok: false, error: "recipient email unavailable" };

    const line = params.plan && params.period
      ? planLine({ plan: params.plan, period: params.period })
      : party
        ? { planName: party.planName, cadence: party.cadence }
        : planLine(null);

    const issue = await receiptIssueFor(inv.id, params.userId || inv.subscription_id || inv.id, row.paidAt, billedName);
    if (!issue) return { ok: false, deferred: true, error: "Receipt details or sequence unavailable" };
    const seqNumber = issue.number;
    const doc = receiptDoc({
      row,
      issue,
      planName: line.planName,
      cadence: line.cadence,
      billedName,
      billedEmail: to,
    });
    const pdfBase64 = canRenderReceiptPdf(doc) ? Buffer.from(buildReceiptPdf(doc)).toString("base64") : null;

    const planLabel = params.plan ? PLAN_NAME[params.plan] : line.planName;
    const mail = paymentReceiptEmail({
      name: clerkRecipient?.name || billedName.split(" ")[0] || "",
      planName: planLabel,
      amount: money(row.amount, row.currency),
      renewsOn: params.untilMs ? longDate(params.untilMs) : "",
      founderNumber: params.founderNumber,
      receiptId: inv.id,
      receiptNumber: seqNumber,
    });

    const dedupeKey = params.forceResend
      ? `receipt:sub:resend:${inv.id}:${Date.now()}`
      : `receipt:sub:${inv.id}`;

    return await dispatchSingleTrackedMail({
      dedupeKey,
      kind: "subscription_receipt",
      userId: params.userId || null,
      to,
      mail: {
        ...mail,
        attachments: pdfBase64 ? [
          {
            filename: receiptFilename(seqNumber),
            content: pdfBase64,
            contentType: "application/pdf",
          },
        ] : undefined,
        tags: [{ name: "kind", value: "subscription_receipt" }],
      },
    });
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function deliverMarketplaceReceipt(params: {
  userId?: string;
  orderId?: string;
  paymentId?: string;
  forceResend?: boolean;
}): Promise<{ ok: boolean; deduped?: boolean; deferred?: boolean; error?: string }> {
  try {
    if (!emailConfigured()) return { ok: false, deferred: true, error: "email not configured" };
    const lookupKey = params.orderId || params.paymentId || "";
    if (!lookupKey) return { ok: false, error: "missing order reference" };

    const order =
      (await findMarketplaceOrderById(lookupKey).catch(() => null)) ??
      (await findRazorpayFallbackOrderById(lookupKey, params.userId).catch(() => null));
    if (!order || order.status !== "paid" || order.amount <= 0) {
      return { ok: false, deferred: true, error: "paid marketplace order not found" };
    }

    const resolvedUserId = params.userId || order.userId;
    const orderKey = marketplaceOrderKey(order);
    const who = resolvedUserId ? await recipientOf(resolvedUserId) : null;
    const to = who?.email || "";
    if (!to) return { ok: false, error: "recipient email unavailable" };
    const name = who?.name || "";

    const billedName = who?.billingName || "";
    const issue = await receiptIssueFor(orderKey, resolvedUserId || orderKey, order.paidAt ?? order.createdAt, billedName);
    if (!issue) return { ok: false, deferred: true, error: "Receipt details or sequence unavailable" };
    const seqNumber = issue.number;
    const doc = marketplaceReceiptDoc({
      order,
      issue,
      billedName,
      billedEmail: to,
    });
    const pdfBase64 = canRenderReceiptPdf(doc) ? Buffer.from(buildReceiptPdf(doc)).toString("base64") : null;

    const mail = marketplaceReceiptEmail({
      name,
      itemName: order.itemName,
      kindTitle: marketplaceKindTitle(order.kind),
      amount: money(order.amount, order.currency),
      receiptNumber: seqNumber,
      orderId: orderKey,
    });

    const dedupeKey = params.forceResend
      ? `receipt:mk:resend:${orderKey}:${Date.now()}`
      : `receipt:mk:${orderKey}`;

    return await dispatchSingleTrackedMail({
      dedupeKey,
      kind: "marketplace_receipt",
      userId: resolvedUserId || null,
      to,
      mail: {
        ...mail,
        attachments: pdfBase64 ? [
          {
            filename: receiptFilename(seqNumber),
            content: pdfBase64,
            contentType: "application/pdf",
          },
        ] : undefined,
        tags: [{ name: "kind", value: "marketplace_receipt" }],
      },
    });
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function deliverMarketplaceRefundMail(params: {
  userId?: string;
  orderId?: string;
  paymentId?: string;
}): Promise<{ ok: boolean; deduped?: boolean; error?: string }> {
  try {
    if (!emailConfigured()) return { ok: false, error: "email not configured" };
    const lookupKey = params.orderId || params.paymentId || "";
    if (!lookupKey) return { ok: false, error: "missing order reference" };

    const order = await findMarketplaceOrderById(lookupKey).catch(() => null);
    if (!order || !order.userId) return { ok: false, error: "order user unavailable" };

    const who = await recipientOf(order.userId);
    if (!who?.email) return { ok: false, error: "recipient email unavailable" };
    const orderKey = marketplaceOrderKey(order);

    return await dispatchSingleTrackedMail({
      dedupeKey: `refund:mk:${params.paymentId || orderKey}`,
      kind: "marketplace_refund",
      userId: order.userId,
      to: who.email,
      mail: {
        ...marketplaceRefundEmail({
          name: who.name,
          itemName: order.itemName,
          amount: money(order.amount, order.currency),
          orderId: orderKey,
        }),
        tags: [{ name: "kind", value: "marketplace_refund" }],
      },
    });
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function deliverFoundersMeetMail(params: {
  userId: string;
  memberNumber: number;
  meetStatus: string;
  meetUrl?: string;
}): Promise<{ ok: boolean; deduped?: boolean; error?: string }> {
  try {
    if (!emailConfigured()) return { ok: false, error: "email not configured" };
    const who = await recipientOf(params.userId);
    if (!who?.email) return { ok: false, error: "recipient email unavailable" };
    return await dispatchSingleTrackedMail({
      dedupeKey: `founders:meet:${params.userId}:${params.meetStatus}:${Date.now()}`,
      kind: "founders_meet",
      userId: params.userId,
      to: who.email,
      mail: {
        ...foundersMeetScheduledEmail({
          name: who.name,
          memberNumber: params.memberNumber,
          meetStatus: params.meetStatus,
          meetUrl: params.meetUrl,
        }),
        tags: [{ name: "kind", value: "founders_meet" }],
      },
    });
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function deliverGiftedPlanMail(params: {
  userId: string;
  planName: string;
  untilMs: number;
}): Promise<{ ok: boolean; deduped?: boolean; error?: string }> {
  try {
    if (!emailConfigured()) return { ok: false, error: "email not configured" };
    const who = await recipientOf(params.userId);
    if (!who?.email) return { ok: false, error: "recipient email unavailable" };
    return await dispatchSingleTrackedMail({
      dedupeKey: `gift:plan:${params.userId}:${params.untilMs}`,
      kind: "gifted_plan",
      userId: params.userId,
      to: who.email,
      mail: {
        ...giftedPlanEmail({
          name: who.name,
          planName: params.planName,
          until: longDate(params.untilMs),
        }),
        tags: [{ name: "kind", value: "gifted_plan" }],
      },
    });
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
