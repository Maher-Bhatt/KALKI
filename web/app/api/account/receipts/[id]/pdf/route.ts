import { currentAccount } from "@/lib/account";
import { invoiceFor, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { buildReceiptPdf, canRenderReceiptPdf, receiptFilename, RECEIPT_UNAVAILABLE } from "@/lib/billing/receipt";
import {
  marketplaceOrderKey,
  marketplaceReceiptDoc,
  pdfResponse,
  planLine,
  receiptDoc,
  receiptIssueFor,
} from "@/lib/billing/receiptStore";
import { findRazorpayFallbackOrderById, findUserMarketplaceOrderById } from "@/lib/marketplaceDb";

/** The signed-in account's own receipt as a PDF (?inline=1 to open it in the browser). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const a = await currentAccount();
  if (!a) return Response.json({ error: "Sign in required." }, { status: 401 });
  const inline = new URL(req.url).searchParams.get("inline") === "1";
  const cfg = razorpayConfig();
  const subId = a.billing?.provider === "razorpay" ? a.billing.subscriptionId : "";
  const inv = cfg && subId ? await invoiceFor(cfg, subId, id).catch(() => null) : null;
  if (inv && inv.status === "paid") {
    const row = toPaymentRow(inv);
    const billedName = inv.customer_details?.name?.trim() || a.billingName;
    const issue = await receiptIssueFor(inv.id, a.userId, row.paidAt, billedName);
    if (!issue) return Response.json({ error: RECEIPT_UNAVAILABLE }, { status: 503 });
    const doc = receiptDoc({ row, issue, ...planLine(a.billing), billedName, billedEmail: a.email });
    if (!canRenderReceiptPdf(doc)) return Response.redirect(new URL("/account/receipts/" + encodeURIComponent(id), req.url));
    return pdfResponse(buildReceiptPdf(doc), receiptFilename(issue.number), inline);
  }

  const order =
    (await findUserMarketplaceOrderById(a.userId, id).catch(() => null)) ??
    (await findRazorpayFallbackOrderById(id, a.userId).catch(() => null));
  if (!order || order.status !== "paid" || order.amount <= 0) {
    return Response.json({ error: "Receipt not found." }, { status: 404 });
  }
  const orderKey = marketplaceOrderKey(order);
  const issue = await receiptIssueFor(orderKey, a.userId, order.paidAt ?? order.createdAt, a.billingName);
  if (!issue) return Response.json({ error: RECEIPT_UNAVAILABLE }, { status: 503 });
  const doc = marketplaceReceiptDoc({ order, issue, billedName: a.billingName, billedEmail: a.email });
  if (!canRenderReceiptPdf(doc)) return Response.redirect(new URL("/account/receipts/" + encodeURIComponent(id), req.url));
  return pdfResponse(buildReceiptPdf(doc), receiptFilename(issue.number), inline);
}
