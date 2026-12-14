import { currentAccount } from "@/lib/account";
import { invoiceFor, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { buildReceiptPdf, receiptFilename } from "@/lib/billing/receipt";
import {
  marketplaceOrderKey,
  marketplaceReceiptDoc,
  pdfResponse,
  planLine,
  receiptDoc,
  receiptNumberFor,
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
    const number = await receiptNumberFor(inv.id, a.userId, row.paidAt);
    const doc = receiptDoc({ inv, row, number, ...planLine(a.billing), billedName: a.name, billedEmail: a.email });
    return pdfResponse(buildReceiptPdf(doc), receiptFilename(number), inline);
  }

  const order =
    (await findUserMarketplaceOrderById(a.userId, id).catch(() => null)) ??
    (await findRazorpayFallbackOrderById(id, a.userId).catch(() => null));
  if (!order || order.status !== "paid" || order.amount <= 0) {
    return Response.json({ error: "Receipt not found." }, { status: 404 });
  }
  const orderKey = marketplaceOrderKey(order);
  const number = await receiptNumberFor(orderKey, a.userId, order.paidAt ?? order.createdAt);
  const doc = marketplaceReceiptDoc({ order, number, billedName: a.name, billedEmail: a.email });
  return pdfResponse(buildReceiptPdf(doc), receiptFilename(number), inline);
}
