import { useState, type Dispatch, type SetStateAction } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { kalki, type Prefs } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { AI_SECRET_ROWS, STYLE_PRESETS, type Values } from './settingsData'
import { CommaListRow, Group, NumberInputRow, Row, SecretRow, Segmented, TextInputRow, Toggle, stringList } from './SettingsControls'

export function AiTab({
  values,
  prefs,
  persona,
  humor,
  length,
  notes,
  setNotes,
  secretStatus,
  keyDrafts,
  setKeyDrafts,
  vaultConfiguredCount,
  save,
  saveSecretKey,
  clearSecretKey,
}: {
  values: Values
  prefs: Prefs
  persona: string
  humor: number
  length: string
  notes: string
  setNotes: Dispatch<SetStateAction<string>>
  secretStatus: Record<string, boolean>
  keyDrafts: Record<string, string>
  setKeyDrafts: Dispatch<SetStateAction<Record<string, string>>>
  vaultConfiguredCount: number
  save: (patch: Values, message?: string) => Promise<boolean>
  saveSecretKey: (key: string, label: string, val: string) => Promise<void>
  clearSecretKey: (key: string, label: string) => Promise<void>
}) {
  const [connResult, setConnResult] = useState('')
  const [previewSample, setPreviewSample] = useState('')
  const [previewBusy, setPreviewBusy] = useState(false)
  const [showKeyVault, setShowKeyVault] = useState(false)

  const vipSenders = stringList(values.EMAIL_VIP_SENDERS, [])

  return (
    <div className="kl-content-in">
      <Group title="Personality & Conversation">
        <Row title="Persona" hint={persona === 'savage' ? 'Badass Pro Max — fearless swagger, lethal wit, zero fluff across every language.' : persona === 'calm' ? 'Laid-back and low-key. Says what matters.' : 'Warm, encouraging and on your side.'}>
          <Segmented label="Persona" value={persona} options={[['buddy', 'Buddy'], ['savage', 'Savage'], ['calm', 'Calm']]}
            onChange={(v) => void save({ PERSONA: v, ROAST_MODE: v === 'savage' }, 'Persona saved')} />
        </Row>
        <Row title="Style preset" hint="Fine-tunes tone & formatting across workspaces.">
          <select
            aria-label="Style preset"
            value={String(values.STYLE_PRESET ?? '')}
            onChange={(e) => void save({ STYLE_PRESET: e.target.value }, 'Style preset saved')}
            className="rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] capitalize text-text outline-none"
          >
            <option value="">Persona pure (Default)</option>
            {STYLE_PRESETS.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
          </select>
        </Row>
        <Row title="Humour" hint="Slide between strictly serious (0), balanced wit (1), and expressive playfulness (2).">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={2}
              step={1}
              aria-label="Humour slider"
              value={humor}
              onChange={(e) => void save({ HUMOR_LEVEL: Number(e.target.value) }, 'Humour saved')}
              className="w-32 accent-[var(--color-fil)]"
            />
            <span className="w-14 text-right font-mono text-[11.5px] text-t2">
              {humor === 0 ? 'None' : humor === 1 ? 'Light' : 'High'}
            </span>
          </div>
        </Row>
        <Row title="Reply length" hint="How much KALKI says when it answers.">
          <Segmented label="Reply length" value={length} options={[['short', 'Short'], ['normal', 'Normal'], ['detailed', 'Detailed']]}
            onChange={(v) => void save({ REPLY_LENGTH: v }, 'Reply length saved')} />
        </Row>
        <Row title="Proactive interactions" hint="Allow KALKI to offer contextual check-ins when a focus timer or milestone finishes.">
          <Toggle label="Proactive interactions" on={values.PROACTIVE_INTERACTIONS !== false}
            onChange={(v) => void save({ PROACTIVE_INTERACTIONS: v })} />
        </Row>
        <Row title="Welcome back line" hint="Say something when you reopen the window. In Savage mode it's a roast. Off by default.">
          <Toggle label="Welcome back line" on={values.WELCOME_BACK_GREETING === true}
            onChange={(v) => void save({ WELCOME_BACK_GREETING: v }, v ? 'Welcome back line on' : 'Welcome back line off')} />
        </Row>
        <NumberInputRow
          title="Conversation memory window"
          hint="How many recent turns (2–500) KALKI keeps in active chat context."
          label="Max conversation history"
          value={Number(values.MAX_HISTORY ?? 20)}
          min={2}
          max={500}
          suffix="turns"
          onCommit={(v) => { if (v !== null) void save({ MAX_HISTORY: v }, 'History window saved') }}
        />
        <div className="rule-b py-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <label htmlFor="notes" className="text-[13.5px] text-text">Your notes & custom instructions</label>
              <div className="mt-0.5 text-[12px] text-mut">Anything KALKI should follow or avoid. Up to 800 characters.</div>
            </div>
            <span className="font-mono text-[11px] text-faint">{notes.length}/800</span>
          </div>
          <textarea id="notes" rows={3} maxLength={800} value={notes} onChange={(e) => setNotes(e.target.value)}
            className="w-full resize-none rounded-lg border border-line bg-inset px-3 py-2 text-[13px] leading-5 text-text outline-none focus:border-lst" />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={previewBusy}
              onClick={() => {
                play('tick')
                setPreviewBusy(true)
                void kalki().post<{ ok?: boolean; preview?: string }>('/api/personality/preview', {
                  persona,
                  humor,
                  replyLength: length,
                  stylePreset: String(values.STYLE_PRESET ?? ''),
                  language: String(values.STT_LANGUAGE || 'en-IN'),
                  notes,
                }).then((r) => {
                  setPreviewBusy(false)
                  if (r.ok && r.data?.preview) setPreviewSample(r.data.preview)
                })
              }}
              className="surface-pill rounded-lg px-3 py-1 text-[12px] text-t2 hover:text-text"
            >
              {previewBusy ? 'Generating…' : 'Preview voice & tone'}
            </button>
            <button
              type="button"
              onClick={() => setNotes(String(values.BEHAVIOR_NOTES ?? ''))}
              className="surface-pill rounded-lg px-3 py-1 text-[12px] text-mut hover:text-text"
            >
              Revert
            </button>
            <button
              type="button"
              onClick={() => void save({ BEHAVIOR_NOTES: notes }, 'Notes saved')}
              className="rounded-lg bg-fil px-3.5 py-1 text-[12px] font-semibold text-on-fil"
            >
              Save Notes
            </button>
          </div>
          {previewSample && (
            <div className="rounded-xl border border-fil/30 bg-fil/8 px-3.5 py-2.5 text-[12.5px] text-text">
              <span className="mr-1.5 font-mono text-[10px] uppercase tracking-wider text-fil">Sample reply:</span>
              {previewSample}
            </div>
          )}
        </div>
      </Group>

      <Group title="Models & Routing">
        <Row title="Chat model route" hint="Auto picks per message. Fast favours quick replies, Reasoning favours the strongest model, Local uses Ollama on this PC.">
          <Segmented label="Chat model route" value={String(values.MODEL_CHAT || 'auto')}
            options={[['auto', 'Auto'], ['fast', 'Fast'], ['smart', 'Reasoning'], ['local', 'Local Ollama']]}
            onChange={(v) => void save({ MODEL_CHAT: v }, 'Chat model route saved')} />
        </Row>
        <TextInputRow
          title="Local Ollama URL"
          hint="Local Ollama endpoint used when routing to Local Ollama."
          label="Local Ollama URL"
          value={String(values.OLLAMA_URL || 'http://127.0.0.1:11434')}
          placeholder="http://127.0.0.1:11434"
          mono
          widthClass="w-60"
          onCommit={(v) => void save({ OLLAMA_URL: v }, 'Ollama URL saved')}
        />
        <Row title="Image generation provider" hint="Used in Creative -> Designs. Canvas Studio works even when unconfigured.">
          <Segmented
            label="Image generation provider"
            value={String(values.IMAGE_PROVIDER || 'auto') === 'local' ? 'comfyui' : String(values.IMAGE_PROVIDER || 'auto')}
            options={[['auto', 'Auto'], ['openai', 'OpenAI'], ['gemini', 'Gemini'], ['replicate', 'Replicate'], ['comfyui', 'Local ComfyUI']]}
            onChange={(v) => void save({ IMAGE_PROVIDER: v }, 'Image provider saved')}
          />
        </Row>
        {(String(values.IMAGE_PROVIDER || 'auto') === 'comfyui' || String(values.IMAGE_PROVIDER || 'auto') === 'local') && (
          <TextInputRow
            title="Local ComfyUI URL"
            hint="ComfyUI / local image endpoint (default http://127.0.0.1:8188)."
            label="Local ComfyUI URL"
            value={String(values.LOCAL_IMAGE_URL || 'http://127.0.0.1:8188')}
            placeholder="http://127.0.0.1:8188"
            mono
            widthClass="w-60"
            onCommit={(v) => void save({ LOCAL_IMAGE_URL: v }, 'Local image URL saved')}
          />
        )}
        <Row title="Verify service connections" hint={connResult || 'Test Groq AI connectivity and inspect Google / Spotify configuration.'}>
          <button
            type="button"
            onClick={() => {
              play('tick')
              setConnResult('Checking…')
              void kalki().get<{ ok?: boolean; groq?: string; google?: string; spotify?: string; error?: string }>('/api/settings/test').then((r) => {
                if (!r.ok) { setConnResult('Connection test failed.'); return }
                if (r.data?.ok) setConnResult(`Groq: ${r.data.groq} · Google: ${r.data.google} · Spotify: ${r.data.spotify}`)
                else setConnResult(r.data?.error || 'Groq check failed')
              })
            }}
            className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay"
          >
            Test connections
          </button>
        </Row>
      </Group>

      {prefs.labsEnabled && <Group title="Integrations & mail">
        <Row
          title="Integration credentials & mail server"
          hint={`${vaultConfiguredCount} saved, encrypted on this PC. Only needed for Spotify, Google Calendar, GitHub or your own mail server.`}
        >
          <button
            type="button"
            aria-expanded={showKeyVault}
            onClick={() => { play('tick'); setShowKeyVault((v) => !v) }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12.5px] font-medium text-t2 hover:bg-overlay"
          >
            {showKeyVault ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {showKeyVault ? 'Hide' : 'Set up integrations & mail'}
          </button>
        </Row>
        {showKeyVault && (
          <div>
            {AI_SECRET_ROWS.map(([key, label, hint]) => (
              <SecretRow
                key={key}
                secretKey={key}
                label={label}
                hint={hint}
                isSet={Boolean(secretStatus[key])}
                draft={keyDrafts[key] ?? ''}
                placeholder="Paste API key…"
                onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
                onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
                onClear={(k, lbl) => void clearSecretKey(k, lbl)}
              />
            ))}
            <TextInputRow
              title="Spotify Client ID"
              hint="From Spotify Developer Dashboard."
              label="Spotify Client ID"
              value={String(values.SPOTIFY_CLIENT_ID ?? '')}
              placeholder="Spotify client ID"
              mono
              onCommit={(v) => void save({ SPOTIFY_CLIENT_ID: v }, 'Spotify Client ID saved')}
            />
            <SecretRow
              secretKey="SPOTIFY_CLIENT_SECRET"
              label="Spotify Client Secret"
              hint="Stored in the encrypted vault."
              isSet={Boolean(secretStatus.SPOTIFY_CLIENT_SECRET)}
              draft={keyDrafts.SPOTIFY_CLIENT_SECRET ?? ''}
              onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
              onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
              onClear={(k, lbl) => void clearSecretKey(k, lbl)}
            />
            <TextInputRow
              title="Spotify Redirect URI"
              hint="Must match your Spotify app dashboard redirect URI."
              label="Spotify Redirect URI"
              value={String(values.SPOTIFY_REDIRECT_URI || 'http://127.0.0.1:8889/callback')}
              placeholder="http://127.0.0.1:8889/callback"
              mono
              widthClass="w-64"
              onCommit={(v) => void save({ SPOTIFY_REDIRECT_URI: v }, 'Spotify Redirect URI saved')}
            />
            <TextInputRow
              title="Google Client ID"
              hint="OAuth desktop client ID for Google Calendar."
              label="Google Client ID"
              value={String(values.GOOGLE_CLIENT_ID ?? '')}
              placeholder="Google client ID"
              mono
              onCommit={(v) => void save({ GOOGLE_CLIENT_ID: v }, 'Google Client ID saved')}
            />
            <SecretRow
              secretKey="GOOGLE_CLIENT_SECRET"
              label="Google Client Secret"
              hint="Stored in the encrypted vault."
              isSet={Boolean(secretStatus.GOOGLE_CLIENT_SECRET)}
              draft={keyDrafts.GOOGLE_CLIENT_SECRET ?? ''}
              onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
              onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
              onClear={(k, lbl) => void clearSecretKey(k, lbl)}
            />
            <TextInputRow
              title="Google Project ID"
              label="Google Project ID"
              value={String(values.GOOGLE_PROJECT_ID ?? '')}
              placeholder="my-kalki-project"
              mono
              onCommit={(v) => void save({ GOOGLE_PROJECT_ID: v }, 'Google Project ID saved')}
            />
            <TextInputRow
              title="Email address"
              hint="Used for inbox digests and sending replies."
              label="Email address"
              value={String(values.EMAIL_ADDRESS ?? '')}
              placeholder="you@example.com"
              maxLength={320}
              onCommit={(v) => void save({ EMAIL_ADDRESS: v }, 'Email address saved')}
            />
            <SecretRow
              secretKey="EMAIL_APP_PASSWORD"
              label="Email app password"
              hint="App-specific password stored in the encrypted vault."
              isSet={Boolean(secretStatus.EMAIL_APP_PASSWORD)}
              draft={keyDrafts.EMAIL_APP_PASSWORD ?? ''}
              placeholder="App password…"
              onDraftChange={(k, val) => setKeyDrafts((d) => ({ ...d, [k]: val }))}
              onSave={(k, lbl, val) => void saveSecretKey(k, lbl, val)}
              onClear={(k, lbl) => void clearSecretKey(k, lbl)}
            />
            <TextInputRow
              title="IMAP server"
              hint="Incoming mail server hostname (default imap.gmail.com)."
              label="IMAP server"
              value={String(values.IMAP_SERVER ?? 'imap.gmail.com')}
              placeholder="imap.gmail.com"
              maxLength={255}
              mono
              onCommit={(v) => void save({ IMAP_SERVER: v }, 'IMAP server saved')}
            />
            <NumberInputRow
              title="IMAP port"
              hint="SSL IMAP port (default 993)."
              label="IMAP port"
              value={Number(values.IMAP_PORT ?? 993)}
              min={1}
              max={65535}
              onCommit={(v) => { if (v !== null) void save({ IMAP_PORT: v }, 'IMAP port saved') }}
            />
            <TextInputRow
              title="SMTP server"
              hint="Outgoing mail server hostname (e.g., smtp.gmail.com)."
              label="SMTP server"
              value={String(values.SMTP_SERVER ?? '')}
              placeholder="smtp.gmail.com"
              maxLength={255}
              mono
              onCommit={(v) => void save({ SMTP_SERVER: v }, 'SMTP server saved')}
            />
            <NumberInputRow
              title="SMTP port"
              hint="STARTTLS SMTP port (default 587)."
              label="SMTP port"
              value={Number(values.SMTP_PORT ?? 587)}
              min={1}
              max={65535}
              onCommit={(v) => { if (v !== null) void save({ SMTP_PORT: v }, 'SMTP port saved') }}
            />
            <CommaListRow
              title="VIP email senders"
              hint="Comma-separated addresses or domains highlighted as urgent VIP mail."
              label="VIP email senders"
              items={vipSenders}
              placeholder="boss@company.com, alerts@bank.com"
              onCommit={(next) => void save({ EMAIL_VIP_SENDERS: next }, 'VIP senders saved')}
            />
          </div>
        )}
      </Group>}
    </div>
  )
}
