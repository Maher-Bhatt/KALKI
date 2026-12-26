"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CHECKOUT_TIMEOUT_MS } from "@/lib/orderExpiry";
import { filterOrders, type StoreOrderState } from "@/lib/adminPolicy";
import { EmailReceiptButton } from "./EmailReceiptButton";

const labels = {all:"All", paid:"Paid", pending:"Pending", cancelled:"Cancelled", refunded:"Refunded", free:"Free claims", failed:"Failed"};
type Row = {
  createdAt: number; ref: string; sku: string; name: string; contact: string; date: string; amount: string; state: StoreOrderState;
};

export function OrderTable({ rows }: { rows: Row[] }) {
  const [status, setStatus] = useState<keyof typeof labels>("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(20);
  const router = useRouter();
  useEffect(() => {
    const deadlines = rows.filter(r => r.state === "pending" && r.createdAt > 0)
      .map(row => row.createdAt + CHECKOUT_TIMEOUT_MS);
    if (!deadlines.length) return;
    const check = () => { if (!document.hidden) router.refresh(); };
    // Retry unconfirmed payments at a bounded rate, even if a refresh fails.
    const delay = Math.max(60_000, Math.min(...deadlines) - Date.now());
    let retry: number | undefined;
    const timer = window.setTimeout(() => {
      check();
      retry = window.setInterval(check, 5 * 60_000);
    }, delay);
    return () => { window.clearTimeout(timer); window.clearInterval(retry); };
  }, [rows, router]);
  const results = filterOrders(rows, status, search);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Order status">
        {(Object.keys(labels) as (keyof typeof labels)[]).map(key => <button key={key} type="button"
          aria-pressed={status === key} onClick={() => {setStatus(key); setLimit(20);}}
          className="cursor-pointer rounded-lg border border-white/15 px-3 py-2 text-sm text-neutral-300 aria-pressed:bg-amber-100 aria-pressed:text-black">
          {labels[key]} {key === "all" ? rows.length : rows.filter(r => r.state === key).length}
        </button>)}
      </div>
      <input type="search" aria-label="Search store orders" placeholder="Order, customer, pack or SKU"
        className="w-64 max-w-full rounded-lg border border-white/20 bg-black/30 px-3 py-2 text-sm text-white"
        value={search} onChange={e => {setSearch(e.target.value);setLimit(20);}}/>
    </div>
    <p role="status" className="text-sm text-neutral-400">{results.length} matching orders</p>
    <div className="overflow-auto rounded-xl border border-white/10">
      <table className="w-full min-w-[780px] text-left text-sm text-neutral-200">
        <thead className="bg-white/5 text-neutral-300"><tr>
          {["Date","Pack and order","Customer","Status","Amount","Receipt"].map(label => <th className="p-3" key={label} scope="col">{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-white/10">
          {results.slice(0,limit).map(r => <tr key={r.ref} className="hover:bg-white/5">
            <td className="p-3">{r.date}</td>
            <td className="p-3">{r.name}<span className="block font-mono text-xs text-neutral-400">{r.ref}</span></td>
            <td className="max-w-64 p-3 break-words">{r.contact}</td>
            <td className={"p-3 " + (r.state === "pending" ? "text-amber-200" : "")}>{labels[r.state]}</td>
            <td className="p-3 tabular-nums">{r.amount}</td>
            <td className="p-3">{r.state === "paid" ? <div className="flex items-center gap-3">
              <Link href={"/admin/payments/" + encodeURIComponent(r.ref)} className="text-amber-200 hover:underline">View</Link>
              <a href={"/api/admin/receipts/" + encodeURIComponent(r.ref) + "/pdf"} aria-label={"PDF " + r.ref}>PDF</a>
              <EmailReceiptButton receiptId={r.ref} compact />
            </div> : "—"}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    {results.length > limit && <button type="button" className="rounded-lg border border-white/20 px-4 py-2" onClick={() => setLimit(v => v+20)}>Show more orders</button>}
  </>;
}
