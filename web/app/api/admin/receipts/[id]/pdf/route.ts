import { clerkClient } from "@clerk/nextjs/server";
import { requireAdmin } from "@/lib/adminAuth";
import { invoiceById, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { buildReceiptPdf, canRenderReceiptPdf, receiptFilename, RECEIPT_UNAVAILABLE } from "@/lib/billing/receipt";
import {
  adminReceiptParty,
  marketplaceOrderKey,
  marketplaceReceiptDoc,
  pdfResponse,
  receiptDoc,
  receiptIssueFor,
} from "@/lib/billing/receiptStore";
import { findMarketplaceOrderById, findRazorpayFallbackOrderById } from "@/lib/marketplaceDb";

/** Any customer's receipt as a PDF (subscription invoice or Marketplace order), for the admin console. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json({ error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." }, { status: check.reason === "unauthenticated" ? 401 : 403 });
  }
  const { id } = await ctx.params;
  const inline = new URL(req.url).searchParams.get("inline") === "1";
  const cfg = razorpayConfig();
  const inv = cfg ? await invoiceById(cfg, id).catch(() => null) : null;
  if (inv && inv.subscription_id && inv.status === "paid") {
    const row = toPaymentRow(inv);
    const party = await adminReceiptParty(inv);
    const issue = await receiptIssueFor(inv.id, inv.subscription_id, row.paidAt, party.billedName);
    if (!issue) return Response.json({ error: RECEIPT_UNAVAILABLE }, { status: 503 });
    const doc = receiptDoc({ row, issue, ...party });
    if (!canRenderReceiptPdf(doc)) return Response.redirect(new URL("/admin/payments/" + encodeURIComponent(id), req.url));
    return pdfResponse(buildReceiptPdf(doc), receiptFilename(issue.number), inline);
  }

  const order =
    (await findMarketplaceOrderById(id).catch(() => null)) ??
    (await findRazorpayFallbackOrderById(id).catch(() => null));
  if (!order || order.status !== "paid" || order.amount <= 0) {
    return Response.json({ error: "Receipt not found." }, { status: 404 });
  }
  const orderKey = marketplaceOrderKey(order);
  const user = order.userId ? await (await clerkClient()).users.getUser(order.userId).catch(() => null) : null;
  const billedName = user ? [user.firstName, user.lastName].filter(Boolean).join(" ") || "" : "";
  const billedEmail = user?.primaryEmailAddress?.emailAddress ?? "";
  const issue = await receiptIssueFor(orderKey, order.userId || orderKey, order.paidAt ?? order.createdAt, billedName);
  if (!issue) return Response.json({ error: RECEIPT_UNAVAILABLE }, { status: 503 });
  const doc = marketplaceReceiptDoc({ order, issue, billedName, billedEmail });
  if (!canRenderReceiptPdf(doc)) return Response.redirect(new URL("/admin/payments/" + encodeURIComponent(id), req.url));
  return pdfResponse(buildReceiptPdf(doc), receiptFilename(issue.number), inline);
}
