"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { feedbackUrl } from "@/lib/feedback";
import { feedbackFormValid, validCampaignAudience, renderCampaignMail } from "@/lib/emailCampaignCore";
import type { CampaignTemplate, SegmentKey, SegmentMeta, TemplateKey } from "@/lib/emailCampaignCore";
import type { EmailCampaignSummary } from "@/lib/emailCampaigns";

export function EmailConsoleClient(props: {
  welcome: { configured: boolean; enabled: boolean; sent: number; delivered: number; attention: number } | null;
  welcomeExample: string;
  segments: readonly SegmentMeta[];
  templates: readonly CampaignTemplate[];
  initialCampaigns: EmailCampaignSummary[];
  dailyCap: number;
  initialSentToday: number;
}) {
  const preset = useSearchParams().get("audience") === "lapsed" ? "lapsed_feedback" : "release_news";
  const defaultTpl = props.templates.find((t) => t.key === preset) ?? props.templates[0];
  const [title, setTitle] = useState(defaultTpl.label);
  const [templateKey, setTemplateKey] = useState<TemplateKey>(defaultTpl.key);
  const [segmentKey, setSegmentKey] = useState<SegmentKey>(
    defaultTpl.key === "store_review" ? "review_cohort" : defaultTpl.key === "lapsed_feedback" ? "lapsed" : "all_users",
  );
  const [subjectTpl, setSubjectTpl] = useState(defaultTpl.subjectTpl);
  const [bodyTpl, setBodyTpl] = useState(defaultTpl.bodyTpl);
  const [ctaLabel, setCtaLabel] = useState(defaultTpl.ctaLabel);
  const [ctaUrl, setCtaUrl] = useState(defaultTpl.ctaUrl);

  const [campaigns, setCampaigns] = useState<EmailCampaignSummary[]>(props.initialCampaigns);
  const [sentToday, setSentToday] = useState(props.initialSentToday);
  const [previewData, setPreviewData] = useState<{
    totalEligible: number;
    sampleEmails: Array<{ email: string; firstName: string; plan: string }>;
    preview: { subject: string; html: string; text: string };
  } | null>(null);
  const [view, setView] = useState<"Desktop" | "Mobile" | "Text">("Desktop");
  const draft = JSON.stringify({ templateKey, segmentKey, subjectTpl, bodyTpl, ctaLabel, ctaUrl });
  const [testedDraft, setTestedDraft] = useState("");
  const [previewDraft, setPreviewDraft] = useState("");
  const formReady = feedbackFormValid(templateKey, ctaUrl, ctaLabel);
  const testSent = testedDraft === draft && formReady;
  const current = previewDraft === draft ? previewData : null;
  const sample = current?.preview ?? renderCampaignMail({
    templateKey, subjectTpl, bodyTpl, ctaLabel, ctaUrl,
    member: { firstName: "Asha", plan: "pro" },
    footerHtml: "Sample only · Account preferences and unsubscribe links appear in the recipient preview.",
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [welcome, setWelcome] = useState(props.welcome);
  async function toggleWelcome() {
    if (!welcome) return;
    setBusy("welcome");
    setErr("");
    setMsg("");
    try {
      const result = await fetch("/api/admin/email/campaigns", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ welcomeEnabled: !welcome.enabled }),
      });
      const data = await result.json();
      if (!result.ok || !data.welcome) setErr(data.error || "Could not update welcome email.");
      else setWelcome(data.welcome);
    } catch { setErr("Could not verify the new setting. Reload to check."); }
    finally { setBusy(null); }
  }

  function selectTemplate(t: CampaignTemplate) {
    setTemplateKey(t.key);
    setTitle(t.label);
    setSubjectTpl(t.subjectTpl);
    setBodyTpl(t.bodyTpl);
    setCtaLabel(t.ctaLabel);
    setCtaUrl(t.ctaUrl);
    if (!validCampaignAudience(t.key, segmentKey)) setSegmentKey(t.key === "lapsed_feedback" ? "lapsed" : t.key === "store_review" ? "review_cohort" : "all_users");
    setTestedDraft("");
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
        body: draft,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) setErr(data.error || "Preview failed.");
      else { setPreviewDraft(draft); setPreviewData(data); }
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
        body: draft,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErr(data.error || "Test send failed.");
      } else {
        setTestedDraft(draft);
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

  async function dispatchAllQueued(campaignId: string) {
    setBusy(`dispatch:${campaignId}`);
    setErr("");
    setMsg("");
    let totalSent = 0;
    let totalSkipped = 0;
    try {
      for (;;) {
        const res = await fetch(`/api/admin/email/campaigns/${encodeURIComponent(campaignId)}/dispatch`, {
          method: "POST",
        });
        const data = await res.json().catch(() => ({}));
        if (data.campaign) {
          setCampaigns((prev) => prev.map((c) => (c.id === campaignId ? data.campaign : c)));
        }
        if (typeof data.sentInChunk === "number" && data.sentInChunk > 0) {
          totalSent += data.sentInChunk;
          setSentToday((v) => v + data.sentInChunk);
        }
        if (typeof data.skippedOptOut === "number") {
          totalSkipped += data.skippedOptOut;
        }
        if (!res.ok || !data.ok) {
          setErr(data.error || "Chunk dispatch failed.");
          break;
        }
        if (data.capped) {
          setMsg(`Sent ${totalSent} email(s). Daily marketing cap reached (${props.dailyCap}/24h); remaining stay queued.`);
          break;
        }
        if (!data.campaign || data.campaign.queuedCount <= 0) {
          setMsg(`Done! Sent ${totalSent} email(s) to users.${totalSkipped > 0 ? ` Skipped unsubscribed/suppressed: ${totalSkipped}.` : ""}`);
          break;
        }
      }
    } catch {
      setErr("Network error dispatching campaign.");
    } finally {
      setBusy(null);
    }
  }

  async function createAndSendAll() {
    setBusy("send_all");
    setErr("");
    setMsg("");
    try {
      const prevRes = await fetch("/api/admin/email/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: draft,
      });
      const prevData = await prevRes.json().catch(() => ({}));
      if (!prevRes.ok || !prevData.ok) {
        setErr(prevData.error || "Could not count eligible recipients.");
        return;
      }
      setPreviewDraft(draft);
      setPreviewData(prevData);
      if (!prevData.totalEligible) {
        setErr("No eligible recipients found for this segment.");
        return;
      }
      if (!window.confirm(`Send "${subjectTpl}" to ${prevData.totalEligible} eligible user(s)?`)) {
        return;
      }
      const snapRes = await fetch("/api/admin/email/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, templateKey, segmentKey, subjectTpl, bodyTpl, ctaLabel, ctaUrl }),
      });
      const snapData = await snapRes.json().catch(() => ({}));
      if (!snapRes.ok || !snapData.campaign) {
        setErr(snapData.error || "Snapshot creation failed.");
        return;
      }
      setCampaigns((prev) => [snapData.campaign, ...prev]);
      await dispatchAllQueued(snapData.campaign.id);
    } catch {
      setErr("Network error creating and sending campaign.");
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

      <section className="kl-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="font-semibold text-white">Automatic welcome · {welcome ? welcome.enabled ? "On" : "Off" : "Unavailable"}</h2>
            <p className="mt-1 text-sm text-neutral-300">One setup email per new verified account on its first signed-in visit within 24 hours. Enabling this skips existing members.</p>
            <details className="mt-2 text-sm text-neutral-400">
              <summary className="cursor-pointer text-sun-soft">Read the welcome email</summary>
              <p className="mt-2 whitespace-pre-wrap break-words">{props.welcomeExample}</p>
            </details>
          </div>
          <button type="button" disabled={!!busy || !welcome || (!welcome.enabled && !welcome.configured)}
            onClick={() => void toggleWelcome()} className="rounded-xl border border-sun/50 px-4 py-3 text-sm text-sun-soft disabled:opacity-50">
            {busy === "welcome" ? "Saving…" : welcome?.enabled ? "Pause welcome email" : "Enable welcome email"}
          </button>
        </div>
        {welcome && <p className="mt-4 border-t border-white/10 pt-3 text-sm text-neutral-300">
          {!welcome.configured && "Sender unavailable · "}{welcome.sent} sent · {welcome.delivered} confirmed delivered · {welcome.attention} need review
        </p>}
      </section>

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
                {props.segments.filter(s => validCampaignAudience(templateKey, s.key)).map((s) => (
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
              value={subjectTpl} maxLength={200}
              onChange={(e) => { setSubjectTpl(e.target.value); setTestedDraft(""); }}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Message body</label>
            <textarea
              rows={7}
              value={bodyTpl} maxLength={8000}
              onChange={(e) => { setBodyTpl(e.target.value); setTestedDraft(""); }}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">Button label</label>
              <input
                value={ctaLabel} maxLength={80}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block font-mono text-[11px] uppercase tracking-wider text-neutral-400">{templateKey === "lapsed_feedback" ? "Feedback form URL" : "Button URL"}</label>
              <input
                value={ctaUrl} maxLength={300}
                onChange={(e) => setCtaUrl(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          {templateKey === "lapsed_feedback" && <div className="rounded-xl border border-amber-200/20 bg-amber-100/5 p-4 text-sm text-neutral-200">
            {ctaUrl === feedbackUrl ? <>KALKI form selected. Each recipient gets a single-use link valid for 30 days. The test email opens a preview. <a className="underline" href="/admin/feedback">Read responses</a></>
             : <>External form replies stay with Google. <button type="button" className="underline" onClick={() => setCtaUrl(feedbackUrl)}>Use the KALKI form</button></>}
          </div>}
          {!formReady && <p role="status" className="text-sm text-sun-soft">Choose the KALKI form or a Google Forms responder link and enter a button label to continue. Only opted-in lapsed members will be included.</p>}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={busy !== null || !formReady}
              onClick={() => void runPreview()}
              className="cursor-pointer rounded-xl border border-white/20 px-4 py-2 text-xs font-medium text-neutral-200 hover:text-white disabled:opacity-50"
            >
              {busy === "preview" ? "Counting…" : "Preview cohort & HTML"}
            </button>
            <button
              type="button"
              disabled={busy !== null || !formReady}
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
              className="cursor-pointer rounded-xl border border-sun/45 px-4 py-2 text-xs font-semibold text-sun-soft hover:bg-sun/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === "snapshot" ? "Freezing…" : "Create campaign snapshot"}
            </button>
            <button
              type="button"
              disabled={busy !== null || !formReady || remainingCap <= 0}
              onClick={() => void createAndSendAll()}
              className="cursor-pointer rounded-xl bg-sun px-4 py-2 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === "send_all" ? "Sending to all…" : "Mail all users now"}
            </button>
          </div>
        </section>

        <section className="kl-card space-y-4 rounded-2xl p-5 lg:col-span-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-400">Live recipient preview</p>
          <div className="flex flex-wrap items-center gap-2">
            {(["Desktop", "Mobile", "Text"] as const).map(mode => (
              <button key={mode} type="button" aria-pressed={mode === view} onClick={() => setView(mode)}
                className="rounded-lg border border-white/20 px-3 py-2 text-xs aria-pressed:bg-sun aria-pressed:text-black">{mode}</button>
            ))}
          </div>
          <button type="button" className="text-xs text-sun underline" onClick={() => {
            const dialog = document.getElementById("email-full-preview") as HTMLDialogElement;
            dialog.showModal();
          }}>Open full preview</button>
          <dialog id="email-full-preview" aria-label="Full email preview" className="m-auto w-[min(94vw,720px)] rounded-xl bg-[#121934] p-3 text-white backdrop:bg-black/70">
            <form method="dialog" className="mb-2 text-right"><button className="rounded-lg border border-white/25 px-4 py-2 text-sm">Close preview</button></form>
            {view === "Text" ? <pre className="max-h-[75vh] overflow-auto whitespace-pre-wrap break-all p-4">{sample.text}</pre> :
              <iframe sandbox="" title="Full email" srcDoc={sample.html} className="mx-auto block h-[75vh] w-full rounded-lg border-0" style={{ maxWidth: view === "Mobile" ? 375 : 680 }} />}
          </dialog>
          <p className="break-words text-sm font-semibold text-white">{sample.subject}</p>
          <p className="text-xs text-neutral-400">{current
            ? current.totalEligible + " eligible recipients · Preview only"
            : "Sample for Asha · Pro. Preview the audience before sending."}</p>
          {view === "Text" ? <pre className="max-h-[680px] overflow-auto whitespace-pre-wrap break-all rounded-xl bg-black/40 p-5 text-sm">{sample.text}</pre> :
            <iframe title="Email preview" sandbox="" srcDoc={sample.html}
              className="mx-auto block h-[680px] w-full rounded-xl border-0 bg-white"
              style={{ maxWidth: view === "Mobile" ? 375 : 680 }} />}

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
                        onClick={() => void dispatchAllQueued(c.id)}
                        className="cursor-pointer rounded-lg bg-sun px-3 py-1.5 text-xs font-semibold text-[#1a0f04] hover:bg-sun-soft disabled:opacity-40"
                      >
                        {busy === `dispatch:${c.id}` ? "Sending…" : "Send all queued"}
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
