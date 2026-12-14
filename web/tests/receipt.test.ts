import assert from "node:assert/strict";
import test from "node:test";
import { amountText, buildReceiptPdf, clip, fallbackReceiptNumber, receiptFilename, receiptNumber, wrap, type ReceiptDoc } from "../lib/billing/receipt.ts";
import { textWidth, toWinAnsi } from "../lib/billing/pdf.ts";

const doc: ReceiptDoc = {
  number: "KAL-2026-00012", invoiceId: "inv_ABC123", paymentId: "pay_XYZ", paidAt: Date.UTC(2026, 11, 5), periodStart: Date.UTC(2026, 11, 5),
  periodEnd: Date.UTC(2027, 0, 5), issuedAt: Date.UTC(2026, 11, 6), planName: "KALKI Pro (monthly)", cadence: "Billed monthly", amount: 1499,
  currency: "INR", billedName: "Riya (test)", billedEmail: "riya@example.com",
  seller: { name: "KALKI", address: "Gujarat, India", email: "help@example.com", site: "https://www.getkalki.xyz" },
};

test("receipt numbers are sequential per year and stable without a database", () => {
  assert.equal(receiptNumber(12, Date.UTC(2026, 11, 5)), "KAL-2026-00012");
  assert.equal(receiptNumber(0, Date.UTC(2026, 0, 1)), "KAL-2026-00001");
  assert.equal(fallbackReceiptNumber("inv_Ab12Cd", Date.UTC(2026, 5, 1)), "KAL-2026-AB12CD");
  assert.equal(receiptFilename("KAL-2026-00012"), "KALKI-receipt-KAL-2026-00012.pdf");
});

test("amounts spell the currency code (the PDF fonts have no rupee sign)", () => {
  assert.equal(amountText(1499, "INR"), "INR 1,499.00");
  assert.equal(amountText(12.5, "usd"), "USD 12.50");
});

test("the PDF is well formed: header, xref offsets that point at objects, trailer", () => {
  const bytes = buildReceiptPdf(doc);
  const s = Buffer.from(bytes).toString("latin1");
  assert.ok(s.startsWith("%PDF-1.4"));
  assert.ok(s.trimEnd().endsWith("%%EOF"));
  const startxref = Number(/startxref\n(\d+)/.exec(s)![1]);
  assert.equal(s.slice(startxref, startxref + 4), "xref");
  const offsets = [...s.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  assert.equal(offsets.length, 7);
  offsets.forEach((o, i) => assert.equal(s.slice(o, o + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
  const len = Number(/\/Length (\d+)/.exec(s)![1]);
  const start = s.indexOf("stream\n") + 7;
  assert.equal(s.slice(start + len, start + len + 10), "\nendstream");
});

test("the PDF carries the receipt facts and says it is not a GST tax invoice", () => {
  const s = Buffer.from(buildReceiptPdf(doc)).toString("latin1");
  for (const want of ["KAL-2026-00012", "INR 1,499.00", "pay_XYZ", String.raw`KALKI Pro \(monthly\)`, String.raw`Riya \(test\)`, "not a GST tax invoice", "PAID"]) {
    assert.ok(s.includes(want), want);
  }
});

test("text outside WinAnsi is replaced, and wrapping respects the width", () => {
  assert.equal(toWinAnsi("Maher – ₹ नमस्ते"), "Maher \x96 ? ??????");
  assert.ok(Math.abs(textWidth("0000", 10, "regular") - 22.24) < 1e-9);
  for (const line of wrap("a long sentence that should wrap into several short lines", 80, 10, "regular")) {
    assert.ok(textWidth(line, 10, "regular") <= 80 || !line.includes(" "));
  }
  assert.ok(clip("a-very-long-email-address@example.com", 60, 10, "regular").endsWith("..."));
});

test("pixel font measures text widths and emits square glyph blocks", async () => {
  const { pixelSquares, pixelWidth } = await import("../lib/billing/pixelFont.ts");
  assert.ok(pixelWidth("KALKI", 2) > 0);
  assert.equal(pixelWidth(" ", 2), 6);
  const squares = pixelSquares("INR 1,499.00", 10, 20, 2);
  assert.ok(squares.length > 30);
  assert.ok(squares.every(([x, y, s]) => x >= 10 && y >= 20 && s === 2));
});

test("pixel SVG receipt preview renders dark card frame, stepped blocks and totals", async () => {
  const { receiptPreviewSvg } = await import("../lib/billing/receipt.ts");
  const svg = receiptPreviewSvg(doc);
  assert.ok(svg.startsWith("<svg "));
  assert.ok(svg.includes("rgb(9 9 11)") || svg.includes("rgb(5 5 7)"));
  assert.ok(svg.includes("rgb(249 115 22)"));
  assert.ok(svg.includes("KAL-2026-00012"));
  assert.ok(svg.includes("INR 1,499.00"));
});

test("marketplace receipt numbers and one-time PDF layout render cleanly", () => {
  assert.equal(fallbackReceiptNumber("order_Mk98Xy76", Date.UTC(2026, 11, 14)), "KAL-2026-MK98XY76");
  const marketDoc: ReceiptDoc = {
    number: "KAL-2026-MK98XY76",
    invoiceId: "order_Mk98Xy76",
    paymentId: "pay_LiveTheme1",
    paidAt: Date.UTC(2026, 11, 14),
    periodStart: null,
    periodEnd: null,
    issuedAt: Date.UTC(2026, 11, 14),
    planName: "Kyoto Blossom Glass · Live Theme",
    cadence: "One-time purchase",
    amount: 129,
    currency: "INR",
    billedName: "Maher Bhatt",
    billedEmail: "maher@example.com",
    seller: { name: "KALKI", address: "Gujarat, India", email: "help@example.com", site: "https://www.getkalki.xyz" },
  };
  const pdf = Buffer.from(buildReceiptPdf(marketDoc)).toString("latin1");
  assert.ok(pdf.includes("Lifetime unlock"));
  assert.ok(pdf.includes("KALKI Marketplace, lifetime unlock"));
  assert.ok(pdf.includes("Live Theme"));
  assert.ok(pdf.includes("INR 129.00"));
});
