"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { MarketplaceItem, MarketplaceKind } from "@/lib/marketplace";

interface CatalogItem extends MarketplaceItem {
  pricing: {
    currency: "INR" | "USD";
    baseAmount: number;
    finalAmount: number;
    discountPercent: number;
    smallestUnitAmount: number;
    isFree: boolean;
  };
  owned: boolean;
  installUri: string;
  downloadUrl: string;
}

interface CatalogResponse {
  signedIn: boolean;
  plan: "free" | "pro" | "ultra";
  currency: "INR" | "USD";
  paymentsConfigured: boolean;
  ownedIds: string[];
  items: CatalogItem[];
}

interface RazorpayOrderResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const KIND_TABS: Array<{ id: "all" | MarketplaceKind; label: string }> = [
  { id: "all", label: "All Packs" },
  { id: "theme", label: "Themes" },
  { id: "pet", label: "Desktop Pets" },
  { id: "outfit", label: "Outfits" },
  { id: "bundle", label: "Bundles" },
];

const KIND_LABEL: Record<MarketplaceKind, string> = {
  theme: "Theme Pack",
  pet: "Collectible Pet",
  outfit: "Outfit Kit",
  bundle: "Value Bundle",
};

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Razorpay Checkout."));
    document.head.appendChild(s);
  });
}

function moneyLabel(amount: number, currency: "INR" | "USD"): string {
  if (amount <= 0) return "Free";
  return currency === "INR" ? `₹${Math.round(amount)}` : `$${amount.toFixed(2)}`;
}

function PackVisualPreview({ item }: { item: CatalogItem }) {
  if (item.kind === "theme" && item.themeTokens) {
    const t = item.themeTokens;
    return (
      <div
        className="relative flex h-36 w-full gap-2 overflow-hidden rounded-xl p-3"
        style={{ background: t.base, border: `1px solid ${t.line}` }}
      >
        <div className="flex w-14 shrink-0 flex-col gap-1.5 rounded-lg p-2" style={{ background: t.raised, border: `1px solid ${t.line}` }}>
          <span className="h-2 rounded-full" style={{ background: t.fil }} />
          <span className="h-1.5 w-8 rounded-full opacity-40" style={{ background: t.text }} />
          <span className="h-1.5 w-6 rounded-full opacity-25" style={{ background: t.text }} />
          <span className="mt-auto h-1.5 w-7 rounded-full opacity-60" style={{ background: t.accent2 }} />
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center justify-between rounded-lg px-2.5 py-1.5" style={{ background: t.raised, border: `1px solid ${t.line}` }}>
            <span className="h-2 w-20 rounded-full opacity-75" style={{ background: t.text }} />
            <span className="size-2.5 rounded-full" style={{ background: t.accent2 }} />
          </div>
          <div className="flex flex-1 flex-col justify-between rounded-lg p-2.5" style={{ background: t.overlay, border: `1px solid ${t.line}` }}>
            <div className="space-y-1.5">
              <span className="block h-2 w-2/3 rounded-full opacity-65" style={{ background: t.text }} />
              <span className="block h-1.5 w-1/2 rounded-full opacity-40" style={{ background: t.mut }} />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-md px-2 py-0.5 text-[9px] font-semibold" style={{ background: t.fil, color: t.onFil }}>
                {item.themePolarity === "light" ? "Light Pack" : "Dark Pack"}
              </span>
              <span className="size-3 rounded-full" style={{ background: t.accent2 }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (item.kind === "pet" && item.petSpec) {
    const p = item.petSpec;
    return (
      <div
        className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-xl"
        style={{ background: item.previewGradient }}
      >
        <div className="absolute inset-0 bg-black/20" />
        <svg viewBox="0 0 120 120" className="relative z-10 h-28 w-28 drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]" aria-hidden="true">
          {p.earStyle === "shiba" && (
            <>
              <polygon points="28,44 38,16 52,36" fill={p.fur} stroke="#0e1017" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="92,44 82,16 68,36" fill={p.fur} stroke="#0e1017" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="33,39 39,23 47,36" fill={p.inner} />
              <polygon points="87,39 81,23 73,36" fill={p.inner} />
            </>
          )}
          {p.earStyle === "dragon" && (
            <>
              <path d="M36 36 L26 14 L46 28 Z" fill={p.crestColor || "#f59e0b"} stroke="#0e1017" strokeWidth="3" />
              <path d="M84 36 L94 14 L74 28 Z" fill={p.crestColor || "#f59e0b"} stroke="#0e1017" strokeWidth="3" />
            </>
          )}
          {p.earStyle === "leaf" && (
            <path d="M60 28 Q58 10 74 12 Q72 26 60 28 Z" fill={p.crestColor || "#9ef8c8"} stroke="#0e1017" strokeWidth="3" />
          )}
          {p.earStyle === "visor" && (
            <rect x="33" y="45" width="54" height="22" rx="9" fill="#0e1726" stroke={p.crestColor || "#62f3ff"} strokeWidth="2.5" />
          )}
          <rect x="26" y="28" width="68" height="58" rx="26" fill={p.fur} stroke="#0e1017" strokeWidth="4" />
          <ellipse cx="60" cy="70" rx="20" ry="12" fill={p.belly} />
          <circle cx="44" cy="54" r="5.2" fill={p.eye} />
          <circle cx="76" cy="54" r="5.2" fill={p.eye} />
          <path d="M52 68 Q60 74 68 68" stroke="#0e1017" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="60" cy="18" r="5" fill={p.crestColor || p.inner} stroke="#0e1017" strokeWidth="2.5" />
        </svg>
        <span className="absolute bottom-2.5 right-3 z-10 rounded-full bg-black/55 px-2.5 py-0.5 font-mono text-[10px] text-white/90">
          {p.name} Rig
        </span>
      </div>
    );
  }

  if (item.kind === "outfit" && item.outfitSpec) {
    return (
      <div
        className="relative flex h-36 w-full items-center justify-center gap-4 overflow-hidden rounded-xl px-4"
        style={{ background: item.previewGradient }}
      >
        <div className="absolute inset-0 bg-black/20" />
        {item.outfitSpec.hoodies.map((h) => (
          <div
            key={h.id}
            className="relative z-10 flex w-28 flex-col items-center rounded-xl border border-white/15 bg-black/45 p-2.5 backdrop-blur-sm"
          >
            <div className="mb-2 h-11 w-14 rounded-t-xl rounded-b-lg border-2 border-[#0e1017]" style={{ background: h.main }}>
              <div className="mx-auto mt-1 h-2 w-7 rounded-full" style={{ background: h.trim }} />
            </div>
            <span className="text-[11px] font-medium text-white">{h.name}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className="relative flex h-36 w-full flex-col justify-between overflow-hidden rounded-xl p-4"
      style={{ background: item.previewGradient }}
    >
      <div className="absolute inset-0 bg-black/30" />
      <div className="relative z-10 flex items-center justify-between">
        <span className="rounded-full border border-white/25 bg-black/45 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white">
          Collector Bundle
        </span>
        <span className="font-mono text-xs text-white/90">{item.includesSkuIds?.length ?? 0} packs</span>
      </div>
      <div className="relative z-10 flex flex-wrap gap-1.5">
        {(item.includesSkuIds ?? []).map((cid) => (
          <span key={cid} className="rounded-md border border-white/20 bg-black/55 px-2 py-0.5 font-mono text-[10px] text-neutral-100">
            {cid.replace(/^(pet|outfit|bundle)-/, "").replace(/-/g, " ")}
          </span>
        ))}
      </div>
    </div>
  );
}

export function MarketplaceClient() {
  const [data, setData] = useState<CatalogResponse | null>(null);
  const [filter, setFilter] = useState<"all" | MarketplaceKind>("all");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const r = await fetch("/api/marketplace/catalog", { cache: "no-store" });
      if (!r.ok) return;
      const json = (await r.json()) as CatalogResponse;
      setData(json);
    } catch {
      /* ignore transient fetch issues */
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/marketplace/catalog", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: CatalogResponse | null) => {
        if (alive && json) setData(json);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const items = useMemo(() => {
    const list = data?.items ?? [];
    return list.filter((it) => {
      if (filter !== "all" && it.kind !== filter) return false;
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return (
        it.name.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        it.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [data, filter, query]);

  const startAcquire = async (item: CatalogItem) => {
    setNotice(null);
    if (!data?.signedIn) {
      setNotice({ kind: "err", text: "Sign in first (top-right) so purchased packs attach permanently to your KALKI account." });
      return;
    }

    setBusyId(item.id);
    try {
      const res = await fetch("/api/marketplace/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        freeClaimed?: boolean;
        alreadyOwned?: boolean;
        orderId?: string;
        amountSmallest?: number;
        currency?: "INR" | "USD";
        keyId?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Could not process marketplace checkout.");
      }

      if (json.freeClaimed || json.alreadyOwned) {
        setNotice({
          kind: "ok",
          text: `${item.name} is now in your account library. Click "Install in KALKI" to apply it immediately.`,
        });
        await loadCatalog();
        return;
      }

      if (!json.orderId || !json.keyId) {
        throw new Error("Order details missing from server response.");
      }

      await loadRazorpayCheckoutScript();
      await new Promise<void>((resolve, reject) => {
        const rz = new window.Razorpay!({
          key: json.keyId,
          order_id: json.orderId,
          amount: json.amountSmallest,
          currency: json.currency,
          name: "KALKI Marketplace",
          description: `${item.name} · Permanent Account Unlock`,
          image: `${window.location.origin}/icon.png`,
          theme: { color: "#f0a24f", backdrop_color: "#0b0908" },
          modal: { ondismiss: () => reject(new Error("")), confirm_close: true },
          handler: async (rzRes: RazorpayOrderResponse) => {
            const vRes = await fetch("/api/marketplace/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ...rzRes, itemId: item.id }),
            });
            const vJson = (await vRes.json().catch(() => ({}))) as { ok?: boolean; error?: string };
            if (!vRes.ok && vRes.status !== 202) {
              reject(new Error(vJson.error || "Payment verification did not finish."));
              return;
            }
            resolve();
          },
        });
        rz.open();
      });

      setNotice({
        kind: "ok",
        text: `Unlocked ${item.name}! Click "Install in KALKI" below or refresh KALKI on Windows.`,
      });
      await loadCatalog();
    } catch (err) {
      const msg = (err as Error).message;
      if (msg) setNotice({ kind: "err", text: msg });
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {KIND_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                filter === tab.id
                  ? "bg-sun text-[#1a0f04] shadow-[0_0_20px_-6px_rgba(240,162,79,0.75)]"
                  : "border border-white/[0.09] bg-white/[0.03] text-neutral-300 hover:border-white/20 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search themes, pets, bundles..."
            aria-label="Search marketplace items"
            className="w-56 rounded-xl border border-white/[0.1] bg-black/30 px-3 py-1.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-sun/60 focus:outline-none"
          />
          {data && (
            <span className="rounded-full border border-white/[0.1] bg-white/[0.03] px-3 py-1 font-mono text-[11px] text-neutral-300">
              {data.plan === "ultra"
                ? "Ultra · 35% off active"
                : data.plan === "pro"
                  ? "Pro · 20% off active"
                  : "Free plan · Pro 20% / Ultra 35% off"}
            </span>
          )}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.kind === "ok"
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
              : "border-amber-500/35 bg-amber-500/10 text-amber-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {!data ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl border border-white/[0.06] bg-white/[0.02]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-10 text-center text-sm text-neutral-400">
          No marketplace packs matched your search filter.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const busy = busyId === item.id;
            const free = item.pricing.isFree;
            return (
              <article
                key={item.id}
                className="group flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#13100e]/90 p-4 transition hover:border-sun/35"
              >
                <div>
                  <PackVisualPreview item={item} />

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-sun-soft">
                      {KIND_LABEL[item.kind]}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.badge && (
                        <span className="rounded-full border border-white/[0.12] bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-neutral-200">
                          {item.badge}
                        </span>
                      )}
                      {item.owned && (
                        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300">
                          Owned
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-2 text-lg font-semibold text-white">{item.name}</h3>
                  <p className="text-xs text-neutral-400">{item.subtitle}</p>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-300/90">{item.description}</p>
                </div>

                <div className="mt-5 border-t border-white/[0.08] pt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-semibold text-white">
                          {moneyLabel(item.pricing.finalAmount, item.pricing.currency)}
                        </span>
                        {item.pricing.discountPercent > 0 && !free && (
                          <span className="text-xs text-neutral-500 line-through">
                            {moneyLabel(item.pricing.baseAmount, item.pricing.currency)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        {free
                          ? "Free lifetime unlock"
                          : item.pricing.discountPercent > 0
                            ? `${item.pricing.discountPercent}% member discount applied`
                            : "One-time purchase · yours forever"}
                      </p>
                    </div>

                    {item.owned || free ? (
                      <div className="flex items-center gap-1.5">
                        {!item.owned && data.signedIn && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void startAcquire(item)}
                            className="kl-press rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                          >
                            {busy ? "Claiming..." : "Claim Free"}
                          </button>
                        )}
                        <a
                          href={item.installUri}
                          className="kl-press rounded-xl bg-sun px-3.5 py-1.5 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft"
                        >
                          Install in KALKI
                        </a>
                        <a
                          href={item.downloadUrl}
                          download
                          className="rounded-xl border border-white/[0.12] px-2.5 py-1.5 text-xs text-neutral-300 hover:border-white/25 hover:text-white"
                          title="Download signed JSON pack"
                        >
                          JSON
                        </a>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void startAcquire(item)}
                        className="kl-press rounded-xl bg-sun px-4 py-2 text-xs font-semibold text-[#1a0f04] shadow-[0_4px_16px_-6px_rgba(240,162,79,0.65)] hover:bg-sun-soft disabled:opacity-50"
                      >
                        {busy ? "Opening..." : `Unlock · ${moneyLabel(item.pricing.finalAmount, item.pricing.currency)}`}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 text-xs text-neutral-400">
        <div>
          Owned packs stay unlocked permanently on your KALKI account even if your Pro or Ultra subscription changes. Looking for the 15 built-in palettes?{" "}
          <Link href="/themes" className="text-sun-soft underline-offset-4 hover:underline">
            Browse built-in Themes
          </Link>
          .
        </div>
        <Link href="/account" className="rounded-lg border border-white/[0.12] px-3 py-1.5 text-neutral-200 hover:border-sun/40 hover:text-white">
          View Owned Library →
        </Link>
      </div>
    </div>
  );
}
