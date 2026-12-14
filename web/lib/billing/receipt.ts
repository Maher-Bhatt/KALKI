/**
 * Payment receipts: numbering, the document model and the PDF layout. Pure (no server-only
 * imports) so the tests can build a PDF and check it.
 *
 * A receipt, deliberately not a GST tax invoice: KALKI has no GSTIN on file, so no tax lines are
 * shown or invented. Set one up with a CA before changing that.
 */
import { PdfPage, textWidth, type Font, type Rgb } from "./pdf.ts";
import { pixelSquares, pixelWidth } from "./pixelFont.ts";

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

/** Without the database: a stable number made from the Razorpay invoice or order id. */
export function fallbackReceiptNumber(invoiceId: string, paidAt: number | null): string {
  const year = new Date((paidAt ?? Date.now()) + 5.5 * 3600_000).getUTCFullYear();
  return `KAL-${year}-${invoiceId.replace(/^(?:inv|order|ord|mk|free)_/, "").toUpperCase().slice(0, 14)}`;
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

// Palette matched 1:1 with the web account PixelPlanCard (#09090b + #f97316 + stepped pixel corners).
const PAGE_BG: Rgb = [0.02, 0.02, 0.027];
const CARD_BG: Rgb = [0.035, 0.035, 0.043];
const TILE_BG: Rgb = [0.071, 0.071, 0.086];
const TILE_RULE: Rgb = [0.165, 0.165, 0.195];
const ROW_RULE: Rgb = [0.13, 0.13, 0.16];
const DOT_BG: Rgb = [0.115, 0.062, 0.036];
const ORANGE: Rgb = [0.976, 0.451, 0.086];
const ORANGE_SOFT: Rgb = [0.984, 0.573, 0.235];
const ORANGE_PALE: Rgb = [0.992, 0.729, 0.455];
const ORANGE_BOX: Rgb = [0.135, 0.072, 0.038];
const EMERALD: Rgb = [0.204, 0.827, 0.6];
const EMERALD_INK: Rgb = [0.02, 0.18, 0.11];
const WHITE: Rgb = [0.98, 0.98, 0.99];
const TEXT: Rgb = [0.91, 0.91, 0.93];
const MUTED: Rgb = [0.58, 0.58, 0.64];
const DIM: Rgb = [0.42, 0.42, 0.48];
const MARK_BG: Rgb = [0.047, 0.051, 0.071];
const MARK_FRAME: Rgb = [0.208, 0.22, 0.267];
const MARK_L: Rgb = [0.835, 0.843, 0.871];

const CARD_X = 28;
const CARD_TOP = 26;
const CARD_W = 595.28 - CARD_X * 2;
const CARD_H = 841.89 - CARD_TOP * 2;
const LEFT = 52;
const RIGHT = 595.28 - 52;

/** Lay out the receipt on one A4 page and return the PDF bytes. */
export function buildReceiptPdf(r: ReceiptDoc): Uint8Array {
  return drawReceipt(r).toBytes();
}

/** The same receipt as an SVG picture of the page (layout previews). */
export function receiptPreviewSvg(r: ReceiptDoc): string {
  return drawReceipt(r).toSvg();
}

/** Orthogonal notched rectangle matching PixelPlanCard's stepped pixel corners. */
function steppedRect(p: PdfPage, x: number, top: number, w: number, h: number, step: number, fill: Rgb): void {
  const s = Math.min(step, w / 3, h / 3);
  p.rect(x, top + s, w, h - 2 * s, fill);
  p.rect(x + s, top, w - 2 * s, h, fill);
}

/** Stepped rectangle with a crisp pixel border around it. */
function steppedBox(p: PdfPage, x: number, top: number, w: number, h: number, step: number, fill: Rgb, border: Rgb, bw = 1): void {
  steppedRect(p, x - bw, top - bw, w + bw * 2, h + bw * 2, step, border);
  steppedRect(p, x, top, w, h, step, fill);
}

/** Text drawn from crisp square pixels using the 5x7 pixel font. */
function drawPixel(p: PdfPage, text: string, x: number, top: number, px: number, fill: Rgb): void {
  for (const [sx, sy, size] of pixelSquares(text, x, top, px)) p.rect(sx, sy, size, size, fill);
}

/** KALKI's pixel mark from web/app/Logo.tsx rendered purely with squares. */
function drawKalkiMark(p: PdfPage, x: number, top: number, size: number): void {
  const u = size / 32;
  steppedBox(p, x + u, top + u, 30 * u, 30 * u, 4 * u, MARK_BG, MARK_FRAME, Math.max(1, 1.2 * u));
  // Top-left stepped L corner accent (#d5d7de).
  p.rect(x + 4 * u, top + 7 * u, 1.4 * u, 3.2 * u, MARK_L);
  p.rect(x + 4 * u, top + 5.5 * u, 2.5 * u, 1.5 * u, MARK_L);
  p.rect(x + 6.5 * u, top + 4.5 * u, 3.5 * u, 1.4 * u, MARK_L);
  // Stylized pixel K stem and diagonal arms (#f7f7f9).
  p.rect(x + 9 * u, top + 11 * u, 3.8 * u, 12 * u, WHITE);
  p.rect(x + 17.5 * u, top + 11 * u, 3.8 * u, 2.2 * u, WHITE);
  p.rect(x + 15.8 * u, top + 13 * u, 3.8 * u, 2.2 * u, WHITE);
  p.rect(x + 14 * u, top + 15 * u, 3.8 * u, 2.5 * u, WHITE);
  p.rect(x + 15.8 * u, top + 17.5 * u, 3.8 * u, 2.5 * u, WHITE);
  p.rect(x + 17.8 * u, top + 20 * u, 4 * u, 3 * u, WHITE);
  // Four orange cross pixels (#f97316).
  p.rect(x + 23 * u, top + 6 * u, 2.1 * u, 2.1 * u, ORANGE);
  p.rect(x + 21 * u, top + 8 * u, 2.1 * u, 2.1 * u, ORANGE);
  p.rect(x + 25 * u, top + 8 * u, 2.1 * u, 2.1 * u, ORANGE);
  p.rect(x + 23 * u, top + 10 * u, 2.1 * u, 2.1 * u, ORANGE);
}

function planTag(planName: string): string {
  const up = planName.toUpperCase();
  if (up.includes("ULTRA")) return "ULTRA";
  if (up.includes("PRO")) return "PRO";
  if (up.includes("THEME")) return "THEME";
  if (up.includes("PET")) return "PET";
  if (up.includes("OUTFIT")) return "OUTFIT";
  if (up.includes("BUNDLE")) return "BUNDLE";
  return "";
}

function drawReceipt(r: ReceiptDoc): PdfPage {
  const p = new PdfPage({ title: `KALKI receipt ${r.number}`, author: r.seller.name });
  const label = (text: string, x: number, top: number, color: Rgb = MUTED) =>
    p.text(text.toUpperCase(), x, top, 7.5, "bold", color, 1.1);

  // Full A4 dark surround + stepped orange-bordered pixel card.
  p.rect(0, 0, 595.28, 841.89, PAGE_BG);
  steppedBox(p, CARD_X, CARD_TOP, CARD_W, CARD_H, 8, CARD_BG, ORANGE, 2);

  // Pixel dot matrix in the header zone (echoing PixelPlanCard's background-image dot pattern).
  for (let gy = CARD_TOP + 12; gy < CARD_TOP + 132; gy += 12) {
    for (let gx = CARD_X + 16; gx < CARD_X + CARD_W - 14; gx += 12) p.rect(gx, gy, 1.2, 1.2, DOT_BG);
  }
  // Subtle right-corner ember pixel blocks.
  p.rect(RIGHT - 28, CARD_TOP + 14, 4, 4, ORANGE_BOX);
  p.rect(RIGHT - 18, CARD_TOP + 22, 4, 4, ORANGE_BOX);
  p.rect(RIGHT - 22, CARD_TOP + 32, 3, 3, DOT_BG);

  // Header: KALKI mark + pixel wordmark + optional plan badge on the left; RECEIPT + No. + PAID badge on the right.
  drawKalkiMark(p, LEFT, 50, 42);
  const logoPx = 2.6;
  drawPixel(p, "KALKI", LEFT + 54, 52, logoPx, WHITE);
  const tier = planTag(r.planName);
  if (tier) {
    const tagX = LEFT + 54 + pixelWidth("KALKI", logoPx) + 12;
    const tagW = pixelWidth(tier, 1.7) + 14;
    steppedRect(p, tagX, 53, tagW, 18, 3, ORANGE);
    drawPixel(p, tier, tagX + 7, 56, 1.7, PAGE_BG);
  }
  p.text("AI desktop companion for Windows", LEFT + 54, 86, 8.5, "regular", MUTED);

  const recPx = 2.6;
  const recW = pixelWidth("RECEIPT", recPx);
  drawPixel(p, "RECEIPT", RIGHT - recW, 52, recPx, ORANGE_SOFT);
  p.textRight(`No. ${r.number}`, RIGHT, 84, 9, "bold", TEXT, 0.5);
  const paidW = 58;
  steppedRect(p, RIGHT - paidW, 93, paidW, 18, 3, EMERALD);
  p.textCentered("PAID", RIGHT - paidW / 2, 105.5, 8.5, "bold", EMERALD_INK, 1.1);

  // Orange pixel rule under header.
  p.rect(LEFT, 126, RIGHT - LEFT, 2, ORANGE);
  p.rect(LEFT, 129.5, (RIGHT - LEFT) * 0.35, 1, ORANGE_PALE);

  // From & Billed to stepped tiles.
  let top = 148;
  const colW = (RIGHT - LEFT - 14) / 2;
  steppedBox(p, LEFT, top, colW, 98, 4, TILE_BG, TILE_RULE, 1);
  steppedBox(p, LEFT + colW + 14, top, colW, 98, 4, TILE_BG, TILE_RULE, 1);

  label("From", LEFT + 14, top + 20, ORANGE_SOFT);
  p.text(r.seller.name, LEFT + 14, top + 37, 10.5, "bold", WHITE);
  let y = top + 52;
  for (const line of wrap(r.seller.address, colW - 28, 9, "regular")) { p.text(line, LEFT + 14, y, 9, "regular", MUTED); y += 12.5 }
  p.text(r.seller.email, LEFT + 14, y, 9, "regular", MUTED); y += 12.5;
  p.text(r.seller.site.replace(/^https?:\/\//, ""), LEFT + 14, y, 9, "regular", ORANGE_PALE);

  const bx = LEFT + colW + 28;
  label("Billed to", bx, top + 20, ORANGE_SOFT);
  let by = top + 38;
  for (const line of wrap(r.billedName || "KALKI customer", colW - 28, 10.5, "bold").slice(0, 2)) {
    p.text(line, bx, by, 10.5, "bold", WHITE);
    by += 14.5;
  }
  if (r.billedEmail) p.text(clip(r.billedEmail, colW - 28, 9, "regular"), bx, by, 9, "regular", MUTED);

  // Key facts strip: 4 stepped dark pixel tiles.
  top = 264;
  const cells: [string, string][] = [
    ["Receipt no.", r.number],
    ["Date paid", pdfDate(r.paidAt)],
    ["Payment ref.", r.paymentId || "-"],
    ["Paid via", "Razorpay"],
  ];
  const gap = 8;
  const cw = (RIGHT - LEFT - gap * (cells.length - 1)) / cells.length;
  cells.forEach(([k, v], i) => {
    const cx = LEFT + i * (cw + gap);
    steppedBox(p, cx, top, cw, 54, 4, TILE_BG, TILE_RULE, 1);
    label(k, cx + 12, top + 20, MUTED);
    p.text(clip(v, cw - 22, 9.5, "bold"), cx + 12, top + 39, 9.5, "bold", WHITE);
  });

  // 24-block pixel orange accent meter (signature motif of PixelPlanCard).
  top = 336;
  const blocks = 24;
  const bGap = 3;
  const bw = (RIGHT - LEFT - bGap * (blocks - 1)) / blocks;
  for (let i = 0; i < blocks; i++) {
    const col = i >= blocks - 3 ? ORANGE_PALE : i >= blocks - 8 ? ORANGE_SOFT : ORANGE;
    p.rect(LEFT + i * (bw + bGap), top, bw, 5, col);
  }

  // Line items table in stepped frame.
  top = 360;
  steppedBox(p, LEFT, top, RIGHT - LEFT, 28, 4, ORANGE_BOX, ORANGE, 1);
  p.rect(LEFT + 4, top + 6, 3, 16, ORANGE);
  label("Description", LEFT + 16, top + 17.5, ORANGE_PALE);
  label("Service period", 296, top + 17.5, ORANGE_PALE);
  p.textRight("AMOUNT", RIGHT - 14, top + 17.5, 7.5, "bold", ORANGE_PALE, 1.1);

  top += 34;
  steppedBox(p, LEFT, top, RIGHT - LEFT, 60, 4, TILE_BG, TILE_RULE, 1);
  const isOneTime = r.cadence.toLowerCase().includes("one-time");
  p.text(clip(r.planName, 224, 11, "bold"), LEFT + 14, top + 25, 11, "bold", WHITE);
  p.text(isOneTime ? "KALKI Marketplace, lifetime unlock" : `Subscription, ${r.cadence.toLowerCase()}`, LEFT + 14, top + 41, 9, "regular", MUTED);
  p.text(r.periodStart && r.periodEnd ? `${pdfDate(r.periodStart)} - ${pdfDate(r.periodEnd)}` : (isOneTime ? "Lifetime unlock" : "-"), 296, top + 25, 9.5, "regular", TEXT);
  p.textRight(amountText(r.amount, r.currency), RIGHT - 14, top + 25, 11, "bold", WHITE);

  // Totals: Subtotal + stepped orange Total paid callout with pixel numerals.
  top += 80;
  const tx = 276;
  const amountStr = amountText(r.amount, r.currency);
  p.text("Subtotal", tx, top + 4, 9.5, "regular", MUTED);
  p.textRight(amountStr, RIGHT - 14, top + 4, 9.5, "regular", TEXT);

  const boxTop = top + 18;
  steppedBox(p, tx - 14, boxTop, RIGHT - tx + 14, 54, 5, ORANGE_BOX, ORANGE, 1.5);
  p.rect(tx - 10, boxTop + 8, 3, 38, ORANGE);
  label("Total paid", tx + 2, boxTop + 21, ORANGE_PALE);
  p.text(r.cadence, tx + 2, boxTop + 37, 8.5, "regular", MUTED);
  const totPx = 2.0;
  const totW = pixelWidth(amountStr, totPx);
  drawPixel(p, amountStr, RIGHT - 14 - totW, boxTop + 20, totPx, ORANGE_PALE);

  // Thank-you note & non-GST disclosure.
  top = boxTop + 84;
  p.line(LEFT, top - 14, RIGHT, top - 14, ROW_RULE, 1);
  drawPixel(p, "THANK YOU FOR SUPPORTING KALKI", LEFT, top, 1.6, WHITE);
  y = top + 26;
  const note = `This is a receipt for a subscription payment made through Razorpay. It is not a GST tax invoice: no tax has been charged or shown. Manage your plan and download every receipt at ${r.seller.site.replace(/^https?:\/\//, "")}/account/invoices. Questions about this payment: ${r.seller.email}.`;
  for (const line of wrap(note, RIGHT - LEFT, 9, "regular")) { p.text(line, LEFT, y, 9, "regular", MUTED); y += 13 }

  // Footer inside the stepped pixel frame.
  p.line(LEFT, 766, RIGHT, 766, ROW_RULE, 1);
  p.text(`${r.seller.name}  |  ${r.seller.site.replace(/^https?:\/\//, "")}  |  ${r.seller.email}`, LEFT, 786, 8, "regular", DIM);
  p.textRight(`Issued ${pdfDate(r.issuedAt)}  |  Ref. ${r.invoiceId}`, RIGHT, 786, 8, "regular", DIM);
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
