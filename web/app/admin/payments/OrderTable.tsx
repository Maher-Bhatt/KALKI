"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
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
  const [refreshing, refresh] = useTransition();
  const nextDeadline = rows.reduce((earliest, row) =>
    row.state === "pending" && row.createdAt > 0 ? Math.min(earliest, row.createdAt + CHECKOUT_TIMEOUT_MS) : earliest,
    Infinity);
  useEffect(() => {
    if (!Number.isFinite(nextDeadline)) return;
    // Unchanged order lists must not restart a one-minute refresh loop.
    let due = Math.max(nextDeadline, Date.now() + 60_000);
    let retryMinutes = 5;
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      if (Date.now() >= due) {
        due = Date.now() + retryMinutes * 60_000;
        retryMinutes = Math.min(30, retryMinutes * 2);
        router.refresh();
      }
      timer = window.setTimeout(schedule, Math.max(0, due - Date.now()));
    }
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [nextDeadline, router]);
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
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p role="status" className="text-neutral-300">{results.length} matching orders</p>
      <button type="button" className="min-h-11 cursor-pointer text-amber-100 underline disabled:opacity-60"
        disabled={refreshing} onClick={() => refresh(() => router.refresh())}>
        {refreshing ? "Checking payments…" : "Check payments now"}
      </button>
    </div>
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
