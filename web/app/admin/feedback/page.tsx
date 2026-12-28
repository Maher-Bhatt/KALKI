import Link from "next/link";
import { Suspense } from "react";
import { ensureCampaignsSchema } from "@/lib/emailCampaigns";
import { reasons, type Reason } from "@/lib/feedback";
import { AdminGate } from "../AdminGate";

const pageSize = 50;

async function responses(page: number) {
  const sql = await ensureCampaignsSchema();
  if (!sql) return null;
  const [summary, latest] = await Promise.all([
    sql`SELECT reason, count(*)::int AS total FROM kalki_feedback GROUP BY reason ORDER BY total DESC`,
    sql`SELECT f.reason, f.note, f.created_at, c.title
        FROM kalki_feedback f JOIN kalki_email_campaigns c ON c.id = f.campaign_id
        ORDER BY f.created_at DESC, f.invite LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
  ]);
  return { summary, latest };
}

export default function FeedbackAdmin({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return <Suspense fallback={<p>Loading replies…</p>}><AdminGate>{async () => {
    const page = Math.max(1, Math.min(1000000, Math.trunc(Number((await searchParams).page)) || 1));
    const data = await responses(page).catch(() => null);
    const total = data?.summary.reduce((sum, row) => sum + Number(row.total), 0) ?? 0;
    return <main className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl font-semibold text-white">Why members left</h1>
          <p className="mt-2 text-sm text-neutral-300">Replies from KALKI feedback forms. External Google Forms are tracked separately.</p></div>
        <Link href="/admin/email?audience=lapsed" className="rounded-lg bg-amber-100 px-4 py-3 font-semibold text-black">Prepare feedback email →</Link>
      </div>
      {!data ? <p role="alert">Feedback is unavailable. Try again later.</p> : !total ?
        <p className="rounded-xl border border-white/10 p-8 text-neutral-300">No replies yet. Send an invitation to opted-in lapsed members to start collecting feedback.</p> :
        <div className="grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
          <section className="space-y-5 rounded-2xl border border-white/10 bg-white/[.02] p-5">
            <h2 className="text-lg font-semibold">{total} responses · All time</h2>
            {data.summary.map(row => <div key={row.reason}>
              <div className="mb-2 flex justify-between gap-3 text-sm"><span>{reasons[row.reason as Reason]}</span><span className="tabular-nums text-amber-100">{row.total} · {Math.round(row.total / total * 100)}%</span></div>
              <div className="h-2 rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-200" style={{ width: String(100 * row.total / total) + "%" }} /></div>
            </div>)}
          </section>
          <section className="space-y-3"><h2 className="font-semibold">Responses · Page {page}</h2>
            {data.latest.map((row, i) => <article key={i} className="rounded-xl border border-white/10 p-5">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-neutral-300"><span>{row.title}</span><time>{new Date(Number(row.created_at)).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</time></div>
              <h3 className="mt-3 font-medium text-amber-100">{reasons[row.reason as Reason]}</h3>
              {row.note && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-neutral-200">{row.note}</p>}
            </article>)}
            {!data.latest.length && <p>No more responses.</p>}
            <nav aria-label="Feedback pages" className="flex justify-between gap-4 text-sm text-amber-100">
              {page > 1 && <Link className="py-3" href={"/admin/feedback?page=" + (page - 1)}>← Newer replies</Link>}
              {total > page * pageSize && <Link className="ml-auto py-3" href={"/admin/feedback?page=" + (page + 1)}>Older replies →</Link>}
            </nav>
          </section>
        </div>}
    </main>;
  }}</AdminGate></Suspense>;
}
