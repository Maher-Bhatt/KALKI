/**
 * A tiny one-page PDF writer for receipts: A4, the built-in Helvetica fonts (no font files),
 * text, filled rectangles, rounded boxes and lines. Coordinates are in points from the top-left
 * (PDF itself counts from the bottom-left; this flips them). Text is Windows-1252 (WinAnsi):
 * characters outside it are replaced, so names in other scripts print as "?".
 */

export type Rgb = [number, number, number];
export type Font = "regular" | "bold";

const PAGE_W = 595.28;
const PAGE_H = 841.89;

// Advance widths (1/1000 em) for ASCII 32..126, from the standard Helvetica AFM files.
const W_REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
  556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const W_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667,
  611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
  611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

/** Windows-1252 bytes for 0x80..0x9F that differ from Latin-1. */
const CP1252: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "‰": 0x89, "‹": 0x8b, "‘": 0x91, "’": 0x92,
  "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99, "›": 0x9b,
};

/** The string as WinAnsi byte values (one char per byte). */
export function toWinAnsi(text: string): string {
  let out = "";
  for (const ch of String(text ?? "").normalize("NFC")) {
    const code = ch.codePointAt(0)!;
    if (code >= 32 && code <= 126) out += ch;
    else if (code >= 0xa0 && code <= 0xff) out += ch;
    else if (CP1252[ch] !== undefined) out += String.fromCharCode(CP1252[ch]);
    else if (code === 9 || code === 10 || code === 13) out += " ";
    else out += "?";
  }
  return out;
}

export function textWidth(text: string, size: number, font: Font, spacing = 0): number {
  const table = font === "bold" ? W_BOLD : W_REGULAR;
  const s = toWinAnsi(text);
  let units = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    units += c >= 32 && c <= 126 ? table[c - 32] : 556;
  }
  return (units / 1000) * size + spacing * Math.max(0, s.length - 1);
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();
const color = ([r, g, b]: Rgb) => `${num(r)} ${num(g)} ${num(b)}`;
const css = ([r, g, b]: Rgb) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

export class PdfPage {
  private ops: string[] = [];
  /** The same drawing as SVG, for previewing the layout in a browser (tests and tools). */
  private svg: string[] = [];
  private image?: { hex: string; width: number; height: number };
  private meta: { title: string; author: string };

  constructor(meta: { title: string; author: string }) {
    this.meta = meta;
  }

  rect(x: number, top: number, w: number, h: number, fill: Rgb): void {
    this.ops.push(`${color(fill)} rg ${num(x)} ${num(PAGE_H - top - h)} ${num(w)} ${num(h)} re f`);
    this.svg.push(`<rect x="${num(x)}" y="${num(top)}" width="${num(w)}" height="${num(h)}" fill="${css(fill)}"/>`);
  }

  roundRect(x: number, top: number, w: number, h: number, r: number, fill: Rgb): void {
    const k = 0.5523 * r;
    const x0 = x, x1 = x + w, yT = PAGE_H - top, yB = PAGE_H - top - h;
    this.ops.push([
      `${color(fill)} rg`,
      `${num(x0 + r)} ${num(yB)} m`,
      `${num(x1 - r)} ${num(yB)} l`,
      `${num(x1 - r + k)} ${num(yB)} ${num(x1)} ${num(yB + r - k)} ${num(x1)} ${num(yB + r)} c`,
      `${num(x1)} ${num(yT - r)} l`,
      `${num(x1)} ${num(yT - r + k)} ${num(x1 - r + k)} ${num(yT)} ${num(x1 - r)} ${num(yT)} c`,
      `${num(x0 + r)} ${num(yT)} l`,
      `${num(x0 + r - k)} ${num(yT)} ${num(x0)} ${num(yT - r + k)} ${num(x0)} ${num(yT - r)} c`,
      `${num(x0)} ${num(yB + r)} l`,
      `${num(x0)} ${num(yB + r - k)} ${num(x0 + r - k)} ${num(yB)} ${num(x0 + r)} ${num(yB)} c`,
      "f",
    ].join(" "));
    this.svg.push(`<rect x="${num(x)}" y="${num(top)}" width="${num(w)}" height="${num(h)}" rx="${num(r)}" fill="${css(fill)}"/>`);
  }

  line(x1: number, top1: number, x2: number, top2: number, stroke: Rgb, width = 1): void {
    this.ops.push(`${color(stroke)} RG ${num(width)} w ${num(x1)} ${num(PAGE_H - top1)} m ${num(x2)} ${num(PAGE_H - top2)} l S`);
    this.svg.push(`<line x1="${num(x1)}" y1="${num(top1)}" x2="${num(x2)}" y2="${num(top2)}" stroke="${css(stroke)}" stroke-width="${num(width)}"/>`);
  }

  jpeg(bytes: Uint8Array, width: number, height: number, x: number, top: number, w: number, h: number): void {
    const data = Buffer.from(bytes);
    this.image = { hex: data.toString("hex") + ">", width, height };
    this.ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(PAGE_H - top - h)} cm /Art Do Q`);
    this.svg.push(`<image x="${x}" y="${top}" width="${w}" height="${h}" preserveAspectRatio="none" href="data:image/jpeg;base64,${data.toString("base64")}"/>`);
  }

  /** Text with its baseline at `top` points from the top of the page. */
  text(text: string, x: number, top: number, size: number, font: Font, fill: Rgb, spacing = 0): void {
    const s = toWinAnsi(text);
    this.ops.push(`BT /${font === "bold" ? "F2" : "F1"} ${num(size)} Tf ${num(spacing)} Tc ${color(fill)} rg ${num(x)} ${num(PAGE_H - top)} Td (${escape(s)}) Tj ET`);
    const xml = text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    this.svg.push(`<text x="${num(x)}" y="${num(top)}" font-family="Helvetica, Arial, sans-serif" font-size="${num(size)}" font-weight="${font === "bold" ? 700 : 400}" letter-spacing="${num(spacing)}" fill="${css(fill)}">${xml}</text>`);
  }

  toSvg(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}" height="${PAGE_H}" viewBox="0 0 ${PAGE_W} ${PAGE_H}"><rect width="100%" height="100%" fill="#fff"/>${this.svg.join("")}</svg>`;
  }

  textRight(text: string, right: number, top: number, size: number, font: Font, fill: Rgb, spacing = 0): void {
    this.text(text, right - textWidth(text, size, font, spacing), top, size, font, fill, spacing);
  }

  textCentered(text: string, center: number, top: number, size: number, font: Font, fill: Rgb, spacing = 0): void {
    this.text(text, center - textWidth(text, size, font, spacing) / 2, top, size, font, fill, spacing);
  }

  toBytes(): Uint8Array {
    const content = this.ops.join("\n");
    const date = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    const image = this.image;
    const objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${image ? ' /XObject << /Art 8 0 R >>' : ''} >> /Contents 6 0 R >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      `<< /Title (${escape(toWinAnsi(this.meta.title))}) /Author (${escape(toWinAnsi(this.meta.author))}) /Producer (KALKI) /CreationDate (D:${date}Z) >>`,
    ];
    if (image) {
      objects.push(`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${image.hex.length} >>\nstream\n${image.hex}\nendstream`);
    }
    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    // One char per byte: every char above is already in 0..255.
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}
