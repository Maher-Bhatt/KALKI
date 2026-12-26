import { SITE } from "./site.ts";

export const escEmailHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const editions = {
  welcome: ["Getting started", "launch", "#ffd489", "#fff4dc"],
  lapsed_feedback: ["Your feedback", "summit", "#b4dcff", "#eff8ff"],
  receipt: ["Payment receipt", "crossing", "#ffc17d", "#fff2df"],
  cancelled: ["Subscription", "summit", "#a7dcff", "#e9f5ff"],
  purchase: ["Marketplace receipt", "arcade", "#ffbbcb", "#ffedf5"],
  refund: ["Refund", "midnight", "#c8c4ff", "#f0edff"],
  founders: ["Founders Circle", "launch", "#ffd786", "#fff4dc"],
  gift: ["A gift for you", "afterglow", "#ffb0a2", "#ffece8"],
  store_review: ["Community", "lookout", "#93e4d1", "#e6f9f3"],
  release_news: ["Release notes", "launch", "#ffba78", "#fff0e2"],
  offer_winback: ["Your desktop", "afterglow", "#ffb5a7", "#fff0ee"],
  marketplace_drop: ["Marketplace", "arcade", "#ffb7de", "#ffedf7"],
  custom: ["From KALKI", "crossing", "#ffbf78", "#fff4e5"],
} as const;
type Edition = keyof typeof editions;
type Details = Array<[string, string | undefined]>;

function releaseEdition(version: string) {
  const scenes = ["launch", "afterglow", "summit", "arcade", "crossing", "midnight", "lookout"];
  const colors = ["#ffcf76", "#ffabb2", "#8be9de", "#b7bcff", "#ade5ff", "#fcaee4", "#cbf389", "#ffc29b"];
  const seed = version.split(".").reduce((n, part) => n * 101 + Number(part), 0);
  return ["Update / " + version, scenes[seed % scenes.length], colors[seed % colors.length], "#eef1ff"];
}

function plain(html: string) {
  return html.replace(/<a href="([^"]+)"[^>]*>(.*?)<\/a>/gi, "$2 ($1)")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

export function emailLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

// Only server-authored markup is accepted for paragraphs and the compliance footer.
export function emailLayout(
  title: string,
  paragraphs: string[],
  cta?: { label: string; url: string },
  footerHtml?: string,
  edition: Edition = "custom",
  details: Details = [],
) {
  const esc = escEmailHtml;
  const version = edition === "release_news" && title.match(/^KALKI (\d+\.\d+\.\d+) is here$/)?.[1];
  const [section, scene, accent, tint] = version ? releaseEdition(version) : editions[edition];
  const url = cta && emailLink(cta.url);
  const footer = footerHtml || "You received this account update because you use KALKI.";
  const rows = details.filter(([, value]) => value);
  const summary = rows.length ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="${tint}" style="margin:0 0 22px;border-radius:12px;padding:10px 16px;table-layout:fixed">
    ${rows.map(([label,value]) => `<tr><td width="38%" style="padding:6px 0;font-size:14px;color:#4a4c60">${esc(label)}</td><td align="right" style="padding:6px 0;font-size:16px;font-weight:700;word-break:break-word">${esc(value!)}</td></tr>`).join("")}</table>` : "";
  const intro = plain(paragraphs.find(p => p.length > 24) || title).replace(/\s+/g, " ").slice(0, 115);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<style>@media(max-width:520px){.pad{padding:22px 19px!important}.outer{padding:0!important}.headline{font-size:26px!important}.action{display:block!important;text-align:center}}</style></head>
<body style="margin:0;background:#e9edf4;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(intro)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#e9edf4"><tr><td align="center" class="outer" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="600"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;border-radius:18px;overflow:hidden;table-layout:fixed;color:#15203a;font-family:Arial,Helvetica,sans-serif">
<tr><td bgcolor="#121934" style="padding:19px 26px;border-top:5px solid ${accent}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td style="font:bold 20px Courier New,monospace;letter-spacing:3px;color:#ffffff"><span style="color:${accent}">◆</span> KALKI</td>
<td align="right" style="font:bold 12px Courier New,monospace;letter-spacing:1px;text-transform:uppercase;color:${accent}">${section}</td></tr></table></td></tr>
<tr><td bgcolor="#121934"><img alt="" width="600" src="${SITE.url}/art/${scene}.png" style="display:block;border:0;width:100%;height:auto;max-width:600px;image-rendering:pixelated"></td></tr>
<tr><td class="pad" style="padding:30px 36px 34px;overflow-wrap:anywhere;word-wrap:break-word">
<h1 class="headline" style="margin:0 0 20px;font-size:31px;line-height:1.15;letter-spacing:-.8px;color:#121934">${esc(title)}</h1>
${summary}${paragraphs.map(p => `<p style="margin:0 0 15px;font-size:16px;line-height:1.6;color:#374258">${p}</p>`).join("")}
${cta && url ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px;max-width:100%"><tr><td bgcolor="${accent}" style="border-radius:9px;border-bottom:3px solid #15203a;mso-padding-alt:15px 24px"><a class="action" href="${esc(url)}" style="display:inline-block;padding:15px 24px;font-weight:bold;font-size:16px;text-decoration:none;color:#10172d">${esc(cta.label)} &nbsp;→</a></td></tr></table>` : ""}
</td></tr>
<tr><td bgcolor="${tint}" class="pad" style="padding:22px 36px;font-size:13px;line-height:1.6;color:#444b61;overflow-wrap:anywhere">
<a href="${SITE.url}/support" style="font-weight:bold;color:#1b365c">Get help</a> &nbsp; · &nbsp; <a href="${SITE.url}/account" style="font-weight:bold;color:#1b365c">My account</a><br>
<div style="margin-top:9px">${footer}</div></td></tr></table>
<!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  const text = [title, ...rows.map(([k,v]) => k + " – " + v), ...paragraphs.map(plain),
    ...(cta && url ? [cta.label + " – " + url] : []), "Support – " + SITE.url + "/support", plain(footer)].join("\n\n");
  return { html, text };
}
