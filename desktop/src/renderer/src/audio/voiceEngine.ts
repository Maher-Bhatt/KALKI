/**
 * Hold-to-talk, end to end. Runs in the notch page, which is always open.
 *
 *   hold the talk button → record the mic (16 kHz mono)
 *   let go               → /api/voice/transcribe (a free engine works with no keys)
 *                        → /api/chat in voice mode → /api/voice/speak → play it
 *
 * Pressing again while KALKI is thinking or talking cuts it off and listens instead.
 * Every step reports its real state to all windows, so the pet and notch show the truth.
 */
import { IDLE_VOICE, kalki, type Prefs, type ToolCard, type VoiceState } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { openMicStream, micError } from './microphone'
import { play } from './sfx'
import { createSpeechQueue, speak, speakable, type Playback, type SpeechQueue } from './speech'
import { peakChunkRms, recordingRms, wavBytesFromSamples } from './pcmUtils'

const RATE = 16000
const MIN_MS = 350
const MAX_MS = 60_000
const MIN_STREAM_SENTENCE_CHARS = 8
const AVG_RMS_MIN = 0.0025
const PEAK_RMS_MIN = 0.004

let state: VoiceState = { ...IDLE_VOICE }
let mic: MediaStream | null = null
let micCtx: AudioContext | null = null
let micSourceNode: MediaStreamAudioSourceNode | null = null
let micWorkletNode: AudioWorkletNode | null = null
let micScriptNode: ScriptProcessorNode | null = null
let micZeroGain: GainNode | null = null
let micSampleRate = RATE
let capturing = false
let captureOpening = false
let openPromise: Promise<boolean> | null = null
let wantListening = false
let chunks: Float32Array[] = []
let startedAt = 0
let maxTimer: ReturnType<typeof setTimeout> | null = null
let activeRmsCb: ((level: number) => void) | undefined
let liveCopilotActive = false
let turn = 0
let player: Playback | null = null
let activeQueue: SpeechQueue | null = null
let lastLevelSent = 0
let activeVoiceId: string | null = null

let activeLanguageHint = ''

export function setVoiceLanguageHint(lang: string): void {
  activeLanguageHint = String(lang || '').trim()
}

const SENTENCE_END_RE = /([.!?।॥]+(?=\s|$)|[。！？]+|\n+)/g
const ABBREV_RE = /(?:^|[\s(["'])(?:dr|mr|mrs|ms|prof|sr|jr|st|vs|etc|fig|no|approx|inc|ltd|co|e\.g|i\.e|u\.s|u\.k)$/i
const INITIAL_RE = /(?:^|[\s(["'])[A-Z]$/
const LIST_NUM_RE = /(?:^|\n)\s*\d+$/

/** Extract first complete sentence only on sentence-ending punctuation, protecting abbreviations, decimals, and ellipses. */
export function popReadySentence(pending: string): { sentence: string; rest: string } | null {
  if (pending.length < MIN_STREAM_SENTENCE_CHARS) return null
  SENTENCE_END_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = SENTENCE_END_RE.exec(pending)) !== null) {
    const token = m[1]
    const endIdx = m.index + token.length
    const before = pending.slice(0, m.index)
    if (token === '.') {
      if (before.endsWith('.') || pending[endIdx] === '.') continue
      if (ABBREV_RE.test(before) || INITIAL_RE.test(before)) continue
      if (LIST_NUM_RE.test(before)) continue
    } else if (/^\.{2,}$/.test(token)) {
      continue
    }
    const sentence = pending.slice(0, endIdx).trim()
    if (sentence.length >= MIN_STREAM_SENTENCE_CHARS) {
      return { sentence, rest: pending.slice(endIdx) }
    }
  }
  return null
}

type VoiceToolListener = (ev: { id: string; tool: ToolCard }) => void
const voiceToolListeners = new Set<VoiceToolListener>()

export function onVoiceTool(fn: VoiceToolListener): () => void {
  voiceToolListeners.add(fn)
  return () => { voiceToolListeners.delete(fn) }
}

function readPlaybackRate(p: Prefs | null): number | undefined {
  const raw = (p as (Prefs & { playbackRate?: number; speechRate?: number }) | null)
  const rate = raw?.playbackRate ?? raw?.speechRate
  return typeof rate === 'number' && Number.isFinite(rate) ? rate : undefined
}

function report(patch: Partial<VoiceState>): void {
  state = { ...state, ...patch }
  kalki().voice.report(state)
}

function reportLevel(level: number): void {
  const now = performance.now()
  if (now - lastLevelSent < 50) return
  lastLevelSent = now
  report({ level: Math.min(1, level) })
}

export function voiceState(): VoiceState {
  return state
}

function stopPlayback(): void {
  activeQueue?.stop()
  activeQueue = null
  player?.stop()
  player = null
}

async function interrupt(clearWant = true): Promise<void> {
  if (clearWant) wantListening = false
  turn++
  stopPlayback()
  if (activeVoiceId) {
    const id = activeVoiceId
    activeVoiceId = null
    await kalki().voice.stop(id).catch(() => undefined)
    return
  }
  if (state.phase === 'thinking' || state.phase === 'speaking') {
    await kalki().post('/api/stop', {}).catch(() => undefined)
  }
}


function closeMicHardware(): void {
  capturing = false
  try { micSourceNode?.disconnect() } catch { /* noop */ }
  try { micWorkletNode?.disconnect() } catch { /* noop */ }
  try { micScriptNode?.disconnect() } catch { /* noop */ }
  try { micZeroGain?.disconnect() } catch { /* noop */ }
  micSourceNode = null
  if (micWorkletNode) micWorkletNode.port.onmessage = null
  micWorkletNode = null
  if (micScriptNode) micScriptNode.onaudioprocess = null
  micScriptNode = null
  micZeroGain = null
  mic?.getTracks().forEach((t) => t.stop())
  mic = null
  void micCtx?.close().catch(() => undefined)
  micCtx = null
  micSampleRate = RATE
}

export async function startMicCapture(onRms?: (level: number) => void): Promise<boolean> {
  // Guard on actual capture hardware state (NOT UI state.phase, which startListening sets before calling here).
  if (capturing || captureOpening) return false
  captureOpening = true
  wantListening = true
  const run = (async (): Promise<boolean> => {
    try {
      if (liveCopilotActive) {
        await kalki().live?.stop().catch(() => undefined)
      }
      await interrupt(false)
      const p = await kalki().prefs.get().catch(() => null)
      const wantDevice = p?.inputDeviceId || ''
      if (!wantListening) return false
      try {
        const input = await openMicStream(wantDevice, undefined, () => wantListening)
        if (!wantListening) {
          input.getTracks().forEach(t => t.stop())
          return false
        }
        mic = input
        const track = input.getAudioTracks()[0]
        if (!track || track.readyState === 'ended') throw new DOMException('Microphone disconnected', 'NotFoundError')
        track.addEventListener('ended', () => {
          if (mic !== input) return
          wantListening = false
          chunks = []
          releaseMic()
          report({ ...IDLE_VOICE, phase: 'error', error: 'Microphone disconnected. Reconnect it and try again.' })
          scheduleErrorReset(turn)
        }, { once: true })
      } catch (error) {
        closeMicHardware()
        if (!wantListening) return false
        console.error('[kalki:voice] openMicStream failed:', error)
        play('error')
        const mine = turn
        report({ ...IDLE_VOICE, phase: 'error', error: micError(error) })
        scheduleErrorReset(mine)
        return false
      }
      try {
        micCtx = new AudioContext()
        micSampleRate = micCtx.sampleRate || RATE
        if (micCtx.state === 'suspended') {
          await micCtx.resume()
        }
        if (!micCtx || !mic) return false // stopped while resuming the device
        const source = micCtx.createMediaStreamSource(mic)
        const zeroGain = micCtx.createGain()
        zeroGain.gain.value = 0
        micSourceNode = source
        micZeroGain = zeroGain

        let attached = false
        try {
          await micCtx.audioWorklet.addModule(new URL('./pcm-worklet.js', document.baseURI).href)
          if (!micCtx || !mic) return false
          const tap = new AudioWorkletNode(micCtx, 'pcm-tap')
          tap.port.onmessage = (e: MessageEvent<{ samples: Float32Array; rms: number }>) => {
            if (!capturing) return
            chunks.push(e.data.samples)
            const lvl = Math.min(1, e.data.rms * 6)
            reportLevel(lvl)
            activeRmsCb?.(lvl)
          }
          source.connect(tap)
          tap.connect(zeroGain)
          micWorkletNode = tap
          attached = true
        } catch (workletErr) {
          if (!micCtx || !mic) return false
          console.warn('[kalki:voice] AudioWorklet failed, using ScriptProcessor fallback:', workletErr)
        }

        if (!attached) {
          const sp = micCtx.createScriptProcessor(2048, 1, 1)
          sp.onaudioprocess = (ev) => {
            if (!capturing) return
            const inp = ev.inputBuffer.getChannelData(0)
            if (!inp || !inp.length) return
            const copy = new Float32Array(inp)
            let sum = 0
            for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i]
            const rms = Math.sqrt(sum / copy.length)
            chunks.push(copy)
            const lvl = Math.min(1, rms * 6)
            reportLevel(lvl)
            activeRmsCb?.(lvl)
          }
          source.connect(sp)
          sp.connect(zeroGain)
          micScriptNode = sp
        }

        zeroGain.connect(micCtx.destination)
      } catch (error) {
        closeMicHardware()
        if (!wantListening) return false
        console.error('[kalki:voice] audio pipeline setup failed:', error)
        play('error')
        const mine = turn
        report({ ...IDLE_VOICE, phase: 'error', error: micError(error) })
        scheduleErrorReset(mine)
        return false
      }
      if (!wantListening) {
        releaseMic()
        const mine = turn
        report({ ...IDLE_VOICE, phase: 'error', error: 'Hold your Talk shortcut a moment longer while the microphone starts.' })
        scheduleErrorReset(mine)
        return false
      }
      chunks = []
      activeRmsCb = onRms
      capturing = true
      startedAt = performance.now()
      play('listenStart')
      report({ ...IDLE_VOICE, phase: 'listening' })
      return true
    } finally {
      captureOpening = false
      openPromise = null
    }
  })()
  openPromise = run
  return await run
}

export async function startListening(): Promise<void> {
  if (capturing || captureOpening || state.phase === 'listening') return
  wantListening = true
  // Reflect wake immediately so the user knows the hold key was received while WASAPI warms up.
  report({ ...IDLE_VOICE, phase: 'listening', level: 0.05 })
  const ok = await startMicCapture()
  if (ok && wantListening) {
    if (maxTimer) clearTimeout(maxTimer)
    maxTimer = setTimeout(() => { void stopListening() }, MAX_MS)
  } else {
    wantListening = false
    if (voiceState().phase === 'listening') {
      report({ ...IDLE_VOICE, phase: 'error', error: 'Hold your Talk shortcut a moment longer while the microphone starts.' })
      scheduleErrorReset(turn)
    }
  }
}

/** Discard only the current answer, never transcribe it after a setup step changes. */
export function discardVoiceAnswer(): void {
  wantListening = false
  turn++
  chunks = []
  releaseMic()
  report({ ...IDLE_VOICE })
}

function releaseMic(): void {
  if (maxTimer) clearTimeout(maxTimer)
  maxTimer = null
  capturing = false
  activeRmsCb = undefined
  // Releasing capture lets Windows leave Bluetooth hands-free mode immediately.
  closeMicHardware()
}

function wav(samples: Float32Array[], sourceRate = micSampleRate): string {
  const bytes = wavBytesFromSamples(samples, sourceRate, RATE)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export async function stopMicCaptureAndTranscribe(opts?: { language?: string; localOnly?: boolean }): Promise<{ ok: boolean; text: string; error?: string }> {
  wantListening = false
  if (captureOpening) {
    return { ok: false, text: '', error: 'Mic waking up — hold button slightly longer.' }
  }
  if (!capturing && state.phase !== 'listening') return { ok: false, text: '', error: 'Not listening' }
  const heldMs = performance.now() - startedAt
  const recorded = chunks
  chunks = []
  const sampleRateSnap = micSampleRate
  releaseMic()
  play('listenStop')
  const failTurn = (err: string) => {
    const mine = turn
    report({ ...IDLE_VOICE, phase: 'error', error: err })
    scheduleErrorReset(mine)
    return { ok: false, text: '', error: err }
  }
  if (heldMs < MIN_MS) {
    return failTurn('Hold the mic button a moment longer while speaking.')
  }
  const avgRms = recordingRms(recorded)
  const peakRms = peakChunkRms(recorded)
  if (recorded.length === 0 || (peakRms < PEAK_RMS_MIN && avgRms < AVG_RMS_MIN)) {
    return failTurn("Didn't catch speech — check microphone volume or speak closer and try again.")
  }
  const recordingTurn = turn
  report({ phase: 'transcribing', level: 0 })
  const reqLanguage = opts && 'language' in opts
    ? (opts.language ?? '').trim()
    : (activeLanguageHint || String(useStore.getState().status?.sttLanguage ?? '').trim())
  const body: { audio: string; language?: string; localOnly?: boolean } = { audio: wav(recorded, sampleRateSnap) }
  if (reqLanguage) body.language = reqLanguage
  if (opts?.localOnly) body.localOnly = true
  const heard = await kalki().post<{ ok: boolean; text?: string; error?: string }>('/api/voice/transcribe', body).catch(() => null)
  if (turn !== recordingTurn) return { ok: false, text: '', error: 'Interrupted' }
  if (!heard) return failTurn('Voice recognition is unavailable. Please try again.')
  const text = heard.data?.text?.trim() ?? ''
  if (!heard.ok || !heard.data?.ok || !text) {
    return failTurn(heard.data?.error || "I didn't catch that. Try again or type below.")
  }
  report({ ...IDLE_VOICE, phase: 'idle', heard: text })
  return { ok: true, text }
}

export async function stopListening(): Promise<void> {
  wantListening = false
  if (openPromise) {
    await openPromise.catch(() => false)
  }
  if (!capturing && state.phase !== 'listening') return
  const mine = ++turn
  const res = await stopMicCaptureAndTranscribe()
  if (mine !== turn) return
  if (!res.ok) {
    play('error')
    return
  }
  await ask(res.text, mine)
}

/** Pre-flight check / live RMS sample for Settings & System hardware diagnostics. */
export async function probeMicrophone(ms = 900, inputDeviceId?: string): Promise<{ ok: boolean; rms: number; label: string; error?: string }> {
  let stream: MediaStream | undefined
  let context: AudioContext | undefined
  try {
    stream = await openMicStream(inputDeviceId ?? '')
    const track = stream.getAudioTracks()[0]
    const label = track?.label || 'Default Microphone'
    const ctx = new AudioContext()
    context = ctx
    if (ctx.state === 'suspended') await ctx.resume()
    const src = ctx.createMediaStreamSource(stream)
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    src.connect(analyser)
    const buf = new Float32Array(analyser.fftSize)
    let peak = 0
    const end = performance.now() + Math.max(250, Math.min(2500, ms))
    await new Promise<void>((resolve) => {
      const sample = () => {
        analyser.getFloatTimeDomainData(buf)
        let s = 0
        for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]
        const r = Math.sqrt(s / buf.length)
        if (r > peak) peak = r
        if (performance.now() >= end) resolve()
        else setTimeout(sample, 45)
      }
      sample()
    })
    return { ok: true, rms: Number(peak.toFixed(4)), label }
  } catch (err) {
    return { ok: false, rms: 0, label: '', error: micError(err) }
  } finally {
    stream?.getTracks().forEach(t => t.stop())
    void context?.close().catch(() => undefined)
  }
}

let errorResetTimer: ReturnType<typeof setTimeout> | null = null

function scheduleErrorReset(mine: number): void {
  if (errorResetTimer) clearTimeout(errorResetTimer)
  errorResetTimer = setTimeout(() => {
    errorResetTimer = null
    if (mine === turn && state.phase === 'error') {
      report({ ...IDLE_VOICE })
    }
  }, 3600)
}

/** Send what was said (or typed in voice context) and speak streamed sentences with low latency. */
export async function ask(
  text: string,
  mine = ++turn,
  opts?: { onTool?: (tool: ToolCard) => void },
): Promise<void> {
  if (errorResetTimer) {
    clearTimeout(errorResetTimer)
    errorResetTimer = null
  }
  const voiceId = `v_${mine}_${Date.now()}`
  activeVoiceId = voiceId
  let accum = ''
  let pendingSpeech = ''
  report({ phase: 'thinking', heard: text, reply: '', error: '', level: 0 })

  const k = kalki()
  const [p, rawTid] = await Promise.all([
    k.prefs.get().catch(() => null),
    k.activeThread?.get().catch(() => '') ?? Promise.resolve(''),
  ])
  if (mine !== turn) {
    if (activeVoiceId === voiceId) activeVoiceId = null
    return
  }
  const activeTid = rawTid || useStore.getState().threadId
  const playbackRate = readPlaybackRate(p)

  let speechFailure = ''
  let queuedSentenceCount = 0
  const queue = !p?.speechMuted
    ? createSpeechQueue(
      reportLevel,
      {
        muted: p?.speechMuted,
        volume: p?.speechVolume ?? 100,
        outputDeviceId: p?.outputDeviceId || '',
        texture: p?.voiceTexture ?? 'natural',
        onError: (reason) => { if (!speechFailure) speechFailure = reason },
        ...(playbackRate !== undefined ? { playbackRate } : {}),
      },
      () => {
        if (mine === turn) report({ phase: 'speaking' })
      },
    )
    : null
  activeQueue = queue

  const drainSentences = () => {
    if (!queue || mine !== turn) return
    let next = popReadySentence(pendingSpeech)
    while (next) {
      if (speakable(next.sentence)) {
        queue.enqueue(next.sentence)
        queuedSentenceCount++
      }
      pendingSpeech = next.rest
      next = popReadySentence(pendingSpeech)
    }
  }

  const emitTool = (tool: ToolCard) => {
    opts?.onTool?.(tool)
    for (const fn of voiceToolListeners) fn({ id: voiceId, tool })
  }

  const unsub = k.voice.onToken((ev) => {
    if (ev.id !== voiceId || mine !== turn) return
    const maybeTool = (ev as { id: string; token?: string; tool?: ToolCard }).tool
    if (maybeTool) emitTool(maybeTool)
    if (ev.token) {
      accum += ev.token
      pendingSpeech += ev.token
      report({ phase: queue?.spokenAny ? 'speaking' : 'thinking', reply: accum })
      drainSentences()
    }
  })
  const voiceWithTool = k.voice as typeof k.voice & {
    onTool?: (fn: (ev: { id: string; tool?: ToolCard }) => void) => () => void
  }
  const unsubTool = voiceWithTool.onTool?.((ev) => {
    if (ev.id !== voiceId || mine !== turn || !ev.tool) return
    emitTool(ev.tool)
  })
  let answer: { ok: boolean; reply: string; error?: string }
  try {
    answer = await k.voice.ask(voiceId, {
      ...(activeTid ? { threadId: activeTid } : {}),
      messages: [{ role: 'user', content: text }],
      source: 'voice-mode',
      voiceMode: true,
      clientSpeech: true,
    })
  } finally {
    unsub()
    unsubTool?.()
    if (activeVoiceId === voiceId) activeVoiceId = null
  }
  if (mine !== turn) {
    queue?.stop()
    if (activeQueue === queue) activeQueue = null
    return
  }
  const reply = answer.reply?.trim() ?? ''
  if (!answer.ok || !reply) {
    queue?.stop()
    if (activeQueue === queue) activeQueue = null
    play('error')
    report({ ...IDLE_VOICE, phase: 'error', error: answer.error || "KALKI couldn't answer that." })
    scheduleErrorReset(mine)
    return
  }
  const speakableRem = speakable(pendingSpeech)
  const remainder = speakableRem
    ? pendingSpeech.trim()
    : (queuedSentenceCount === 0 && !queue?.spokenAny && speakable(reply) ? reply : '')
  const willSpeak = Boolean(queue && (remainder || queuedSentenceCount > 0 || queue.spokenAny))
  report({ phase: willSpeak ? 'speaking' : 'idle', reply })
  void k.sync.now()
  if (!queue || !willSpeak) {
    queue?.stop()
    if (activeQueue === queue) activeQueue = null
    if (mine === turn) {
      play('done')
      report({ phase: 'idle', level: 0 })
    }
    return
  }
  if (remainder) {
    queue.enqueue(remainder)
    queuedSentenceCount++
  }
  await queue.finish()
  if (activeQueue === queue) activeQueue = null
  if (mine === turn) {
    if (!queue.spokenAny && queuedSentenceCount > 0) {
      play('error')
      report({ phase: 'idle', level: 0, error: speechFailure || 'Speech audio failed to play — check TTS engine or internet.' })
      return
    }
    play('done')
    report({ phase: 'idle', level: 0 })
  }
}

/** Speak a line in KALKI's voice, moving the level with the real audio. */
export async function say(text: string, mine?: number): Promise<void> {
  const freshTurn = mine === undefined
  const myTurn = mine ?? ++turn
  if (freshTurn) stopPlayback()
  const p = await kalki().prefs.get().catch(() => null)
  if (p?.speechMuted) {
    if (myTurn === turn) report({ phase: 'idle', level: 0 })
    return
  }
  if (state.phase !== 'speaking') report({ phase: 'speaking', heard: '', reply: text })
  const playbackRate = readPlaybackRate(p)
  const playback = await speak(text, reportLevel, {
    muted: p?.speechMuted,
    volume: p?.speechVolume ?? 100,
    outputDeviceId: p?.outputDeviceId || '',
    texture: p?.voiceTexture ?? 'natural',
    ...(playbackRate !== undefined ? { playbackRate } : {}),
  })
  if (!playback) {
    if (myTurn === turn) report({ phase: 'idle', level: 0 })
    return
  }
  if (myTurn !== turn) { playback.stop(); return }
  player = playback
  await playback.done
  if (player === playback) player = null
  if (myTurn === turn) report({ phase: 'idle', level: 0 })
}

let engineStarted = false

export function startVoiceEngine(): void {
  if (engineStarted) return
  engineStarted = true
  const k = kalki()
  let acceptInitialLive = true
  const syncLive = (next: boolean) => {
    if (next === liveCopilotActive) return
    liveCopilotActive = next
    if (!next) return
    // Give Live exclusive capture. A later key-up must never submit the old recording.
    void interrupt(true)
    if (capturing || captureOpening) discardVoiceAnswer()
    else if (state.phase !== 'idle') report({ ...IDLE_VOICE })
  }
  k.live?.onState((st) => {
    acceptInitialLive = false
    syncLive(Boolean((st as { active?: boolean } | null)?.active))
  })
  void k.live?.getState().then((r) => {
    if (acceptInitialLive && r?.ok) syncLive(Boolean(r.data?.active))
  }).catch(() => undefined)
  k.prefs.onChange((p) => {
    if (p.speechMuted) stopPlayback()
  })
  const v = k.voice
  v.onPttDown(() => { void startListening() })
  v.onPttUp(() => { void stopListening() })
  v.onSay?.((text) => { if (text && text.trim()) void say(text.trim()) })
  v.onToggle(() => {
    if (state.phase === 'listening') void stopListening()
    else if (state.phase === 'thinking' || state.phase === 'speaking') { void interrupt().then(() => report({ ...IDLE_VOICE })) }
    else void startListening()
  })
  report({ ...IDLE_VOICE })
}
