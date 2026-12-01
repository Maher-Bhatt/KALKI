/**
 * System & Security: live CPU/RAM/Disk telemetry, top processes (with Kill action), antivirus
 * quick & process scans, and pending action approvals. Replaces external Workbench/Security.
 */
import { useCallback, useEffect, useState } from 'react'
import { Activity, Check, Cpu, HardDrive, RefreshCw, Shield, ShieldCheck, Skull, X } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface Telemetry {
  cpu_percent?: number
  memory?: { used_mb: number; total_mb: number; percent: number }
  disk?: { used_gb: number; total_gb: number; percent: number }
  hostname?: string
  os?: string
}

interface Proc { pid: number; name: string; mem_mb: number; cpu: number }
interface ApprovalItem { id: string; description: string }

export function SystemPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [tab, setTab] = useState<'workbench' | 'security'>('workbench')
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null)
  const [procs, setProcs] = useState<Proc[]>([])
  const [avStatus, setAvStatus] = useState<Record<string, unknown> | null>(null)
  const [scanResult, setScanResult] = useState('')
  const [scanning, setScanning] = useState(false)
  const [confirmKillPid, setConfirmKillPid] = useState<number | null>(null)
  const [approvals, setApprovals] = useState<ApprovalItem[]>([])

  const load = useCallback(async () => {
    if (!ready) return
    const [tel, pr, av, ap] = await Promise.all([
      kalki().get<Telemetry>('/api/system/telemetry'),
      kalki().get<{ processes?: Proc[] }>('/api/system/processes'),
      kalki().get<Record<string, unknown>>('/api/antivirus/status'),
      kalki().post<{ pending?: ApprovalItem[] }>('/api/approvals/list', {}),
    ])
    if (tel.ok) setTelemetry(tel.data)
    if (pr.ok && Array.isArray(pr.data?.processes)) setProcs(pr.data.processes)
    if (av.ok) setAvStatus(av.data)
    if (ap.ok && Array.isArray(ap.data?.pending)) setApprovals(ap.data.pending)
  }, [ready])

  useEffect(() => {
    void load()
    const id = setInterval(() => { void load() }, 6000)
    return () => clearInterval(id)
  }, [load])

  const runScan = async (endpoint: '/api/antivirus/scan/quick' | '/api/antivirus/scan/processes', label: string) => {
    play('tick')
    setScanning(true)
    setScanResult(`Running ${label}…`)
    const r = await kalki().post<Record<string, unknown>>(endpoint, {})
    setScanning(false)
    if (r.ok) {
      const summary = String(r.data?.summary || r.data?.message || (Number(r.data?.threats_found ?? 0) === 0 ? `${label} clean — 0 threats detected.` : `${label}: ${r.data?.threats_found} findings.`))
      setScanResult(summary)
    } else {
      setScanResult(`${label} couldn't complete.`)
    }
    await load()
  }

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-10 py-8 kl-content-in">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="m-0 font-display text-[26px] font-semibold text-text">System & Security</h1>
            <p className="mt-1 text-[13px] text-mut">{telemetry?.hostname || 'This PC'} · live resource telemetry, processes and protection.</p>
          </div>
          <button type="button" onClick={() => { play('tick'); void load() }}
            className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay">
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        <div className="rule-b mb-6 flex gap-2">
          <button type="button" onClick={() => setTab('workbench')}
            className={`relative inline-flex items-center gap-2 px-4 py-2 text-[13px] ${tab === 'workbench' ? 'text-text' : 'text-mut hover:text-t2'}`}>
            <Activity size={14} /> Telemetry & Processes
            {tab === 'workbench' && <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-fil" />}
          </button>
          <button type="button" onClick={() => setTab('security')}
            className={`relative inline-flex items-center gap-2 px-4 py-2 text-[13px] ${tab === 'security' ? 'text-text' : 'text-mut hover:text-t2'}`}>
            <Shield size={14} /> Protection & Approvals {approvals.length > 0 && `(${approvals.length})`}
            {tab === 'security' && <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-fil" />}
          </button>
        </div>

        {tab === 'workbench' && (
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="glass-card p-4">
                <div className="mb-2 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-faint"><Cpu size={13} /> CPU</div>
                <div className="font-mono text-[24px] font-semibold text-text">{Math.round(telemetry?.cpu_percent ?? 0)}%</div>
              </div>
              <div className="glass-card p-4">
                <div className="mb-2 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-faint"><Activity size={13} /> Memory</div>
                <div className="font-mono text-[24px] font-semibold text-text">{Math.round(telemetry?.memory?.percent ?? 0)}%</div>
                <div className="mt-1 text-[12px] text-mut">{telemetry?.memory ? `${(telemetry.memory.used_mb / 1024).toFixed(1)} / ${(telemetry.memory.total_mb / 1024).toFixed(1)} GB` : ''}</div>
              </div>
              <div className="glass-card p-4">
                <div className="mb-2 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-wider text-faint"><HardDrive size={13} /> Disk</div>
                <div className="font-mono text-[24px] font-semibold text-text">{Math.round(telemetry?.disk?.percent ?? 0)}%</div>
                <div className="mt-1 text-[12px] text-mut">{telemetry?.disk ? `${telemetry.disk.used_gb} / ${telemetry.disk.total_gb} GB` : ''}</div>
              </div>
            </div>

            <div className="surface-soft overflow-hidden rounded-2xl">
              <div className="rule-b flex items-center justify-between px-4 py-2.5 font-mono text-[10.5px] uppercase tracking-wider text-faint">
                <span>Top processes by RAM</span>
                <span>Memory / Action</span>
              </div>
              <div className="divide-subtle">
                {procs.slice(0, 20).map((p) => (
                  <div key={`${p.pid}-${p.name}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate text-text">{p.name}</span>
                    <span className="font-mono text-[11px] text-faint">PID {p.pid}</span>
                    <span className="w-20 text-right font-mono text-[12px] text-mut">{p.mem_mb} MB</span>
                    <button
                      type="button"
                      title={confirmKillPid === p.pid ? 'Click again to confirm process termination' : 'Terminate process'}
                      onClick={() => {
                        play('tick')
                        if (confirmKillPid === p.pid) {
                          setConfirmKillPid(null)
                          void kalki().post('/api/system/process/kill', { pid: p.pid }).then(load)
                        } else {
                          setConfirmKillPid(p.pid)
                          setTimeout(() => setConfirmKillPid((cur) => (cur === p.pid ? null : cur)), 3500)
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] transition ${
                        confirmKillPid === p.pid ? 'bg-dng text-white font-medium' : 'text-mut hover:bg-dng/15 hover:text-dng'
                      }`}
                    >
                      <Skull size={13} />
                      {confirmKillPid === p.pid && <span>Confirm</span>}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'security' && (
          <div className="space-y-6">
            <div className="glass-card flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-ok/15 text-ok"><ShieldCheck size={18} /></span>
                <div>
                  <div className="text-[14.5px] font-medium text-text">Local Protection</div>
                  <div className="text-[12.5px] text-mut">
                    {avStatus ? `Quarantined: ${String(avStatus.quarantine_count ?? 0)} · Watchers active` : 'Checking protection status…'}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <button type="button" disabled={scanning} onClick={() => void runScan('/api/antivirus/scan/processes', 'Process scan')}
                  className="kl-btn-press rounded-xl bg-raised px-3.5 py-2 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">
                  Scan processes
                </button>
                <button type="button" disabled={scanning} onClick={() => void runScan('/api/antivirus/scan/quick', 'Quick scan')}
                  className="kl-btn-press rounded-xl bg-fil px-3.5 py-2 text-[12.5px] font-medium text-on-fil disabled:opacity-40">
                  Quick scan
                </button>
              </div>
            </div>

            {scanResult && (
              <div role="status" className="surface-soft rounded-xl px-4 py-2.5 text-[13px] text-t2">{scanResult}</div>
            )}

            <section>
              <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-faint">Pending approvals</h2>
              {approvals.length === 0 ? (
                <div className="surface-soft rounded-2xl p-6 text-center text-[13px] text-mut">
                  No actions awaiting your confirmation.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {approvals.map((a) => (
                    <div key={a.id} className="glass-card flex items-center justify-between gap-4 p-4">
                      <span className="text-[13.5px] text-text">{a.description}</span>
                      <div className="flex shrink-0 gap-2">
                        <button type="button" onClick={() => void kalki().post('/api/approvals/decide', { id: a.id, decision: 'approve' }).then(load)}
                          className="inline-flex items-center gap-1 rounded-lg bg-fil px-3 py-1.5 text-[12px] font-medium text-on-fil">
                          <Check size={12} /> Approve
                        </button>
                        <button type="button" onClick={() => void kalki().post('/api/approvals/decide', { id: a.id, decision: 'deny' }).then(load)}
                          className="surface-pill inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[12px] text-t2">
                          <X size={12} /> Deny
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
