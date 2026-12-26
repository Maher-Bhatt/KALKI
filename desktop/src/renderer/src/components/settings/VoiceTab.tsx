import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { RefreshCw, Volume2, VolumeX } from 'lucide-react'
import { kalki, type Prefs } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { speak } from '@/audio/speech'
import { probeMicrophone } from '@/audio/voiceEngine'
import { LANGUAGES, TEST_VOICE_LINES, type LanguageVoice, type Values, type VoiceCatalogItem } from './settingsData'
import { CommaListRow, Group, Row, Segmented, TextInputRow, Toggle, stringList } from './SettingsControls'

export function VoiceTab({
  values,
  prefs,
  persona,
  voiceCatalog,
  voicePlan: _voicePlan,
  langVoices,
  setLangVoices,
  save,
  setPref,
  flash,
}: {
  values: Values
  prefs: Prefs
  persona: string
  voiceCatalog: VoiceCatalogItem[]
  voicePlan: string
  langVoices: { language: string; picked: string; auto: string; options: LanguageVoice[] }
  setLangVoices: Dispatch<SetStateAction<{ language: string; picked: string; auto: string; options: LanguageVoice[] }>>
  save: (patch: Values, message?: string) => Promise<boolean>
  setPref: (patch: Partial<Prefs>, message?: string) => Promise<void>
  flash: (text: string) => void
}) {
  const [testingVoice, setTestingVoice] = useState(false)
  const [capturingTarget, setCapturingTarget] = useState<'talk' | 'copilot' | null>(null)
  const capturing = capturingTarget === 'talk'
  const capturingCopilot = capturingTarget === 'copilot'
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([])
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([])
  const [micDiag, setMicDiag] = useState<{ status: 'idle' | 'testing' | 'ok' | 'error'; detail: string }>({
    status: 'idle',
    detail: '',
  })

  const refreshDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      setInputs(list.filter((d) => d.kind === 'audioinput'))
      setOutputs(list.filter((d) => d.kind === 'audiooutput'))
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    void refreshDevices()
  }, [refreshDevices])

  const toggleWakeWord = async (on: boolean) => {
    await setPref({ wakeWordEnabled: on }, on ? 'Wake word on' : 'Push-to-talk active')
    await save({ LISTEN_MODE: on ? 'always' : 'push' }, on ? 'Wake word enabled' : 'Push-to-talk saved')
    await kalki().post(on ? '/api/listener/resume' : '/api/listener/pause', {})
  }

  const captureKey = async (target: 'talk' | 'copilot' = 'talk') => {
    setCapturingTarget(target)
    const key = await kalki().prefs.captureKey()
    setCapturingTarget(null)
    if (key) {
      if (target === 'copilot') {
        await setPref({ copilotKey: key }, `Live Copilot shortcut is ${key.label}`)
      } else {
        await setPref({ talkKey: key }, `Talk button is ${key.label}`)
      }
      void kalki().account.sync()
    }
  }

  const wakeWords = stringList(values.WAKE_WORDS, ['hey kalki', 'kalki'])

  return (
    <div className="kl-content-in">
      <Group title="Microphone & Activation">
        <Row title="Microphone" hint="Used when you hold your talk button or use wake word.">
          <div className="flex items-center gap-2">
            <select
              aria-label="Microphone"
              value={prefs.inputDeviceId}
              onChange={(e) => void setPref({ inputDeviceId: e.target.value }, 'Microphone updated')}
              className="max-w-[240px] rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
            >
              <option value="">System default</option>
              {inputs.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Microphone ${i + 1}`}</option>
              ))}
            </select>
            <button type="button" aria-label="Refresh audio devices" onClick={() => void refreshDevices()}
              className="rounded-lg bg-raised p-2 text-mut hover:bg-overlay hover:text-text"><RefreshCw size={13} /></button>
          </div>
        </Row>
        <Row title="Talk button" hint={prefs.hotkeyAvailable === false ? "This PC doesn't allow a global talk button. Click the companion to talk instead." : 'Hold it from any app, say what you need, let go.'}>
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-line px-2.5 py-1 font-mono text-[12px] text-t2">
              {capturing ? 'Press a key…' : prefs.talkKey?.label ?? 'Not set'}
            </span>
            <button type="button" disabled={capturingTarget !== null || prefs.hotkeyAvailable === false} onClick={() => void captureKey('talk')}
              className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">Change</button>
          </div>
        </Row>
        <Row title="Live Copilot shortcut" hint={prefs.hotkeyAvailable === false ? "Global shortcuts aren't available on this PC. Use the Live Copilot button on Home." : 'Press from any app to start or stop screen-seeing Live Copilot.'}>
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-line px-2.5 py-1 font-mono text-[12px] text-t2">
              {capturingCopilot ? 'Press a key…' : prefs.copilotKey?.label ?? 'Not set'}
            </span>
            <button type="button" disabled={capturingTarget !== null || prefs.hotkeyAvailable === false} onClick={() => void captureKey('copilot')}
              className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-40">Change</button>
            {prefs.copilotKey && (
              <button type="button" disabled={capturingTarget !== null} onClick={() => { void setPref({ copilotKey: null }, 'Live Copilot shortcut cleared'); void kalki().account.sync() }}
                className="rounded-lg px-2.5 py-1.5 text-[12px] text-mut hover:text-text disabled:opacity-40">Clear</button>
            )}
          </div>
        </Row>
        <Row title="Listen mode" hint="Push-to-talk keeps the mic idle until pressed; Wake word listens continuously.">
          <Segmented
            label="Listen mode"
            value={String(values.LISTEN_MODE || (prefs.wakeWordEnabled ? 'always' : 'push')) === 'always' ? 'always' : 'push'}
            options={[['push', 'Push-to-talk'], ['always', 'Wake word']]}
            onChange={(mode) => void toggleWakeWord(mode === 'always')}
          />
        </Row>
        <CommaListRow
          title="Wake words"
          hint="Comma-separated phrases that activate KALKI in wake-word mode."
          label="Wake words"
          items={wakeWords}
          minItems={1}
          placeholder="hey kalki, kalki"
          onCommit={(next) => void save({ WAKE_WORDS: next }, 'Wake words saved')}
        />
        <Row title="Speech-to-text engine" hint="Auto picks Groq Whisper online and falls back locally; Vosk works offline.">
          <Segmented
            label="STT engine"
            value={String(values.STT_ENGINE || 'auto')}
            options={[['auto', 'Auto'], ['google', 'Google'], ['vosk', 'Offline Vosk']]}
            onChange={(v) => void save({ STT_ENGINE: v }, 'STT engine saved')}
          />
        </Row>
        <Row
          title="Live Mic & Talk Button Diagnostics"
          hint={
            micDiag.detail ||
            'Test live microphone pickup level and verify Mouse 5 / hotkey capture readiness.'
          }
        >
          <div className="flex items-center gap-2">
            {micDiag.status === 'ok' && (
              <span className="rounded-full bg-ok/15 px-2 py-0.5 font-mono text-[10.5px] text-ok">READY</span>
            )}
            {micDiag.status === 'error' && (
              <span className="rounded-full bg-dng/15 px-2 py-0.5 font-mono text-[10.5px] text-dng">ISSUE</span>
            )}
            <button
              type="button"
              disabled={micDiag.status === 'testing'}
              onClick={async () => {
                play('tick')
                setMicDiag({ status: 'testing', detail: 'Listening for 1.2s — speak normally…' })
                const [probe, hookDiag] = await Promise.all([
                  probeMicrophone(1200, prefs.inputDeviceId),
                  kalki().voice.diag?.().catch(() => null) ?? Promise.resolve(null),
                ])
                const hookStr = hookDiag
                  ? `Hook: ${hookDiag.uiohookStarted ? 'uIOhook' : ''}${hookDiag.uiohookStarted && hookDiag.win32FallbackActive ? '+' : ''}${hookDiag.win32FallbackActive ? 'Win32' : ''}${!hookDiag.uiohookStarted && !hookDiag.win32FallbackActive ? 'Unavailable' : ''}${hookDiag.uipiBlocked ? ' (foreground app elevated)' : ''}`
                  : 'Hook: ready'
                if (!probe.ok) {
                  setMicDiag({ status: 'error', detail: `${probe.error || 'Mic unavailable'} · ${hookStr}` })
                  return
                }
                const rmsPct = Math.round(probe.rms * 1000) / 10
                setMicDiag({
                  status: 'ok',
                  detail: `${probe.label} · peak ${rmsPct}% · ${hookStr}`,
                })
                void refreshDevices()
              }}
              className="rounded-lg bg-raised px-3 py-1.5 text-[12.5px] text-t2 hover:bg-overlay disabled:opacity-45"
            >
              {micDiag.status === 'testing' ? 'Testing mic…' : 'Test Mic & Hook'}
            </button>
          </div>
        </Row>
      </Group>

      <Group title="Speech & Sound Effects">
        <Row title="Output device" hint="Where KALKI's voice replies play.">
          <select
            aria-label="Output device"
            value={prefs.outputDeviceId}
            onChange={(e) => void setPref({ outputDeviceId: e.target.value }, 'Speaker updated')}
            className="max-w-[240px] rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
          >
            <option value="">System default</option>
            {outputs.map((d, i) => (
              <option key={d.deviceId || i} value={d.deviceId}>{d.label || `Speaker ${i + 1}`}</option>
            ))}
          </select>
        </Row>
        <Row title="Speaking volume" hint="Loudness of spoken replies.">
          <div className="flex items-center gap-3">
            <button type="button" aria-label={prefs.speechMuted ? 'Unmute speech' : 'Mute speech'}
              onClick={() => void setPref({ speechMuted: !prefs.speechMuted })}
              className="rounded-lg bg-raised p-1.5 text-t2 hover:bg-overlay">
              {prefs.speechMuted ? <VolumeX size={14} className="text-dng" /> : <Volume2 size={14} />}
            </button>
            <input type="range" min={0} max={100} value={prefs.speechMuted ? 0 : prefs.speechVolume}
              onChange={(e) => void setPref({ speechVolume: Number(e.target.value), speechMuted: false })}
              className="w-36 accent-[var(--color-fil)]" />
            <span className="w-10 text-right font-mono text-[12px] text-t2">{prefs.speechMuted ? '0%' : `${prefs.speechVolume}%`}</span>
            <button
              type="button"
              disabled={testingVoice}
              onClick={() => {
                setTestingVoice(true)
                const langKey = String(values.STT_LANGUAGE || 'en-IN')
                const pool = TEST_VOICE_LINES[langKey] ?? TEST_VOICE_LINES.default
                const sampleLine = pool[persona] ?? pool.buddy
                void speak(sampleLine, () => undefined, {
                  muted: prefs.speechMuted,
                  volume: prefs.speechVolume,
                  outputDeviceId: prefs.outputDeviceId,
                  texture: prefs.voiceTexture ?? 'natural',
                }).then((p) => {
                  if (p) return p.done
                  flash(prefs.speechMuted || !prefs.speechVolume ? 'Unmute speech and turn up the volume.' :
                    (values.TTS_PROVIDER || 'edge') === 'edge' ? 'Neural HD unavailable. Check your connection or try Hybrid.' : 'Voice unavailable. Check your engine and output device.')
                }).catch(() => flash('Could not play the test voice.')).finally(() => setTestingVoice(false))
              }}
              className="rounded-lg bg-raised px-2.5 py-1 text-[12px] text-t2 hover:bg-overlay disabled:opacity-40"
            >
              {testingVoice ? 'Playing…' : 'Test voice'}
            </button>
          </div>
        </Row>
        <Row title="Voice synthesis engine" hint="Neural HD uses an online voice by default. Choose Hybrid to switch to Piper or Windows automatically when offline. Groq, ElevenLabs and OpenAI use configured keys.">
          <Segmented label="TTS engine" value={['edge', 'hybrid', 'piper', 'sapi', 'groq', 'elevenlabs', 'openai'].includes(String(values.TTS_PROVIDER)) ? String(values.TTS_PROVIDER) : 'edge'}
            options={[['edge', 'Neural HD'], ['hybrid', 'Hybrid'], ['piper', 'Piper · offline'], ['sapi', 'Windows · offline'], ['groq', 'Groq'], ['elevenlabs', 'ElevenLabs'], ['openai', 'OpenAI']]}
            onChange={(v) => void save({ TTS_PROVIDER: v }, 'TTS engine saved')} />
        </Row>
        <Row title="Emotional voice expression" hint="Modulate pitch, speed, intensity, anger and warmth automatically from message emotion and active persona.">
          <Toggle label="Emotional voice expression" on={values.TTS_EMOTIONS !== false}
            onChange={(v) => void save({ TTS_EMOTIONS: v }, v ? 'Voice emotions enabled' : 'Voice emotions off')} />
        </Row>
        {['piper', 'hybrid'].includes(String(values.TTS_PROVIDER || 'edge')) && <TextInputRow
          title="Offline Piper voices" label="Piper model directory"
          hint="Piper uses a matching .onnx and .onnx.json pair from your KALKI voices folder or the path below. Windows uses a matching installed voice if Piper is unavailable."
          value={String(values.TTS_PIPER_MODEL_DIR || '')} placeholder="Default model directory"
          maxLength={1024} onCommit={(v) => void save({ TTS_PIPER_MODEL_DIR: v }, 'Offline voice folder saved')}
        />}
        {String(values.TTS_PROVIDER || 'edge') !== 'sapi' && <div className="rule-b py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-[13.5px] text-text">KALKI voice</div>
              <div className="mt-0.5 text-[12px] leading-5 text-mut">All voices are unlocked across every language, plan, and active persona.</div>
            </div>
            <span className="shrink-0 rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-fil">
              All voices unlocked
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {voiceCatalog.map((vc) => {
              const activeVoice = String(values.TTS_VOICE || 'en-US-AndrewNeural') === vc.id || (vc.id === 'en-US-AndrewNeural' && String(values.TTS_VOICE || '').toLowerCase().includes('andrew'))
              return (
                <button
                  key={vc.id}
                  type="button"
                  onClick={() => {
                    play('tick')
                    void save({ TTS_VOICE: vc.id }, `Voice set to ${vc.label}`)
                  }}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    activeVoice
                      ? 'border-fil bg-fil/12 text-text'
                      : 'border-line bg-raised text-t2 hover:text-text'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-medium">{vc.label}</div>
                    <div className="truncate font-mono text-[10px] text-faint">{vc.accent}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>}
        {langVoices.options.length > 0 && (
          <Row
            title={`Voice for ${LANGUAGES.find(([c]) => c === langVoices.language)?.[1] ?? langVoices.language}`}
            hint="Choose a native or multilingual voice for this language across all TTS engines."
          >
            <select
              aria-label="Voice for this language"
              value={langVoices.picked}
              onChange={(e) => {
                const voice = e.target.value
                void kalki().post<{ ok?: boolean; error?: string }>('/api/tts/language_voice', { language: langVoices.language, voice }).then((r) => {
                  if (r.ok && r.data?.ok) {
                    setLangVoices((cur) => ({ ...cur, picked: voice }))
                    flash(voice ? `Voice set to ${langVoices.options.find((o) => o.id === voice)?.label ?? voice}` : 'Voice set to automatic')
                  } else flash(r.data?.error || "Couldn't change the voice")
                })
              }}
              className="max-w-[260px] rounded-lg border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none"
            >
              <option value="">Automatic</option>
              {langVoices.options.map((o) => (
                <option key={o.id} value={o.id}>{o.label} · {o.gender === 'f' ? 'female' : 'male'} · {o.note}</option>
              ))}
            </select>
          </Row>
        )}
        <Row title="Voice output texture" hint="Choose natural warm vocal playback or subtle volume-normalized electronic character resonance.">
          <Segmented
            label="Voice output texture"
            value={prefs.voiceTexture || 'natural'}
            options={[['natural', 'Natural Studio Warm'], ['electronic', 'Electronic DSP']]}
            onChange={(v) => void setPref({ voiceTexture: v }, `Voice texture: ${v}`)}
          />
        </Row>
        <Row title="Offline Windows voice" hint="Choose a preferred English voice. Other languages use a matching installed voice.">
          <Segmented label="Offline Windows voice" value={String(values.TTS_SAPI_VOICE || 'david').toLowerCase().includes('zira') ? 'zira' : 'david'}
            options={[['david', 'David (Male)'], ['zira', 'Zira (Female)']]}
            onChange={(v) => void save({ TTS_SAPI_VOICE: v }, 'Offline fallback voice saved')} />
        </Row>
        <Row title="Preferred music player" hint="Used when you ask KALKI to play music.">
          <Segmented
            label="Music app"
            value={String(values.MUSIC_APP || 'auto')}
            options={[['auto', 'Auto'], ['spotify', 'Spotify'], ['apple_music', 'Apple Music'], ['youtube', 'YouTube']]}
            onChange={(v) => void save({ MUSIC_APP: v }, 'Music player saved')}
          />
        </Row>
        <Row title="Remember music history" hint="Track played tracks locally for quick replays and taste context.">
          <Toggle
            label="Music history"
            on={values.MUSIC_HISTORY_ENABLED !== false}
            onChange={(v) => void save({ MUSIC_HISTORY_ENABLED: v })}
          />
        </Row>
        <Row title="Interface sounds" hint="Soft cues when KALKI starts and stops listening, and when an answer is ready.">
          <Toggle label="Interface sounds" on={prefs.sounds} onChange={(v) => void setPref({ sounds: v })} />
        </Row>
      </Group>
    </div>
  )
}
