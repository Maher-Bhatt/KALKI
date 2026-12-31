"use client";
import { useState } from "react";
import { budget, freeAllowance, target, type ComputeSource, type ComputeSnapshot } from "@/lib/computeBudget";

const number = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const date = (n: number) => new Date(n).toLocaleString("en-GB", {
  timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});
const day = 86_400_000;

export function Capacity({ source, now }: { source: ComputeSource; now: number }) {
  const live = typeof source === "object" ? source : null;
  const [manual, setManual] = useState(!live);
  const [used, setUsed] = useState("");
  const [duration, setDuration] = useState(String(new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth()+1, 0)).getUTCDate()));
  const [hours, setHours] = useState("");
  const sample: ComputeSnapshot | null = used && hours && [28,29,30,31].includes(+duration) && +hours > 0 && +hours <= +duration * 24
    ? { used: +used, started: now + +hours * 3600000 - +duration * day, ends: now + +hours * 3600000, asOf: now }
    : null;
  const reading = manual ? sample : live;
  const stats = reading && budget(reading);
  const high = stats && (stats.forecast ?? reading!.used) >= 85;
  return <section className="ko-budget" aria-labelledby="compute-heading" data-high={high || undefined}>
    <div className="ko-budget-head">
      <div><p className="ko-kicker">Infrastructure / Neon Free</p>
        <h2 id="compute-heading">Database budget</h2></div>
      <div className="ko-budget-tools">
        {live && <button type="button" onClick={() => setManual(!manual)}>{manual ? "Use API snapshot" : "Model a scenario"}</button>}
        <a href="https://console.neon.tech/" target="_blank" rel="noopener noreferrer">Neon Console ↗</a>
      </div>
    </div>
    {manual && <>
      <p>{live ? "Scenario only." : source === "unconfigured" ? "Automatic usage is not connected." : "The usage snapshot is unavailable."} Enter the current cycle from Neon. Values stay in this tab.</p>
      <div className="ko-budget-inputs">
        <label>CU-hours used<input type="number" min="0" step="any" placeholder="From Usage" value={used} onChange={e => setUsed(e.target.value)}/></label>
        <label>Hours until reset<input type="number" min="0" max={+duration*24} step="any" placeholder="From Billing" value={hours} onChange={e => setHours(e.target.value)}/></label>
        <label>Cycle length<select value={duration} onChange={e => setDuration(e.target.value)}>{[28,29,30,31].map(d => <option key={d} value={d}>{d} days</option>)}</select></label>
      </div>
    </>}
    <div aria-live="polite">
      {reading && stats ? <>
        <div className="ko-budget-label"><strong>{number(reading.used)} <small>/ {freeAllowance} CU-hours</small></strong><b>{stats.state}</b></div>
        <div className="ko-gauge" aria-hidden="true"><div style={{width: Math.min(100, reading.used / freeAllowance * 100) + "%"}}/><i style={{left: target + "%"}}/></div>
        <div className="ko-budget-scale"><span>{number(stats.remaining)} left</span><span>Target {target}</span><span>Limit {freeAllowance}</span></div>
        <dl className="ko-costs">
          <div><dt>Daily average</dt><dd>{stats.pace === null ? "—" : number(stats.pace)}</dd></div>
          <div><dt>Daily allowance left</dt><dd>{number(stats.perDay)}</dd></div>
          <div><dt>Projected CU-hours</dt><dd>{stats.forecast === null ? "—" : number(stats.forecast)}</dd></div>
          <div><dt>Launch estimate</dt><dd>{stats.launch === null ? "—" : "$" + stats.launch.toFixed(2)}</dd></div>
        </dl>
        <p>{manual ? "Scenario" : "API snapshot"} · {date(reading.asOf)} UTC · {number(stats.remainingDays * 24)} hours left in cycle
          {reading.activeHours !== undefined && " · " + number(reading.activeHours) + " active hours"}
          {reading.transferGB !== undefined && " · " + number(reading.transferGB) + " GB total transfer"}</p>
        <p className="ko-advice">{stats.remaining === 0 ? "Check service availability and the reset time before retrying failed requests."
          : high ? "Check idle connections and background traffic today. Review capacity before the limit is reached."
          : stats.pace === null ? "Forecast available after the first complete day."
          : stats.forecast! > target ? "Above the 70 CU-hour target. Check activity during quiet hours."
          : "Within the target at this pace. Keep watching for spikes."}</p>
      </> : <p className="ko-advice">{used && hours ? "Check the values. Use non-negative usage and a reset within the selected cycle." : "Aim for 70 of 100 CU-hours to keep a 30-hour reserve at 1 CU."}</p>}
    </div>
    <details><summary>How the estimate works</summary>
      <p>Usage so far divided by elapsed days gives CU-hours per day. The estimate extends that pace across the cycle. Daily allowance divides the remaining free budget by days left. Reset estimates use one calendar month if the provider omits the end date.</p>
      <p>Launch compute only at $0.106 per CU-hour, excluding storage, transfer, other projects, AI and taxes. Transfer includes public and private traffic. <a href="https://neon.com/docs/introduction/plans">Check pricing</a></p>
    </details>
  </section>;
}
