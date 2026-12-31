"use client";

import { useState } from "react";
import { weekChange, WINDOWS, type CloudSummary, type WindowDays } from "@/lib/adminInsights";
import type { FunnelSummary } from "@/lib/funnelCore";
import { LineChart } from "./Charts";

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
const usd = (micro: number) => micro > 0 && micro < 100 ? "<$0.0001" :
  "$" + (micro / 1_000_000).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const shortDate = (day: string) => new Date(day + "T00:00:00Z")
  .toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

type Props = {
  cloud: CloudSummary | null;
  events: FunnelSummary["daily"] | null;
  signups: { day: string; value: number }[] | null;
};

export function Activity({ cloud, events, signups }: Props) {
  const [days, setDays] = useState<WindowDays>(30);
  const [metric, setMetric] = useState("Messages");
  const reports = [
    ...(cloud ? ([
      ["Messages", "messages", "#ffc080"], ["Voice turns", "voice", "#78dfda"],
      ["Daily active", "active", "#baaaff"], ["Tokens", "tokens", "#a3dba0"],
      ["AI cost", "cost", "#ff97ac"],
    ] as const).map(([label, key, color]) => ({
      label, color, points: cloud.daily.map(row => ({ day: row.day, value: row[key] })),
    })) : []),
    ...(signups ? [{ label: "Sign-ups", color: "#8fc5ff", points: signups }] : []),
    ...(events ? [{ label: "Downloads", color: "#ffd581", points: events.map(row => ({
      day: row.day, value: row.counts.download_click ?? 0,
    })) }] : []),
  ];
  const selected = reports.find(report => report.label === metric) ?? reports[0];
  if (!selected) return null;
  const points = selected.points.slice(-days);
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const dailyActive = selected.label === "Daily active";
  const cost = selected.label === "AI cost";
  const format = cost ? usd : fmt;
  const title = selected.label === "Downloads" ? "Direct installer clicks" : selected.label;
  const usage = cloud?.daily.slice(-days);
  const sum = (field: "voice" | "messages" | "tokens" | "cost" | "active") =>
    usage?.reduce((amount, row) => amount + row[field], 0) ?? 0;
  const audience = cloud?.audience[days];
  const count = (key: string) => events?.slice(-days).reduce((n, row) => n + (row.counts[key] ?? 0), 0) ?? 0;
  const change = weekChange(selected.points);
  const failures = count("command_failed:voice:turn_failed") + count("command_failed:chat:turn_failed")
    + count("command_failed:voice:stt_failed") + count("command_failed:chat:stt_failed");

  return <section className="ko-activity" aria-label="Activity explorer">
    <div className="ko-toolbar">
      <div>
        <h2>Activity</h2>
        <p>{points.length ? `${shortDate(points[0].day)} – ${shortDate(points[points.length - 1].day)} UTC · Today is partial` : "No reporting dates"}</p>
      </div>
      <div className="ko-segment" role="group" aria-label="Activity period">
        {WINDOWS.map(n => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}
      </div>
    </div>
    <div className="ko-analysis">
      <div className="ko-plot">
        <div className="ko-metrics" role="group" aria-label="Chart metric">
          {reports.map(r => <button key={r.label} onClick={() => setMetric(r.label)}
            aria-pressed={selected.label === r.label}>{r.label}</button>)}
        </div>
        <div className="ko-readout" aria-live="polite">
          <strong>{format(dailyActive ? total / (points.length || 1) : total)}</strong>
          <span>{dailyActive ? "average daily cloud accounts" : (cost ? "estimated AI cost" : title.toLowerCase()) + " in " + days + " days"}</span>
        </div>
        <LineChart key={selected.label + days} title={dailyActive ? "Daily active cloud accounts" : (cost ? "Estimated AI cost (USD)" : title) + " per day"} color={selected.color} points={points} height={177} format={cost ? "microUSD" : undefined} />
        {change && <p className="ko-compare">
          <b>{change.percent === null ? "No prior baseline" : (change.percent > 0 ? "+" : "") + change.percent + "%"}</b>
          Last 7 complete days vs prior 7 · {format(change.recent)} vs {format(change.previous)}{dailyActive ? " account-days" : ""}
        </p>}
      </div>
      <aside className="ko-card">
        <h3>Cloud usage</h3>
        {audience ? <>
          <div className="ko-readout"><strong>{fmt(audience.active)}</strong><span>active accounts</span></div>
          <div className="ko-track"><i style={{ width: (audience.active ? audience.repeat / audience.active * 100 : 0) + "%" }} /></div>
          <p>{fmt(audience.repeat)} used cloud on at least two days</p>
          <dl className="ko-values">
            <Pair name="Messages" value={fmt(sum("messages"))}/>
            <Pair name="Voice turns" value={fmt(sum("voice"))}/>
            <Pair name="Tokens recorded" value={fmt(sum("tokens"))}/>
            <Pair name="Estimated AI cost" value={usd(sum("cost"))}/>
            <Pair name="Cost per active account-day" value={sum("active") ? usd(sum("cost") / sum("active")) : "—"}/>
          </dl>
          <p>Costs cover metered AI requests only. Active accounts used chat or voice.</p>
        </> : <p>Usage source unavailable. Check the source status above.</p>}
      </aside>
    </div>
    {events && <div className="ko-breakdowns">
      <Breakdown title="Website actions" note="Each click counts. Visitors can click more than once." rows={[
        ["Landing views", count("landing_view")], ["Installer clicks", count("download_click")],
        ["Store clicks", count("store_click")], ["Pricing views", count("pricing_view")], ["Checkout starts", count("upgrade_start")],
      ]}/>
      <Breakdown title="Desktop activation" note="Opt-in counts start when sharing is enabled. First local success is counted once per installation." rows={[
        ["Installs observed", count("app_installed")], ["First launches", count("first_launch")],
        ["Talk key set", count("talk_key_set")], ["First cloud answers", count("first_cloud_answer")],
        ["First local commands", count("first_command_success:voice") + count("first_command_success:chat")],
        ["By voice", count("first_command_success:voice")], ["By chat", count("first_command_success:chat")],
      ]}/>
      <Breakdown title="Desktop reliability" note="Opt-in reports can repeat. Total command attempts are unavailable." rows={[
        ["Active device-days", count("daily_active")], ["Failed commands", failures],
        ["Speech recognition", count("command_failed:voice:stt_failed") + count("command_failed:chat:stt_failed")],
        ["Voice turn failures", count("command_failed:voice:turn_failed")], ["Chat turn failures", count("command_failed:chat:turn_failed")],
        ["Crash reports", count("crash")],
      ]}/>
    </div>}
  </section>;
}

function Pair({ name, value }: { name: string; value: string }) {
  return <div><dt>{name}</dt><dd>{value}</dd></div>;
}

function Breakdown({ title, note, rows }: { title: string; note: string; rows: [string, number][] }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return <article className="ko-card">
    <h3>{title}</h3>
    <dl className="ko-ranks">
      {rows.map(([label, n]) => <div key={label}>
        <dt>{label}</dt><dd>{fmt(n)}
          <span aria-hidden="true" className="ko-track"><i style={{ width: n / max * 100 + "%" }}/></span>
        </dd>
      </div>)}
    </dl>
    <p>{note}</p>
  </article>;
}
