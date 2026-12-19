/**
 * Payment receipts: numbering, the document model and the PDF layout. Pure (no server-only
 * imports) so the tests can build a PDF and check it.
 *
 * A receipt, deliberately not a GST tax invoice: KALKI has no GSTIN on file, so no tax lines are
 * shown or invented. Set one up with a CA before changing that.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PdfPage, textWidth, toWinAnsi, type Font, type Rgb } from "./pdf.ts";
import { pixelSquares } from "./pixelFont.ts";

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

/** April-March financial year based on the original issue date in India. */
export function receiptFinancialYear(issuedAt: number): number {
  const india = new Date(issuedAt + 5.5 * 3600_000);
  return india.getUTCFullYear() - (india.getUTCMonth() < 3 ? 1 : 0);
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

export const RECEIPT_UNAVAILABLE = "This receipt is temporarily unavailable. Please contact KALKI support.";
export const NO_GST_CHARGED = "No GST charged.";

const SURFACE: Rgb = [0.07, 0.063, 0.051];
const RAISED: Rgb = [0.10, 0.086, 0.075];
const TEXT: Rgb = [0.97, 0.94, 0.89];
const MUTED: Rgb = [0.77, 0.72, 0.65];
const SUN: Rgb = [1, 0.79, 0.54];
const RULE: Rgb = [0.33, 0.26, 0.21];
const SAGE: Rgb = [0.56, 0.81, 0.62];
const INK: Rgb = [0.043, 0.035, 0.031];

const CARD_X = 37;
const LEFT = 60;
const RIGHT = 535.28;
const WIDTH = RIGHT - LEFT;

let artwork: Buffer | undefined;
function receiptArtwork(): Buffer {
  return artwork ??= readFileSync(join(process.cwd(), "public", "art", "receipt-afterglow.jpg"));
}

/** The browser print view covers scripts outside the built-in PDF font. */
export function canRenderReceiptPdf(r: ReceiptDoc): boolean {
  return [r.billedName, r.seller.name, r.seller.address, r.planName, r.cadence]
    .every((field) => [...field.normalize("NFC")].every((ch) => ch === "?" || toWinAnsi(ch) !== "?"));
}

export function buildReceiptPdf(r: ReceiptDoc): Uint8Array {
  return drawReceipt(r).toBytes();
}

export function receiptPreviewSvg(r: ReceiptDoc): string {
  return drawReceipt(r).toSvg();
}

function drawReceipt(r: ReceiptDoc): PdfPage {
  const p = new PdfPage({ title: `KALKI receipt ${r.number}`, author: r.seller.name });
  const amount = amountText(r.amount, r.currency);
  const subscription = !r.cadence.toLowerCase().includes("one-time");
  const period = r.periodStart && r.periodEnd
    ? `${r.cadence} · ${pdfDate(r.periodStart)} - ${pdfDate(r.periodEnd)}`
    : subscription ? r.cadence : "One-time purchase · Lifetime unlock";

  const label = (value: string, x: number, y: number) => p.text(value, x, y, 10, "bold", MUTED);
  const lines = (value: string, x: number, y: number, width: number, font: Font, color: Rgb) => {
    for (const line of wrap(value, width, 10.5, font)) {
      p.text(line, x, y, 10.5, font, color);
      y += 15;
    }
    return y;
  };

  const sellerHeight = wrap(r.seller.name, 168, 10.5, "bold").length + wrap(r.seller.address, 168, 10.5, "regular").length;
  const buyerHeight = wrap(r.billedName, 143, 10.5, "bold").length;
  const tableTop = Math.max(282, 258 + 15 * Math.max(sellerHeight, buyerHeight)) + 10;
  const itemHeight = wrap(r.planName, WIDTH - 125, 10.5, "bold").length + wrap(period, WIDTH - 125, 10.5, "regular").length;
  const references = [["Paid via", "Razorpay"], ["Payment ID", r.paymentId], ["Order / invoice ref.", r.invoiceId]];
  const referenceHeight = references.reduce((height, [, value]) => height + 5 + 15 * wrap(value, WIDTH - 120, 10.5, "regular").length, 0);
  const bottom = tableTop + 43 + 15 * itemHeight + 14 + 69 + referenceHeight + 21 + 38;
  p.roundRect(CARD_X, 37, RIGHT - CARD_X + 23, bottom - 37, 13, SURFACE);
  p.jpeg(receiptArtwork(), 900, 300, CARD_X, 37, RIGHT - CARD_X + 23, 172);
  for (const [x, y, size] of pixelSquares("KALKI", LEFT, 62, 2.1)) p.rect(x, y, size, size, SUN);
  p.roundRect(RIGHT - 48, 57, 48, 19, 8, INK);
  p.textCentered("PAID", RIGHT - 24, 70, 9, "bold", SAGE);
  p.text("Payment receipt", LEFT, 159, 31, "bold", TEXT);
  p.text(r.number, LEFT, 181, 11, "bold", SUN);
  p.line(CARD_X, 209, RIGHT + 23, 209, RULE);

  const buyerX = LEFT + 186;
  const datesX = LEFT + 344;
  label("Sold by", LEFT, 239);
  label("Billed to", buyerX, 239);
  lines(r.seller.address, LEFT, lines(r.seller.name, LEFT, 258, 168, "bold", TEXT), 168, "regular", MUTED);
  lines(r.billedName, buyerX, 258, 143, "bold", TEXT);
  label("Issued", datesX, 239);
  p.textRight(pdfDate(r.issuedAt), RIGHT, 239, 10, "regular", TEXT);
  label("Paid", datesX, 257);
  p.textRight(pdfDate(r.paidAt), RIGHT, 257, 10, "regular", TEXT);

  let y = tableTop;
  p.rect(LEFT, y, WIDTH, 25, RAISED);
  p.text("Description", LEFT + 8, y + 16, 10, "bold", SUN);
  p.textRight("Amount", RIGHT - 8, y + 16, 10, "bold", SUN);
  y += 43;
  p.textRight(amount, RIGHT - 8, y, 11, "regular", TEXT);
  y = lines(period, LEFT + 8, lines(r.planName, LEFT + 8, y, WIDTH - 125, "bold", TEXT), WIDTH - 125, "regular", MUTED);
  p.line(LEFT, y, RIGHT, y, RULE);

  y += 14;
  p.roundRect(LEFT, y, WIDTH, 42, 8, RAISED);
  p.text("Total paid", LEFT + 12, y + 26, 11, "bold", TEXT);
  p.textRight(amount, RIGHT - 12, y + 28, 22, "bold", SUN);

  y += 69;
  p.text("Payment details", LEFT, y, 11, "bold", TEXT);
  for (const [key, value] of references) {
    y += 5;
    label(key, LEFT, y + 12);
    y = lines(value || "-", LEFT + 120, y + 12, WIDTH - 120, "regular", TEXT) - 12;
  }
  y += 21;
  p.line(LEFT, y, RIGHT, y, RULE);
  p.text(NO_GST_CHARGED, LEFT, y + 20, 10, "regular", MUTED);
  p.textRight(r.seller.email, RIGHT, y + 20, 10, "regular", SUN);
  return p;
}

/** Greedy word wrap to a width in points. */
export function wrap(text: string, width: number, size: number, font: Font): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of String(text || "").split(/\s+/).filter(Boolean)) {
    if (textWidth(word, size, font) > width) {
      if (line) out.push(line);
      line = "";
      for (const char of word) {
        if (line && textWidth(line + char, size, font) > width) {
          out.push(line);
          line = "";
        }
        line += char;
      }
      continue;
    }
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
