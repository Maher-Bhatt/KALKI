import { requireAdmin } from "@/lib/adminAuth";
import { invoiceById, razorpayConfig, toPaymentRow } from "@/lib/billing/razorpay";
import { buildReceiptPdf, receiptFilename } from "@/lib/billing/receipt";
import { pdfResponse, receiptDoc, receiptNumberFor } from "@/lib/billing/receiptStore";

/** Any customer's receipt as a PDF, for the admin console. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const check = await requireAdmin();
  if (!check.ok) {
    return Response.json({ error: check.reason === "unauthenticated" ? "Sign in required." : "Forbidden." }, { status: check.reason === "unauthenticated" ? 401 : 403 });
  }
  const { id } = await ctx.params;
  const cfg = razorpayConfig();
  const inv = cfg ? await invoiceById(cfg, id) : null;
  if (!inv || !inv.subscription_id || inv.status !== "paid") return Response.json({ error: "Receipt not found." }, { status: 404 });
  const row = toPaymentRow(inv);
  const number = await receiptNumberFor(inv.id, inv.subscription_id, row.paidAt);
  const doc = receiptDoc({
    inv, row, number, planName: "KALKI subscription", cadence: "Billed per plan",
    billedName: inv.customer_details?.name || "KALKI customer", billedEmail: inv.customer_details?.email || "",
  });
  return pdfResponse(buildReceiptPdf(doc), receiptFilename(number), new URL(req.url).searchParams.get("inline") === "1");
}
