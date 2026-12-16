"use client";

import { useState } from "react";
import type { CampaignTemplate, SegmentKey, SegmentMeta, TemplateKey } from "@/lib/emailCampaignCore";
import type { EmailCampaignSummary } from "@/lib/emailCampaigns";

export function EmailConsoleClient(props: {
  segments: readonly SegmentMeta[];
  templates: readonly CampaignTemplate[];
  initialCampaigns: EmailCampaignSummary[];
  dailyCap: number;
  initialSentToday: number;
}) {
  const firstTpl = props.templates[0];
  const [title, setTitle] = useState(firstTpl.label);
  const [templateKey, setTemplateKey] = useState<TemplateKey>(firstTpl.key);
  const [segmentKey, setSegmentKey] = useState<SegmentKey>("review_cohort");
  const [subjectTpl, setSubjectTpl] = useState(firstTpl.subjectTpl);
  const [bodyTpl, setBodyTpl] = useState(firstTpl.bodyTpl);
  const [ctaLabel, setCtaLabel] = useState(firstTpl.ctaLabel);
  const [ctaUrl, setCtaUrl] = useState(firstTpl.ctaUrl);

  const [campaigns, setCampaigns] = useState<EmailCampaignSummary[]>(props.initialCampaigns);
  const [sentToday, setSentToday] = useState(props.initialSentToday);
  const [previewData, setPreviewData] = useState<{
    totalEligible: number;
    sampleEmails: Array<{ email: string; firstName: string; plan: string }>;
    preview: { subject: string; html: string; text: string };
  } | null>(null);
  const [testSent, setTestSent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function selectTemplate(t: CampaignTemplate) {
    setTemplateKey(t.key);
    setTitle(t.label);
    setSubjectTpl(t.subjectTpl);
    setBodyTpl(t.bodyTpl);
    setCtaLabel(t.ctaLabel);
    setCtaUrl(t.ctaUrl);
    if (t.key === "store_review") setSegmentKey("review_cohort");
    setTestSent(false);
    setPreviewData(null);
  }

  async function runPreview() {
    setBusy("preview");
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/email/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segmentKey, subjectTpl, bodyTpl, ctaLabel, ctaUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(data.error || "Preview failed.");
      else setPreviewData(data);
    } catch {
      setErr("Network error loading preview.");
    } finally {
      setBusy(null);
    }
  }

  async function sendSelfTest() {
    setBusy("test");
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segmentKey, subjectTpl, bodyTpl, ctaLabel, ctaUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErr(data.error || "Test send failed.");
      } else {
        setTestSent(true);
        setMsg(`Test email sent to ${data.sentTo}. Verify rendering before creating a snapshot.`);
      }
    } catch {
      setErr("Network error sending test.");
    } finally {
      setBusy(null);
    }
  }

  async function createSnapshot() {
    setBusy("snapshot");
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/admin/email/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, templateKey, segmentKey, subjectTpl, bodyTpl, ctaLabel, ctaUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.campaign) {
        setErr(data.error || "Snapshot creation failed.");
      } else {
        setCampaigns((prev) => [data.campaign, ...prev]);
        setMsg(`Created snapshot "${data.campaign.title}" with ${data.campaign.totalCount} queued recipients.`);
      }
    } catch {
      setErr("Network error creating snapshot.");
    } finally {
      setBusy(null);
    }
  }

  async function dispatchChunk(campaignId: string) {
    setBusy(`dispatch:${campaignId}`);
    setErr("");
    setMsg("");
    try {
      const res = await fetch(`/api/admin/email/campaigns/${encodeURIComponent(campaignId)}/dispatch`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (data.campaign) {
        setCampaigns((prev) => prev.map((c) => (c.id === campaignId ? data.campaign : c)));
      }
      if (typeof data.sentInChunk === "number" && data.sentInChunk > 0) {
        setSentToday((v) => v + data.sentInChunk);
      }
      if (!res.ok || !data.ok) {
        setErr(data.error || "Chunk dispatch failed.");
      } else if (data.capped) {
        setMsg(`Daily marketing cap reached (${props.dailyCap}/24h). Remaining chunks stay safely queued until tomorrow.`);
      } else {
        setMsg(`Dispatched ${data.sentInChunk ?? 0} email(s). Skipped late opt-outs: ${data.skippedOptOut ?? 0}.`);
      }
    } catch {
      setErr("Network error dispatching chunk.");
    } finally {
      setBusy(null);
    }
  }

  const remainingCap = Math.max(0, props.dailyCap - sentToday);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Email &amp; campaigns</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Opt-in campaigns with frozen chunk idempotency, RFC 8058 unsubscribe headers, and strict daily cap protection.
          </p>
        </div>
        <div className="rounded-2xl border border-sun/35 bg-sun/10 px-4 py-2 font-mono text-xs text-sun-soft">
          24h marketing quota: {sentToday} / {props.dailyCap} ({remainingCap} left · receipts reserved)
        </div>
      </div>

      {msg && <p role="status" className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">{msg}</p>}
      {err && <p role="alert" className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">{err}</p>}

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="kl-card space-y-4 rounded-2xl p-5 lg:col-span-7">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">1. Choose starter template</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {props.templates.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => selectTemplate(t)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium ${
                    templateKey === t.key ? "border-sun bg-sun text-[#1a0f04]" : "border-white/15 text-neutral-300 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Campaign label</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Audience segment</label>
              <select
                value={segmentKey}
                onChange={(e) => { setSegmentKey(e.target.value as SegmentKey); setPreviewData(null); }}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              >
                {props.segments.map((s) => (
                  <option key={s.key} value={s.key}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-xs text-neutral-400">
            {props.segments.find((s) => s.key === segmentKey)?.description}
          </p>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Subject (supports {"{{firstName}}"}, {"{{plan}}"})</label>
            <input
              value={subjectTpl}
              onChange={(e) => { setSubjectTpl(e.target.value); setTestSent(false); }}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Message body</label>
            <textarea
              rows={7}
              value={bodyTpl}
              onChange={(e) => { setBodyTpl(e.target.value); setTestSent(false); }}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Button label</label>
              <input
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Button URL</label>
              <input
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runPreview()}
              className="cursor-pointer rounded-xl border border-white/20 px-4 py-2 text-xs font-medium text-neutral-200 hover:text-white disabled:opacity-50"
            >
              {busy === "preview" ? "Counting…" : "Preview cohort & HTML"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void sendSelfTest()}
              className="cursor-pointer rounded-xl border border-sun/45 bg-sun/15 px-4 py-2 text-xs font-medium text-sun-soft hover:bg-sun/25 disabled:opacity-50"
            >
              {busy === "test" ? "Sending test…" : testSent ? "Test sent ✓ (resend)" : "Send test to me (required)"}
            </button>
            <button
              type="button"
              disabled={busy !== null || !testSent}
              onClick={() => void createSnapshot()}
              title={testSent ? "Freeze recipient list into queued chunks" : "Send a test email to yourself first"}
              className="cursor-pointer rounded-xl bg-sun px-4 py-2 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === "snapshot" ? "Freezing…" : "Create campaign snapshot"}
            </button>
          </div>
        </section>

        <section className="kl-card space-y-4 rounded-2xl p-5 lg:col-span-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">Live recipient preview</p>
          {previewData ? (
            <>
              <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                <span className="font-semibold text-white">{previewData.totalEligible}</span> eligible opted-in recipient(s)
                {previewData.sampleEmails.length > 0 && (
                  <p className="mt-1 text-neutral-400">
                    Sample: {previewData.sampleEmails.map((s) => `${s.firstName} (${s.plan})`).join(", ")}
                  </p>
                )}
              </div>
              <div className="overflow-hidden rounded-xl border border-white/10 bg-[#f6f3ef] text-black">
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={previewData.preview.html}
                  className="h-80 w-full border-0"
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-neutral-400">
              Click &ldquo;Preview cohort &amp; HTML&rdquo; to inspect exact audience count and rendered layout.
            </p>
          )}
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-medium text-white">Campaign snapshots &amp; delivery batches</h2>
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-white/5 font-mono text-[11px] uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Segment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Sent / Total</th>
                <th className="px-4 py-3">Queued</th>
                <th className="px-4 py-3">Unknown / Failed</th>
                <th className="px-4 py-3 text-right">Dispatch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {campaigns.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-neutral-500">
                    No campaign snapshots yet. Preview and send a test email above to freeze your first batch.
                  </td>
                </tr>
              )}
              {campaigns.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <span className="font-medium text-white">{c.title}</span>
                    <span className="block font-mono text-[11px] text-neutral-500">{c.id}</span>
                  </td>
                  <td className="px-4 py-3 text-neutral-300">{c.segmentKey}</td>
                  <td className="px-4 py-3 capitalize text-neutral-200">{c.status}</td>
                  <td className="px-4 py-3 tabular-nums text-neutral-200">{c.sentCount} / {c.totalCount}</td>
                  <td className="px-4 py-3 tabular-nums text-neutral-300">{c.queuedCount}</td>
                  <td className="px-4 py-3 tabular-nums text-neutral-300">{c.unknownCount} unk · {c.failedCount} fail · {c.skippedCount} skip</td>
                  <td className="px-4 py-3 text-right">
                    {c.queuedCount > 0 ? (
                      <button
                        type="button"
                        disabled={busy !== null || remainingCap <= 0}
                        onClick={() => void dispatchChunk(c.id)}
                        className="cursor-pointer rounded-lg bg-sun px-3 py-1.5 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft disabled:opacity-40"
                      >
                        {busy === `dispatch:${c.id}` ? "Sending…" : "Send next chunk"}
                      </button>
                    ) : (
                      <span className="text-xs text-neutral-500">Done</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
