"use client";

import { useState } from "react";

type Tab = "shield" | "music" | "receipt";

interface LinkPreset {
  id: string;
  label: string;
  url: string;
  verdict: "Danger" | "Caution" | "Unreachable" | "Safe";
  tone: "rose" | "amber" | "neutral" | "sage";
  signals: string[];
  summary: string;
}

const LINK_PRESETS: readonly LinkPreset[] = [
  {
    id: "homoglyph",
    label: "Lookalike bank / login",
    url: "https://rnicrosoft-support.example/verify",
    verdict: "Danger",
    tone: "rose",
    signals: [
      "Lookalike brand impersonation: “rn” mimics “m” in microsoft",
      "Suspicious login keywords (-support) not owned by microsoft.com",
      "Cross-origin credential form risk",
    ],
    summary: "Blocked before opening — classic character-swap phishing pattern.",
  },
  {
    id: "shortener",
    label: "Hidden short link",
    url: "https://bit.ly/free-nitro-win",
    verdict: "Caution",
    tone: "amber",
    signals: [
      "Shortener traced through redirects (up to 5 hops checked)",
      "Final destination domain registered via RDAP 2 days ago",
      "High-abuse disposable domain pattern",
    ],
    summary: "Shortened destination unmasked — newly registered domain flagged.",
  },
  {
    id: "unreachable",
    label: "Unreachable site",
    url: "https://offline-node.example/docs",
    verdict: "Unreachable",
    tone: "neutral",
    signals: [
      "DNS / TLS handshake did not answer cleanly",
      "Reported honestly as unreachable instead of falsely calling it malicious",
    ],
    summary: "KALKI reports unreachable hosts transparently without false alarms.",
  },
  {
    id: "safe",
    label: "Official domain",
    url: "https://www.getkalki.xyz/download",
    verdict: "Safe",
    tone: "sage",
    signals: [
      "HTTPS with valid certificate chain",
      "Domain matches brand without redirects or hidden @ credentials",
      "Established domain age verified",
    ],
    summary: "Safe to open — no lookalike, redirect or credential-harvest signals.",
  },
];

const MUSIC_COMMANDS = [
  {
    id: "spotify",
    say: "“Play late night lo-fi on Spotify”",
    app: "Spotify",
    route: "Spotify Desktop / API",
    notch: "Artwork + synced lyrics + EQ synced in top notch",
    accent: "#22c55e",
  },
  {
    id: "youtube",
    say: "“Play Kesariya on YouTube”",
    app: "YouTube",
    route: "YouTube video playback",
    notch: "Video peeks briefly; song keeps full notch card",
    accent: "#ff5a5f",
  },
  {
    id: "apple",
    say: "“Play instrumental focus on Apple Music”",
    app: "Apple Music",
    route: "Apple Music app (auto-fallback guard enabled)",
    notch: "Track progress + pet dances on beat in taskbar",
    accent: "#ff6fb5",
  },
] as const;

const TONE_BADGE: Record<LinkPreset["tone"], string> = {
  rose: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
  amber: "bg-amber-500/15 text-amber-200 ring-amber-500/30",
  neutral: "bg-white/[0.08] text-neutral-300 ring-white/15",
  sage: "bg-sage/15 text-sage ring-sage/30",
};

function inspectCustomUrl(raw: string): LinkPreset {
  const clean = raw.trim() || "https://www.getkalki.xyz";
  const lower = clean.toLowerCase();
  const signals: string[] = [];

  if (lower.startsWith("http://")) signals.push("Unencrypted HTTP (no TLS encryption)");
  if (lower.includes("@")) signals.push("Contains “@” credential-masking URL trick");
  if (/https?:\/\/\d{1,3}(\.\d{1,3}){3}/.test(lower)) signals.push("Raw IP address instead of a named domain");
  if (lower.includes("xn--")) signals.push("Punycode / internationalized homoglyph domain");
  if (/(paypa1|g00gle|rnicrosoft|micros0ft|arnazon|sbi-kyc|hdfc-verify)/i.test(lower)) {
    signals.push("Brand lookalike or phishing keyword pattern detected");
  }
  if (/(bit\.ly|tinyurl\.com|t\.co|cutt\.ly)/i.test(lower)) {
    signals.push("URL shortener — KALKI follows up to 5 redirect hops before opening");
  }

  if (signals.length >= 2 || signals.some((s) => s.includes("lookalike") || s.includes("@") || s.includes("Punycode"))) {
    return {
      id: "custom",
      label: "Custom URL",
      url: clean,
      verdict: "Danger",
      tone: "rose",
      signals,
      summary: "High-risk phishing signals matched — Shield warns before you open it.",
    };
  }
  if (signals.length === 1) {
    return {
      id: "custom",
      label: "Custom URL",
      url: clean,
      verdict: "Caution",
      tone: "amber",
      signals,
      summary: "One caution signal found — KALKI inspects redirects and RDAP domain age.",
    };
  }
  return {
    id: "custom",
    label: "Custom URL",
    url: clean,
    verdict: "Safe",
    tone: "sage",
    signals: [
      "HTTPS scheme without raw IP, @ trick, or known homoglyph swaps",
      "Full desktop Shield also checks live RDAP domain age and page forms",
    ],
    summary: "No surface link tricks detected (run inside KALKI for live RDAP + form checks).",
  };
}

/** Interactive feature showcase for 2.4.1 capabilities: Shield LinkGuard, Music-by-app, and Pixel Billing/Onboarding. */
export function FeatureProofDemo() {
  const [tab, setTab] = useState<Tab>("shield");
  const [preset, setPreset] = useState<LinkPreset>(LINK_PRESETS[0]);
  const [customUrl, setCustomUrl] = useState("");
  const [musicId, setMusicId] = useState<(typeof MUSIC_COMMANDS)[number]["id"]>("spotify");

  const activeLink = customUrl.trim() ? inspectCustomUrl(customUrl) : preset;
  const activeMusic = MUSIC_COMMANDS.find((m) => m.id === musicId) ?? MUSIC_COMMANDS[0];

  return (
    <div className="kl-panel rounded-3xl p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.2em] text-sun">Interactive feature preview</p>
          <p className="mt-1 text-sm text-neutral-400">Try Shield link check, music routing and receipts right in your browser.</p>
        </div>
        <div role="tablist" aria-label="KALKI feature previews" className="flex flex-wrap gap-1.5 rounded-full border border-white/[0.08] bg-black/40 p-1">
          {([
            ["shield", "Shield LinkGuard"],
            ["music", "Music by app"],
            ["receipt", "Startup & receipts"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`kl-press rounded-full px-3.5 py-1.5 text-[12.5px] font-medium ${
                tab === id ? "bg-sun text-[#1a0f04]" : "text-neutral-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "shield" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-neutral-500">Pick a sample link or type one</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {LINK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setCustomUrl("");
                    setPreset(p);
                  }}
                  className={`kl-press rounded-xl border px-3 py-2 text-left text-[12.5px] ${
                    !customUrl.trim() && preset.id === p.id
                      ? "border-sun/45 bg-sun/10 text-sun-soft"
                      : "border-white/[0.08] bg-white/[0.02] text-neutral-300 hover:border-white/25"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <label className="mt-4 block text-xs text-neutral-500">
              Test a custom link pattern
              <input
                type="text"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="e.g. https://paypa1-login.example or http://192.168.1.5"
                className="mt-1.5 w-full rounded-xl border border-white/[0.1] bg-black/50 px-3.5 py-2.5 font-mono text-[12.5px] text-neutral-200 placeholder:text-neutral-600 focus:border-sun/50 focus:outline-none"
              />
            </label>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-black/45 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="truncate font-mono text-xs text-neutral-400">{activeLink.url}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] ring-1 ring-inset ${TONE_BADGE[activeLink.tone]}`}>
                {activeLink.verdict}
              </span>
            </div>
            <p className="mt-3 text-sm font-medium text-neutral-100">{activeLink.summary}</p>
            <ul className="mt-4 space-y-2 border-t border-white/[0.06] pt-3 text-[13px] text-neutral-400">
              {activeLink.signals.map((sig) => (
                <li key={sig} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-sun" />
                  <span>{sig}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === "music" && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-2.5">
            {MUSIC_COMMANDS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMusicId(m.id)}
                className={`kl-press flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left ${
                  musicId === m.id ? "border-sun/45 bg-sun/10 text-white" : "border-white/[0.08] bg-white/[0.02] text-neutral-300 hover:border-white/25"
                }`}
              >
                <span className="text-sm font-medium">{m.say}</span>
                <span className="rounded-full bg-white/[0.07] px-2.5 py-0.5 text-[11px] text-neutral-300">{m.app}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-black/50 p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-neutral-500">Routed target</span>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-white">
                <span className="size-2 rounded-full" style={{ background: activeMusic.accent }} />
                {activeMusic.app}
              </span>
            </div>
            <p className="mt-4 text-lg font-semibold text-white">{activeMusic.route}</p>
            <p className="mt-2 text-sm text-neutral-400">{activeMusic.notch}</p>
          </div>
        </div>
      )}

      {tab === "receipt" && (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              tag: "Cold start & onboarding",
              title: "Queued setup while engine warms up",
              text: "If Windows Defender or a slower laptop holds the local engine for a few seconds on first launch, KALKI saves your name, voice and talk key and flushes setup automatically once ready.",
            },
            {
              tag: "Alerts popover",
              title: "Never clipped by frosted glass",
              text: "Sidebar alert popovers now portal cleanly to the top layer so unread messages and schedule warnings stay readable at any window size.",
            },
            {
              tag: "Billing & PDF receipts",
              title: "Pixel card & instant receipts",
              text: "Pro and Ultra accounts get stepped golden-hour billing cards, sequential KAL-YYYY-NNNNN numbers, and printable pixel PDF receipts on getkalki.xyz.",
            },
          ].map((card) => (
            <div key={card.title} className="rounded-2xl border border-white/[0.08] bg-black/45 p-5">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-sun">{card.tag}</p>
              <p className="mt-2 font-medium text-neutral-100">{card.title}</p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-neutral-400">{card.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
