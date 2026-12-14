"use client";
import { LiveShaderArt } from "./LiveShaderScenes";
import { Garment, Portrait, looks } from "./Couture";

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

const PAGE_SIZE = 12;
const KIND_TABS: Array<{ id: "all" | MarketplaceKind; label: string }> = [
  { id: "all", label: "All Packs" },
  { id: "theme", label: "Live Themes" },
  { id: "pet", label: "Desktop Pets" },
  { id: "outfit", label: "Outfits" },
  { id: "bundle", label: "Bundles" },
];

const CATEGORY_TABS = [
  { id: "all", label: "All Genres" },
  { id: "free", label: "Starter Free" },
  { id: "Pokemon-Style", label: "Pokémon-Style" },
  { id: "Superhero HUD", label: "Superhero HUD" },
  { id: "Gaming", label: "Gaming & Esports" },
  { id: "Sci-Fi & Cyber", label: "Sci-Fi & Cyber" },
  { id: "Anime & Nature", label: "Anime & Nature" },
  { id: "Minimal Light", label: "Minimal Light" },
] as const;

const KIND_LABEL: Record<MarketplaceKind, string> = {
  theme: "Live Theme Pack",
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

function PackVisualPreview({ item }: { item: MarketplaceItem }) {
  if (item.kind === "theme" && item.themeTokens) {
    const t = item.themeTokens;
    const live = item.liveSpec;
    return (
      <div
        className="relative flex h-36 w-full gap-2 overflow-hidden rounded-xl p-3"
        style={{ background: live ? `linear-gradient(135deg, ${live.bgTop} 0%, ${live.bgBottom} 100%)` : t.base, border: `1px solid ${t.line}` }}
      >
        {live && <LiveShaderArt spec={live} mini className="absolute inset-0" />}
        <div className="relative mt-auto w-28 rounded-xl p-3 shadow-lg" style={{background:t.glassBg,color:t.text}}>
          <span className="rounded-md px-2 py-1 text-[10px] font-semibold" style={{background:t.fil,color:t.onFil}}>Focus</span>
          <strong className="block text-xl tracking-tight">25:00</strong>
          <div className="flex h-5 items-end gap-1">{[25,60,45,90,70,40,85].map((v,i)=><i key={i} className="flex-1 rounded-sm" style={{height:v+'%',background:i===3?t.fil:t.mut}}/>)}</div>
        </div>
      </div>
    );
  }

  if (item.kind === "pet" && item.petSpec) {
    const p = item.petSpec;
    const look = looks[p.id];
    if (!look) return null;
    return (
      <div className="relative flex h-48 items-center justify-center overflow-hidden rounded-xl"
        style={{background: 'radial-gradient(ellipse at 45% 36%, '+look[3]+', #11101a)'}}>
        <svg viewBox="0 0 200 200" className="h-full" aria-hidden="true">
          <ellipse cx="100" cy="187" rx="42" ry="6" fill="#090713" opacity=".35"/>
          {[88,112].map(x=><g key={x}><rect x={x-8} y="151" width="16" height="34" rx="6" fill={look[6]}/><rect x={x-12} y="175" width="24" height="12" rx="6" fill={look[4]} stroke="#18162c" strokeWidth="3"/></g>)}
          <Garment look={look}/>
          {[64,136].map(x=><g key={x} stroke="#18162c" strokeWidth="3"><rect x={x-8} y="118" width="16" height="32" rx="8" fill={look[3]}/><circle cx={x} cy="152" r="7" fill={look[5]}/></g>)}
          <Portrait look={look} goggles={false}/>
          {[83,117].map(x=><g key={x}><ellipse cx={x} cy="86" rx="6" ry="9" fill="#18162c"/><circle cx={x-1} cy="82" r="2" fill="white"/></g>)}
          <path d="M94 100Q100 106 106 100" fill="none" stroke="#18162c" strokeWidth="3" strokeLinecap="round"/>
        </svg>
        <span className="absolute bottom-2 left-2 rounded-lg bg-black/70 px-2 py-1 text-xs text-white">{look[0]}</span>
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

export function MarketplaceClient({ previews }: { previews: readonly MarketplaceItem[] }) {
  const [data, setData] = useState<CatalogResponse | null>(null);
  const [filter, setFilter] = useState<"all" | MarketplaceKind>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");
  const [pending,setPending] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [unavailable,setUnavailable]=useState(false)
  const loadCatalog = useCallback(async () => {
    try {
      const r=await fetch('/api/marketplace/catalog',{cache:'no-store',signal:AbortSignal.timeout(9000)})
      if(!r.ok) throw new Error('Catalog unavailable')
      const json=await r.json() as CatalogResponse
      if (!Array.isArray(json?.items) || !json.items.length || !Array.isArray(json.ownedIds)
        || json.items.some(i => !i?.id || !Array.isArray(i.tags) || typeof i.name !== "string"
          || typeof i.subtitle !== "string" || !Number.isFinite(i.pricing?.finalAmount)
          || !["INR", "USD"].includes(i.pricing.currency) || typeof i.owned !== "boolean")) {
        throw new Error("Incomplete catalog");
      }
      setData(json)
      setUnavailable(false)
      return json
    } catch {
      setUnavailable(true)
      setData(null)
    }
  },[])
  useEffect(()=>{
    const sp=new URLSearchParams(window.location.search)
    const kind=sp.get('kind')
    const item=sp.get('item')?.trim()
    void Promise.resolve().then(()=>{
      if(item) setQuery(item)
      if(kind==='theme'||kind==='pet'||kind==='outfit'||kind==='bundle')setFilter(kind)
    }).then(loadCatalog)
  },[loadCatalog])

  const matches = useCallback((it: MarketplaceItem, free: boolean) => {
      if (filter !== "all" && it.kind !== filter) return false;
      if (categoryFilter === "free" && !free) return false;
      if (categoryFilter !== "all" && categoryFilter !== "free" && !it.tags.includes(categoryFilter)) return false;
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return (
        it.id.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        it.tags.some((t) => t.toLowerCase().includes(q))
      );
  }, [filter, categoryFilter, query]);

  const items = useMemo(() => data?.items.filter(it => matches(it, it.pricing.isFree)) ?? [], [data, matches]);
  const samples = data ? [] : previews.filter(it => matches(it, it.priceInr === 0));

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
      const payment = await new Promise<RazorpayOrderResponse>((resolve, reject) => {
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
          handler: resolve,
        });
        rz.open();
      });
      setPending(old=>Array.from(new Set([...old,item.id])));
      setNotice({kind:'ok',text:'Checking your payment. Please don’t pay again.'});
      for (const delay of [0,1200,3000]) {
        if (delay) await new Promise(r=>setTimeout(r,delay));
        const result = await fetch('/api/marketplace/verify',{
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({...payment,itemId:item.id}),signal:AbortSignal.timeout(10000)
        }).catch(()=>null);
        if (result && result.status!==202) break;
      }
      const confirmed=await loadCatalog();
      if (!confirmed?.ownedIds.includes(item.id)) {
        setNotice({kind:'err',text:'Payment pending. Refresh ownership before taking any further action.'});
        return;
      }
      setPending(old=>old.filter(id=>id!==item.id));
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
      <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {KIND_TABS.map((tab) => {
              const count = tab.id === "all" ? (data?.items.length ?? 0) : (data?.items.filter((i) => i.kind === tab.id).length ?? 0);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { setFilter(tab.id); setLimit(PAGE_SIZE); }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    filter === tab.id
                      ? "bg-sun text-[#1a0f04] shadow-[0_0_20px_-6px_rgba(240,162,79,0.75)]"
                      : "border border-white/[0.09] bg-white/[0.03] text-neutral-300 hover:border-white/20 hover:text-white"
                  }`}
                >
                  {tab.label}{data ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setLimit(PAGE_SIZE); }}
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

        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-3">
          {CATEGORY_TABS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => { setCategoryFilter(cat.id); setLimit(PAGE_SIZE); }}
              className={`rounded-lg px-2.5 py-1 text-[11px] transition ${
                categoryFilter === cat.id
                  ? "bg-white/[0.14] font-semibold text-white"
                  : "text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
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

      {unavailable && (
        <div role="status" className="rounded-xl border border-white/15 p-6">
          <p>We couldn’t load prices or ownership. Your installed themes are still available in KALKI.</p>
          <button type="button" className="mt-4 rounded-lg bg-sun px-4 py-2 font-semibold text-black" onClick={()=>void loadCatalog()}>Retry catalog</button>
        </div>
      )}
      {!data ? (
        <>
          {!unavailable && <p role="status" className="text-sm text-neutral-300">Previewing packs while prices and ownership load…</p>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {samples.slice(0, limit).map(item => (
              <figure key={item.id} className="kl-market-card min-w-0 rounded-xl border border-white/10 p-3">
                <PackVisualPreview item={item} />
                <figcaption className="mt-3 text-sm">{item.name}</figcaption>
              </figure>
            ))}
          </div>
          {!samples.length && <p>No previews match your filters.</p>}
        </>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-10 text-center text-sm text-neutral-400">
          No marketplace packs matched your search filter.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.slice(0, limit).map((item) => {
            const busy = busyId === item.id;
            const free = item.pricing.isFree;
            const outfit = item.petSpec ? looks[item.petSpec.id] : undefined;
            return (
              <article
                key={item.id}
                className="kl-market-card group flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#13100e]/90 p-4 transition hover:border-sun/35"
              >
                <div>
                  <PackVisualPreview item={item} />

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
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
                  <p className="text-xs text-neutral-400">{outfit ? outfit[0] : item.subtitle}</p>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-300/90">{outfit ? 'A '+outfit[1]+' look with '+({cap:'a fitted cap',beanie:'a knit beanie',bow:'a statement bow',bucket:'a bucket hat',phones:'over-ear headphones',halo:'a floating halo',visor:'a mirrored visor',beret:'a tilted beret'}[outfit[2]])+' and matching sneakers.' : item.description}</p>
                </div>

                <div className="mt-5 border-t border-white/[0.08] pt-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                      <div className="flex flex-wrap items-center gap-1.5">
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
                          title="Download JSON pack"
                        >
                          JSON
                        </a>
                      </div>
                    ) : pending.includes(item.id) ? (
                      <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={async()=>{
                        const updated=await loadCatalog();
                        if(updated?.ownedIds.includes(item.id)) setNotice({kind:'ok',text:'Purchase confirmed.'});
                      }}>Refresh ownership</button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(busyId) || !data.paymentsConfigured}
                        onClick={() => void startAcquire(item)}
                        className="kl-press rounded-xl bg-sun px-4 py-2 text-xs font-semibold text-[#1a0f04] shadow-[0_4px_16px_-6px_rgba(240,162,79,0.65)] hover:bg-sun-soft disabled:opacity-50"
                      >
                        {!data.paymentsConfigured ? "Checkout unavailable" : busy ? "Opening..." : `Unlock · ${moneyLabel(item.pricing.finalAmount, item.pricing.currency)}`}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {(data ? items : samples).length > limit && (
        <button type="button" className="mx-auto block rounded-xl border border-white/20 px-6 py-3 text-sm hover:bg-white/10"
          onClick={() => setLimit(count => count + PAGE_SIZE)}>
          Show more packs ({limit} of {(data ? items : samples).length})
        </button>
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
