"use client";
import { LiveShaderArt } from "./LiveShaderScenes";
import { Garment, Portrait, looks } from "./Couture";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SignInButton, useAuth } from "@clerk/nextjs";
import type { ChromeCopy } from "@/lib/i18n/types";
import type { StudioCopy } from "@/lib/i18n/studio";
import type { SiteLocale } from "@/lib/localeDetect";
import { marketDestination } from "@/lib/studioRoutes";
import { marketplaceDescription, styles } from "@/lib/i18n/marketplace";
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
  includedWithPlan?: boolean;
  entitled?: boolean;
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
const kinds = ["all", "theme", "pet", "outfit", "bundle"] as const;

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

function PackVisualPreview({ item, t: copy }: { item: MarketplaceItem; t: StudioCopy }) {
  if (item.kind === "theme") {
    const scene = item.preview?.scene;
    const live = scene && {
      preset: scene.preset, edition: scene.edition, bgTop: scene.top, bgBottom: scene.bottom,
      glowA: item.previewAccent, glowB: scene.top, particleColor: "#ffffff",
    };
    const t = { base: item.previewGradient, line: "#ffffff33", glassBg: "#101727cc",
      text: "#fff", fil: item.previewAccent, onFil: "#101727", mut: "#e0ebff" };
    return (
      <div
        className="relative flex h-36 w-full gap-2 overflow-hidden rounded-xl p-3"
        style={{ background: live ? `linear-gradient(135deg, ${live.bgTop} 0%, ${live.bgBottom} 100%)` : t.base, border: `1px solid ${t.line}` }}
      >
        {live && <LiveShaderArt spec={live} mini className="absolute inset-0" />}
        <div className="relative mt-auto w-28 rounded-xl p-3 shadow-lg" style={{background:t.glassBg,color:t.text}}>
          <span className="rounded-md px-2 py-1 text-[10px] font-semibold" style={{background:t.fil,color:t.onFil}}>{copy.focus}</span>
          <strong className="block text-xl tracking-tight">25:00</strong>
          <div className="flex h-5 items-end gap-1">{[25,60,45,90,70,40,85].map((v,i)=><i key={i} className="flex-1 rounded-sm" style={{height:v+'%',background:i===3?t.fil:t.mut}}/>)}</div>
        </div>
      </div>
    );
  }

  if (item.kind === "pet" && item.preview?.petId) {
    const look = looks[item.preview.petId];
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

  if (item.kind === "outfit" && item.preview?.garments) {
    return (
      <div
        className="relative flex h-36 w-full items-center justify-center gap-4 overflow-hidden rounded-xl px-4"
        style={{ background: item.previewGradient }}
      >
        <div className="absolute inset-0 bg-black/20" />
        {item.preview.garments.map((h) => (
          <div
            key={h.name}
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
          {copy.bundles}
        </span>
        <span className="font-mono text-xs text-white/90">{item.includesSkuIds?.length ?? 0}</span>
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

type Props = {
  backdrop?: React.ReactNode;
  previews: readonly MarketplaceItem[];
  locale: SiteLocale;
  nav: ChromeCopy["nav"];
  t: StudioCopy;
};

export function MarketplaceClient(props: Props) {
  const { userId, isLoaded } = useAuth();
  // Session changes discard ownership, pending orders and old notices.
  return <Collection key={userId || "guest"} {...props} ready={isLoaded} signedIn={!!userId} />;
}

function Collection({ backdrop, previews, locale, nav, t, ready, signedIn }: Props & { ready: boolean; signedIn: boolean }) {
  const [initialized, setInitialized] = useState(false);
  const [library, setLibrary] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [style, setStyle] = useState("");
  const labels = { all: t.all, pet: t.pets, theme: t.themes, outfit: t.outfits, bundle: t.bundles };
  const [data, setData] = useState<CatalogResponse | null>(null);
  const [filter, setFilter] = useState<"all" | MarketplaceKind>("all");

  const [limit, setLimit] = useState(PAGE_SIZE);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");
  const [pending,setPending] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [unavailable,setUnavailable]=useState(false)
  useEffect(() => {
    if (ready) return;
    const delay = window.setTimeout(() => setUnavailable(true), 10000);
    return () => window.clearTimeout(delay);
  }, [ready]);
  const loadCatalog = useCallback(async () => {
    try {
      const r=await fetch('/api/marketplace/catalog',{cache:'no-store',signal:AbortSignal.timeout(9000)})
      if(!r.ok) throw new Error('Catalog unavailable')
      const json=await r.json() as CatalogResponse
      if (json?.signedIn !== signedIn || !Array.isArray(json?.items) || !json.items.length || !Array.isArray(json.ownedIds)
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
  },[signedIn])
  useEffect(()=>{
    const sp=new URLSearchParams(window.location.search)
    const kind=sp.get('kind')
    const item = (sp.get("item") || sp.get("q"))?.trim();
    const category = sp.get("category");
    const view = sp.get("view");
    void Promise.resolve().then(()=>{
      setInitialized(true);
      if(item) setQuery(item.slice(0,100))
      if(view === "library" && signedIn) setLibrary(true);
      if(sp.get("free") === "1") setFreeOnly(true);
      if(category && styles.includes(category)) setStyle(category);
      if(kind==='theme'||kind==='pet'||kind==='outfit'||kind==='bundle')setFilter(kind)
    });
  },[signedIn]);
  useEffect(() => {
    if (ready) void Promise.resolve().then(loadCatalog);
  }, [ready, loadCatalog]);

  const matches = useCallback((it: MarketplaceItem, free: boolean) => {
      if (filter !== "all" && it.kind !== filter) return false;
      if (freeOnly && !free) return false;
      if (style && !it.tags.includes(style)) return false;
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return (
        it.id.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.subtitle.toLowerCase().includes(q) ||
        marketplaceDescription(it, locale, t.genres).toLowerCase().includes(q) ||
        it.tags.some(tag => tag.toLowerCase().includes(q)) ||
        styles.some((genre, i) => it.tags.includes(genre) && t.genres.split(",")[i]?.toLowerCase().includes(q))
      );
  }, [filter, freeOnly, style, query, t.genres, locale]);

  const items = useMemo(() => data?.items.filter(it => (!library || it.owned || it.includedWithPlan) && matches(it, it.pricing.isFree)) ?? [], [data, matches, library]);
  const samples = data || library ? [] : previews.filter(it => matches(it, it.priceInr === 0));
  const visible = data ? items : samples;
  const owned = data?.items.filter(it => it.owned || it.includedWithPlan).length ?? 0;
  const reset = () => {
    setFilter("all"); setQuery(""); setFreeOnly(false); setStyle(""); setLimit(PAGE_SIZE);
  };

  const startAcquire = async (item: CatalogItem) => {
    setNotice(null);
    if (!data?.signedIn) {
      setNotice({ kind: "err", text: t.guest });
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
          text: t.confirmed + " · " + item.name,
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
          description: `${item.name}`,
          image: `${window.location.origin}/icon.png`,
          theme: { color: "#f0a24f", backdrop_color: "#0b0908" },
          modal: { ondismiss: () => reject(new Error("")), confirm_close: true },
          handler: resolve,
        });
        rz.open();
      });
      setPending(old=>Array.from(new Set([...old,item.id])));
      setNotice({kind:'ok',text:t.pending});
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
        setNotice({kind:'err',text:t.pending});
        return;
      }
      setPending(old=>old.filter(id=>id!==item.id));
      setNotice({
        kind: "ok",
        text: t.confirmed + " · " + item.name,
      });
    } catch (err) {
      const msg = (err as Error).message;
      if (msg) setNotice({ kind: "err", text: t.error });
    } finally {
      setBusyId("");
    }
  };

  const destination = useMemo(() => {
    const selection = new URLSearchParams();
    if (library) selection.set("view", "library");
    if (filter !== "all") selection.set("kind", filter);
    if (query) selection.set("q", query);
    if (freeOnly) selection.set("free", "1");
    if (style) selection.set("category", style);
    return marketDestination(locale, selection);
  }, [locale, library, filter, query, freeOnly, style]);

  useEffect(() => {
    if (!initialized || !ready) return;
    const current = new URL(window.location.href);
    if (Array.from(current.searchParams.keys()).some(key => key.startsWith("__clerk"))) return;
    const next = destination + current.hash;
    if (current.pathname + current.search + current.hash !== next) {
      window.history.replaceState(null, "", next);
    }
  }, [destination, initialized, ready]);

  function login(item?: MarketplaceItem) {
    const target = item ? marketDestination(locale, new URLSearchParams({item:item.id})) : destination;
    return <SignInButton forceRedirectUrl={target} signUpForceRedirectUrl={target}>
      <button type="button" className="mk-action">{nav.signIn}</button>
    </SignInButton>;
  }

  return <>
    <header className="mk-horizon vista-frame">
      {backdrop}
      <div className="dk-width mk-mast">
      <div>
        <p className="dk-tag">KALKI / {nav.marketplace}</p>
        <h1>{library ? t.library : t.collection}</h1>
        <p>{signedIn ? t.marketIntro : t.guest}</p>
      </div>
      <div className="mk-access">
        {signedIn ? <>
          {data && <span>{data.plan.toUpperCase()}</span>}
          <button className="mk-summary" onClick={() => {setLibrary(!library); reset();}}>
            <strong>{library ? (data?.items.length ?? previews.length) : (data ? owned : "…")}</strong>
            <span>{library ? nav.marketplace : t.library} →</span>
          </button>
        </> : login()}
      </div>
      </div>
    </header>
    <div className="dk-width">
    <div className="mk-switch">
      <button aria-pressed={!library} onClick={() => {setLibrary(false); reset();}}>{nav.marketplace} <small>{data?.items.length ?? previews.length}</small></button>
      {signedIn && <button aria-pressed={library} onClick={() => {setLibrary(true); reset();}}>{t.library} <small>{data ? owned : "…"}</small></button>}
      <Link href="/themes">{t.palette} ↗</Link>
    </div>
    <div className="mk-controls">
      <div className="mk-kinds">
        {kinds.map(k => <button key={k} aria-pressed={filter === k} onClick={() => {setFilter(k);setLimit(PAGE_SIZE);}}>{labels[k]}</button>)}
        <button aria-pressed={freeOnly} onClick={() => {setFreeOnly(!freeOnly);setLimit(PAGE_SIZE);}}>{t.free}</button>
      </div>
      <div className="mk-search">
        <input type="search" maxLength={100} value={query} onChange={e => {setQuery(e.target.value);setLimit(PAGE_SIZE);}} aria-label={t.search} placeholder={t.search}/>
        <select aria-label={t.styles} value={style} onChange={e => {setStyle(e.target.value);setLimit(PAGE_SIZE);}}>
          <option value="">{t.styles}</option>
          {styles.map((name, i) => <option key={name} value={name}>{t.genres.split(",")[i]}</option>)}
        </select>
        {(query || style || freeOnly || filter !== "all") && <button onClick={reset}>{t.clear}</button>}
      </div>
    </div>
    {notice && <p className="mk-status" role="status">{notice.text}</p>}
    {initialized && !data && <div className="mk-status" role="status">{unavailable ? t.unavailable : t.loading}
      {unavailable && <button onClick={() => ready ? void loadCatalog() : window.location.reload()}>{t.retry}</button>}</div>}
    {(data || !library) && !visible.length && <div className="mk-empty">
      <p>{library && !owned ? t.noItems : t.empty}</p>
      <button className="mk-action" onClick={() => {reset();if(library && !owned){setLibrary(false);setFreeOnly(true);}}}>{library && !owned ? t.free : t.clear}</button>
    </div>}
    <div className="mk-grid">
      {visible.slice(0, limit).map(item => {
        const offer = "pricing" in item ? item as CatalogItem : undefined;
        const free = offer?.pricing.isFree;
        const busy = busyId === item.id;
        const waiting = pending.includes(item.id);
        const direct = offer?.owned || offer?.includedWithPlan || (free && item.kind === "theme");
        const price = offer ? moneyLabel(offer.pricing.finalAmount,offer.pricing.currency) : "";
        return <article key={item.id} className="kl-market-card">
          <PackVisualPreview item={item} t={t}/>
          <div className="mk-details">
            <div className="mk-kind">{labels[item.kind]}
              {offer?.owned ? <span>✓ {t.owned}</span> : offer?.includedWithPlan ? <span>★ {t.ultraIncluded}</span> : null}
            </div>
            <h2>{item.name}</h2>
            <p>{marketplaceDescription(item, locale, t.genres)}</p>
            {offer && <div className="mk-purchase">
              {!offer.owned && !offer.includedWithPlan && <div className="mk-price">
                <b>{free ? t.free : price}</b>
                {!free && <small>{t.once}</small>}
                {!free && offer.pricing.discountPercent > 0 && <small>{offer.pricing.discountPercent}% {t.discount}</small>}
              </div>}
              <div className="mk-buttons">
                {direct && <>
                  <a className="mk-action" href={offer.installUri}>{t.install}</a>
                  <a download href={offer.downloadUrl} aria-label={item.name + " JSON"}>JSON ↓</a>
                </>}
                {!offer.owned && !offer.includedWithPlan && (waiting ?
                  <button disabled={!!busyId} onClick={async () => {
                    const up = await loadCatalog();
                    if (up?.ownedIds.includes(item.id)) {
                      setPending(old => old.filter(id => id !== item.id));
                      setNotice({kind:"ok",text:t.confirmed});
                    } else setNotice({kind:"err",text:t.pending});
                  }}>{t.retry}</button>
                : signedIn ?
                  <button className={direct ? "" : "mk-action"} disabled={!!busyId || (!free && !data?.paymentsConfigured)}
                    onClick={() => void startAcquire(offer)}>
                    {busy ? "…" : free ? t.claim : !data?.paymentsConfigured ? t.checkout : t.unlock}
                  </button>
                : !direct && login(item))}
              </div>
            </div>}
          </div>
        </article>;
      })}
    </div>
    {visible.length > limit && <button className="mk-more" onClick={() => setLimit(v => v + PAGE_SIZE)}>{t.more} · {limit} / {visible.length}</button>}
  </div>
  </>;
}
