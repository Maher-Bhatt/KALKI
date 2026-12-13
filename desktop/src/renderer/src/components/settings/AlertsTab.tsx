import type { Values } from './settingsData'
import { ALERT_ROWS } from './settingsData'
import { Group, NumberInputRow, Row, Toggle } from './SettingsControls'

export function AlertsTab({
  values,
  save,
}: {
  values: Values
  save: (patch: Values, message?: string) => Promise<boolean>
}) {
  return (
    <div className="kl-content-in">
      <Group title="Master & Quiet Hours">
        <Row title="Proactive alerts & notifications" hint="Master switch for background chimes, spoken alerts, and oversight notices.">
          <Toggle
            label="Alerts enabled"
            on={values.ALERTS_ENABLED !== false}
            onChange={(v) => void save({ ALERTS_ENABLED: v }, v ? 'Alerts enabled' : 'Alerts paused')}
          />
        </Row>
        <Row title="Suppress sounds in games & fullscreen" hint="Automatically silences proactive chimes and voice alerts during fullscreen apps or presentations.">
          <Toggle label="Suppress sounds in games & fullscreen" on={values.QUIET_ON_FULLSCREEN !== false}
            onChange={(v) => void save({ QUIET_ON_FULLSCREEN: v })} />
        </Row>
        <Row title="Quiet hours" hint="Mute scheduled background chimes and spoken notifications overnight.">
          <Toggle label="Quiet hours" on={Boolean(values.QUIET_HOURS_ENABLED)}
            onChange={(v) => void save({ QUIET_HOURS_ENABLED: v })} />
        </Row>
        {Boolean(values.QUIET_HOURS_ENABLED) && (
          <Row title="Quiet schedule" hint="24-hour window (HH:MM) during which background alerts stay silent.">
            <div className="flex items-center gap-2">
              <input
                type="time"
                aria-label="Quiet hours start"
                value={String(values.QUIET_HOURS_START || '22:30')}
                onChange={(e) => void save({ QUIET_HOURS_START: e.target.value }, 'Quiet hours updated')}
                className="rounded-lg border border-line bg-inset px-2.5 py-1 font-mono text-[12px] text-text outline-none"
              />
              <span className="text-[12px] text-mut">to</span>
              <input
                type="time"
                aria-label="Quiet hours end"
                value={String(values.QUIET_HOURS_END || '07:30')}
                onChange={(e) => void save({ QUIET_HOURS_END: e.target.value }, 'Quiet hours updated')}
                className="rounded-lg border border-line bg-inset px-2.5 py-1 font-mono text-[12px] text-text outline-none"
              />
            </div>
          </Row>
        )}
      </Group>

      <Group title="8-Channel Notification Matrix">
        <div className="rule-b grid grid-cols-[1fr_72px_72px] items-center pb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
          <span>Channel</span>
          <span className="text-center">Sound</span>
          <span className="text-center">Speak</span>
        </div>
        {ALERT_ROWS.map(([key, label, hint]) => {
          const soundKey = `NOTIFY_${key}_SOUND`
          const speakKey = `NOTIFY_${key}_SPEAK`
          const soundOn = values[soundKey] !== false
          const speakOn = values[speakKey] !== false
          return (
            <div key={key} className="rule-b grid grid-cols-[1fr_72px_72px] items-center gap-2 py-3.5">
              <div>
                <div className="text-[13.5px] text-text">{label}</div>
                <div className="text-[12px] text-mut">{hint}</div>
              </div>
              <div className="flex justify-center">
                <Toggle label={`${label} sound`} on={soundOn} onChange={(v) => void save({ [soundKey]: v })} />
              </div>
              <div className="flex justify-center">
                <Toggle label={`${label} speak`} on={speakOn} onChange={(v) => void save({ [speakKey]: v })} />
              </div>
            </div>
          )
        })}
      </Group>

      <Group title="System Health Thresholds">
        <Row title="CPU load alerts" hint="Speak a warning when sustained CPU usage crosses the threshold.">
          <Toggle
            label="CPU alerts"
            on={Boolean(values.CPU_ALERTS_ENABLED)}
            onChange={(v) => void save({ CPU_ALERTS_ENABLED: v })}
          />
        </Row>
        <NumberInputRow
          title="High CPU threshold"
          hint="Percentage (0–100%) that triggers a CPU load alert."
          label="CPU high percent"
          value={Number(values.CPU_HIGH_PCT ?? 95)}
          min={0}
          max={100}
          suffix="%"
          onCommit={(v) => { if (v !== null) void save({ CPU_HIGH_PCT: v }, 'CPU threshold saved') }}
        />
        <NumberInputRow
          title="High RAM threshold"
          hint="Percentage (0–100%) that triggers a memory warning."
          label="RAM high percent"
          value={Number(values.RAM_HIGH_PCT ?? 90)}
          min={0}
          max={100}
          suffix="%"
          onCommit={(v) => { if (v !== null) void save({ RAM_HIGH_PCT: v }, 'RAM threshold saved') }}
        />
        <NumberInputRow
          title="Low disk threshold"
          hint="Minimum free space on C:\ in GB before alerting."
          label="Disk low GB"
          value={Number(values.DISK_LOW_GB ?? 5)}
          min={1}
          max={1000}
          suffix="GB"
          onCommit={(v) => { if (v !== null) void save({ DISK_LOW_GB: v }, 'Disk threshold saved') }}
        />
        <NumberInputRow
          title="Low battery threshold"
          hint="Battery percentage (0–100%) for standard low-battery alert."
          label="Battery low percent"
          value={Number(values.BATTERY_LOW_PCT ?? 20)}
          min={0}
          max={100}
          suffix="%"
          onCommit={(v) => { if (v !== null) void save({ BATTERY_LOW_PCT: v }, 'Battery threshold saved') }}
        />
        <NumberInputRow
          title="Critical battery threshold"
          hint="Battery percentage (0–100%) for urgent low-battery alert."
          label="Battery critical percent"
          value={Number(values.BATTERY_CRITICAL_PCT ?? 10)}
          min={0}
          max={100}
          suffix="%"
          onCommit={(v) => { if (v !== null) void save({ BATTERY_CRITICAL_PCT: v }, 'Critical threshold saved') }}
        />
      </Group>
    </div>
  )
}
