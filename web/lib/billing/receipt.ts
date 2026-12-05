/**
 * Payment receipts: numbering, the document model and the PDF layout. Pure (no server-only
 * imports) so the tests can build a PDF and check it.
 *
 * A receipt, deliberately not a GST tax invoice: KALKI has no GSTIN on file, so no tax lines are
 * shown or invented. Set one up with a CA before changing that.
 */
import { PdfPage, textWidth, type Font, type Rgb } from "./pdf.ts";

export interface ReceiptDoc {
  /** KAL-2026-00012, from receiptNumber(). */
  number: string;
  invoiceId: string;
  paymentId: string;
  /** Milliseconds. */
  paidAt: number | null;
  periodStart: number | null;
  periodEnd: number | null;
  issuedAt: number;
  planName: string;
  /** "Billed monthly" / "Billed yearly". */
  cadence: string;
  amount: number;
  currency: string;
  billedName: string;
  billedEmail: string;
  seller: { name: string; address: string; email: string; site: string };
}

/** The receipt number for the seq-th receipt KALKI issued, in the year of the payment (IST). */
export function receiptNumber(seq: number, paidAt: number | null): string {
  const year = new Date((paidAt ?? Date.now()) + 5.5 * 3600_000).getUTCFullYear();
  return `KAL-${year}-${String(Math.max(1, Math.floor(seq))).padStart(5, "0")}`;
}

/** Without the database: a stable number made from the Razorpay invoice id. */
export function fallbackReceiptNumber(invoiceId: string, paidAt: number | null): string {
  const year = new Date((paidAt ?? Date.now()) + 5.5 * 3600_000).getUTCFullYear();
  return `KAL-${year}-${invoiceId.replace(/^inv_/, "").toUpperCase().slice(0, 14)}`;
}

/** "INR 1,499.00" (the PDF's built-in fonts have no rupee sign, so the code is spelled out). */
export function amountText(amount: number, currency: string): string {
  const cur = /^[A-Za-z]{3}$/.test(currency || "") ? currency.toUpperCase() : "INR";
  const n = Number.isFinite(amount) ? amount : 0;
  return `${cur} ${new Intl.NumberFormat(cur === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
}

export function pdfDate(ms: number | null): string {
  if (!ms) return "-";
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function receiptFilename(number: string): string {
  return `KALKI-receipt-${number.replace(/[^A-Za-z0-9-]/g, "")}.pdf`;
}

const INK: Rgb = [0.09, 0.09, 0.11];
const BAND: Rgb = [0.067, 0.071, 0.094];
const MUTED: Rgb = [0.42, 0.42, 0.46];
const SOFT: Rgb = [0.965, 0.957, 0.941];
const RULE: Rgb = [0.898, 0.882, 0.855];
const ACCENT: Rgb = [0.941, 0.635, 0.31];
const ACCENT_DARK: Rgb = [0.78, 0.45, 0.16];
const GREEN: Rgb = [0.12, 0.62, 0.39];
const WHITE: Rgb = [1, 1, 1];
const LEFT = 48;
const RIGHT = 547;

/** Lay out the receipt on one A4 page and return the PDF bytes. */
export function buildReceiptPdf(r: ReceiptDoc): Uint8Array {
  return drawReceipt(r).toBytes();
}

/** The same receipt as an SVG picture of the page (layout previews). */
export function receiptPreviewSvg(r: ReceiptDoc): string {
  return drawReceipt(r).toSvg();
}

function drawReceipt(r: ReceiptDoc): PdfPage {
  const p = new PdfPage({ title: `KALKI receipt ${r.number}`, author: r.seller.name });
  const label = (text: string, x: number, top: number, color: Rgb = MUTED) => p.text(text.toUpperCase(), x, top, 7.5, "bold", color, 0.9);

  // Header band with the brand on the left and the document title on the right.
  p.rect(0, 0, 595.28, 128, BAND);
  p.rect(0, 128, 595.28, 3, ACCENT);
  p.rect(0, 131, 595.28, 1.2, ACCENT_DARK);
  p.roundRect(LEFT, 40, 30, 30, 8, ACCENT);
  p.textCentered("K", LEFT + 15, 61, 17, "bold", BAND);
  p.text("KALKI", LEFT + 42, 60, 21, "bold", WHITE, 1.2);
  p.text("AI desktop companion for Windows", LEFT + 42, 76, 8.5, "regular", [0.72, 0.7, 0.67]);
  p.textRight("RECEIPT", RIGHT, 60, 22, "bold", WHITE, 1.6);
  p.textRight(`No. ${r.number}`, RIGHT, 78, 9.5, "regular", [0.79, 0.76, 0.72]);
  const pillW = 56;
  p.roundRect(RIGHT - pillW, 88, pillW, 18, 9, GREEN);
  p.textCentered("PAID", RIGHT - pillW / 2, 100.5, 8.5, "bold", WHITE, 1);

  // From / billed to.
  let top = 168;
  label("From", LEFT, top);
  label("Billed to", 320, top);
  p.text(r.seller.name, LEFT, top + 18, 11, "bold", INK);
  let y = top + 33;
  for (const line of wrap(r.seller.address, 230, 9.5, "regular")) { p.text(line, LEFT, y, 9.5, "regular", MUTED); y += 13 }
  p.text(r.seller.email, LEFT, y, 9.5, "regular", MUTED); y += 13;
  p.text(r.seller.site.replace(/^https?:\/\//, ""), LEFT, y, 9.5, "regular", MUTED);
  let by = top + 18;
  for (const line of wrap(r.billedName || "KALKI customer", 227, 11, "bold").slice(0, 2)) { p.text(line, 320, by, 11, "bold", INK); by += 15 }
  if (r.billedEmail) p.text(clip(r.billedEmail, 227, 9.5, "regular"), 320, by, 9.5, "regular", MUTED);

  // Key facts strip.
  top = 258;
  p.roundRect(LEFT, top, RIGHT - LEFT, 58, 10, SOFT);
  const cells: [string, string][] = [
    ["Receipt no.", r.number],
    ["Date paid", pdfDate(r.paidAt)],
    ["Payment ref.", r.paymentId || "-"],
    ["Paid via", "Razorpay"],
  ];
  const cw = (RIGHT - LEFT) / cells.length;
  cells.forEach(([k, v], i) => {
    const x = LEFT + 16 + i * cw;
    label(k, x, top + 22);
    p.text(clip(v, cw - 22, 10, "bold"), x, top + 40, 10, "bold", INK);
    if (i) p.line(LEFT + i * cw, top + 12, LEFT + i * cw, top + 46, RULE, 0.8);
  });

  // Line items.
  top = 346;
  p.roundRect(LEFT, top, RIGHT - LEFT, 26, 6, BAND);
  label("Description", LEFT + 14, top + 16.5, [0.85, 0.83, 0.8]);
  label("Service period", 300, top + 16.5, [0.85, 0.83, 0.8]);
  p.textRight("AMOUNT", RIGHT - 14, top + 16.5, 7.5, "bold", [0.85, 0.83, 0.8], 0.9);
  top += 26;
  p.text(clip(r.planName, 230, 11, "bold"), LEFT + 14, top + 24, 11, "bold", INK);
  p.text(`Subscription, ${r.cadence.toLowerCase()}`, LEFT + 14, top + 39, 9, "regular", MUTED);
  p.text(r.periodStart && r.periodEnd ? `${pdfDate(r.periodStart)} - ${pdfDate(r.periodEnd)}` : "-", 300, top + 24, 9.5, "regular", INK);
  p.textRight(amountText(r.amount, r.currency), RIGHT - 14, top + 24, 11, "bold", INK);
  p.line(LEFT, top + 54, RIGHT, top + 54, RULE, 0.8);

  // Totals.
  top += 72;
  const tx = 330;
  p.text("Subtotal", tx, top + 4, 9.5, "regular", MUTED);
  p.textRight(amountText(r.amount, r.currency), RIGHT - 14, top + 4, 9.5, "regular", INK);
  p.roundRect(tx - 12, top + 16, RIGHT - tx + 12, 34, 8, [1, 0.965, 0.918]);
  p.rect(tx - 12, top + 16, 3, 34, ACCENT);
  p.text("Total paid", tx, top + 38, 11, "bold", INK);
  p.textRight(amountText(r.amount, r.currency), RIGHT - 14, top + 38.5, 13, "bold", ACCENT_DARK);

  // Note.
  top += 92;
  p.text("Thank you for supporting KALKI.", LEFT, top, 12, "bold", INK);
  y = top + 18;
  const note = `This is a receipt for a subscription payment made through Razorpay. It is not a GST tax invoice: no tax has been charged or shown. Manage your plan and download every receipt at ${r.seller.site.replace(/^https?:\/\//, "")}/account/invoices. Questions about this payment: ${r.seller.email}.`;
  for (const line of wrap(note, RIGHT - LEFT, 9, "regular")) { p.text(line, LEFT, y, 9, "regular", MUTED); y += 13 }

  // Footer.
  p.line(LEFT, 784, RIGHT, 784, RULE, 0.8);
  p.text(`${r.seller.name}  |  ${r.seller.site.replace(/^https?:\/\//, "")}  |  ${r.seller.email}`, LEFT, 802, 8, "regular", MUTED);
  p.textRight(`Issued ${pdfDate(r.issuedAt)}  |  Ref. ${r.invoiceId}`, RIGHT, 802, 8, "regular", MUTED);
  return p;
}

/** Greedy word wrap to a width in points. */
export function wrap(text: string, width: number, size: number, font: Font): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of String(text || "").split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next, size, font) <= width || !line) line = next;
    else { out.push(line); line = word }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

/** Shorten with an ellipsis to fit a width. */
export function clip(text: string, width: number, size: number, font: Font): string {
  let s = String(text || "");
  if (textWidth(s, size, font) <= width) return s;
  while (s.length > 1 && textWidth(`${s}...`, size, font) > width) s = s.slice(0, -1);
  return `${s}...`;
}
