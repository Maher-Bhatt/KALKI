import type { Dispatch, SetStateAction } from 'react'
import { kalki, type Prefs } from '@/lib/bridge'
import type { Page } from '@/components/Shell'
import type { Values } from './settingsData'
import { CommaListRow, Group, NumberInputRow, Row, Toggle, stringList } from './SettingsControls'

export function LabsTab({
  prefs,
  values,
  setPref,
  save,
  openLabPage,
}: {
  prefs: Prefs
  values: Values
  setPref: (patch: Partial<Prefs>, message?: string) => Promise<void>
  save: (patch: Values, message?: string) => Promise<boolean>
  openLabPage: (page: Page) => void
}) {
  const verifiedDomains = stringList(values.VERIFIED_SCAN_DOMAINS, [])

  return (
    <div className="kl-content-in">
      <Group title="Labs & Authorized Security Auditing">
        <Row title="Enable Labs" hint="Show Designs, Activities, Analytics, Routines, Shield, Rage Lock and extra integrations.">
          <Toggle label="Enable Labs" on={prefs.labsEnabled} onChange={(enabled) => void setPref({ labsEnabled: enabled })} />
        </Row>
        <Row
          title="Security Labs active scanning"
          hint="Allow defensive port scans, subdomain checks, and attack surface audits on loopback or explicitly verified owned domains."
        >
          <Toggle
            label="Security Labs active scanning"
            on={Boolean(values.SECURITY_LABS_ENABLED)}
            onChange={(v) => void save({ SECURITY_LABS_ENABLED: v }, v ? 'Security Labs enabled' : 'Security Labs disabled')}
          />
        </Row>
        <CommaListRow
          title="Verified scan domains"
          hint="Comma-separated owned domains/IPs (e.g. example.com, *.staging.local) permitted for Security Labs audits alongside localhost."
          label="Verified scan domains"
          items={verifiedDomains}
          placeholder="example.com, *.internal.local"
          onCommit={(next) => void save({ VERIFIED_SCAN_DOMAINS: next }, 'Verified scan domains saved')}
        />
        {prefs.labsEnabled && (
          <Row title="Shield dashboard" hint="Manage Windows security diagnostics, live protection, and defensive Cyber Toolkit.">
            <button type="button" className="rounded-lg bg-raised px-3 py-1.5 text-t2" onClick={() => openLabPage('system')}>Open Shield</button>
          </Row>
        )}
      </Group>
    </div>
  )
}

export function PrivacyTab({
  values,
  prefs,
  setPrefs,
  save,
}: {
  values: Values
  prefs: Prefs
  setPrefs: Dispatch<SetStateAction<Prefs | null>>
  save: (patch: Values, message?: string) => Promise<boolean>
}) {
  const screenTimeExcluded = stringList(values.SCREEN_TIME_EXCLUDED, [])

  return (
    <div className="kl-content-in">
      <Group title="Permissions & Safety">
        <Row title="Screen awareness permission" hint="Allow KALKI to inspect your active window and screen when asked.">
          <Toggle label="Screen awareness" on={values.ALLOW_SCREEN_AWARENESS !== false}
            onChange={(v) => void save({ ALLOW_SCREEN_AWARENESS: v })} />
        </Row>
        <Row title="Camera access permission" hint="Optional permission for future camera workflows (disabled by default).">
          <Toggle label="Camera access" on={Boolean(values.CAMERA_ACCESS_ENABLED)}
            onChange={(v) => void save({ CAMERA_ACCESS_ENABLED: v })} />
        </Row>
        <Row title="Strict integration confirmation" hint="Require explicit confirmation before consequential external actions (go-live, email send, moderation).">
          <Toggle label="Strict integration confirmation" on={values.INTEGRATION_PERMISSIONS_STRICT !== false}
            onChange={(v) => void save({ INTEGRATION_PERMISSIONS_STRICT: v })} />
        </Row>
        <Row title="Confirm dangerous actions" hint="Require approval before shutdown, restart, file deletion, or destructive workflows.">
          <Toggle label="Confirm dangerous actions" on={values.REQUIRE_DANGEROUS_CONFIRMATION !== false}
            onChange={(v) => void save({ REQUIRE_DANGEROUS_CONFIRMATION: v })} />
        </Row>
        {prefs.labsEnabled && <Row title="Allow local workflow scripts" hint="WARNING: Unsandboxed host execution — permitted scripts and commands run with your Windows user privileges after explicit confirmation. Disabled by default.">
          <Toggle label="Allow host code execution" on={Boolean(values.ALLOW_HOST_CODE_EXECUTION)}
            onChange={(v) => void save({ ALLOW_HOST_CODE_EXECUTION: v })} />
        </Row>}
        <Row title="Mood lock protection" hint="Warn and lock Windows if repeated abusive prompts cross the safety threshold.">
          <Toggle label="Mood lock protection" on={values.MOOD_LOCK_ENABLED !== false}
            onChange={(v) => void save({ MOOD_LOCK_ENABLED: v })} />
        </Row>
      </Group>

      <Group title="Data Retention & Screen Time">
        <Row title="Track local screen time" hint="Records only foreground app names and durations locally on this PC (never window titles or URLs). Enabled by default; pause, exclude apps, or clear anytime.">
          <Toggle label="Screen time tracking" on={values.SCREEN_TIME_ENABLED !== false}
            onChange={(v) => void save({ SCREEN_TIME_ENABLED: v })} />
        </Row>
        <CommaListRow
          title="Excluded screen time apps"
          hint="Comma-separated app names excluded from local screen time logs."
          label="Screen time excluded apps"
          items={screenTimeExcluded}
          placeholder="keepass.exe, private-app.exe"
          onCommit={(next) => void save({ SCREEN_TIME_EXCLUDED: next }, 'Excluded apps saved')}
        />
        <NumberInputRow
          title="Screen time retention"
          hint="Days to keep local screen time logs before pruning (1–365)."
          label="Screen time retention days"
          value={Number(values.SCREEN_TIME_RETENTION_DAYS ?? 30)}
          min={1}
          max={365}
          suffix="days"
          onCommit={(v) => { if (v !== null) void save({ SCREEN_TIME_RETENTION_DAYS: v }, 'Retention saved') }}
        />
        <Row title="Vision recall memory" hint="Index periodic screen snapshots locally so you can ask what was on screen earlier.">
          <Toggle label="Vision recall" on={Boolean(values.VISION_RECALL_ENABLED)}
            onChange={(v) => void save({ VISION_RECALL_ENABLED: v })} />
        </Row>
        <NumberInputRow
          title="Vision recall retention"
          hint="Days to keep local vision recall records (1–3650)."
          label="Vision retention days"
          value={Number(values.VISION_RETENTION_DAYS ?? 7)}
          min={1}
          max={3650}
          suffix="days"
          onCommit={(v) => { if (v !== null) void save({ VISION_RETENTION_DAYS: v }, 'Vision retention saved') }}
        />
        <Row title="Engine diagnostics" hint="If configured, Sentry and PostHog can receive diagnostics with a device identifier. Restart KALKI after changing this setting. This does not enable model training.">
          <Toggle label="Engine diagnostics" on={Boolean(values.TELEMETRY_ENABLED)}
            onChange={(v) => void save({ TELEMETRY_ENABLED: v })} />
        </Row>
        <Row title="Share anonymous usage counts" hint="Send setup, activity, command outcome and crash counts to KALKI. These events exclude chat text, audio and file paths. You can stop sharing at any time.">
          <Toggle label="Share anonymous usage counts" on={prefs?.usageTelemetry === true}
            onChange={(v) => void kalki().prefs.set({ usageTelemetry: v }).then(setPrefs)} />
        </Row>
      </Group>
    </div>
  )
}
