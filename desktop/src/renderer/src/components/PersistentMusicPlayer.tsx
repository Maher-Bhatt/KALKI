/**
 * Persistent background music player mounted inside MainApp so audio plays seamlessly
 * across page navigation, responds live to AI `music` events over /ws/events, streams
 * real audio via kalki-audio:// (/api/music/stream), ducks on voice, and falls back
 * cleanly to YouTube iframe if direct streaming isn't available.
 */
import { useEffect, useRef, useState } from 'react'
import { Music2, Pause, Play, SkipBack, SkipForward, ThumbsDown, ThumbsUp, Volume2, X } from 'lucide-react'
import { IDLE_VOICE, kalki, type VoiceState } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'

export interface ActiveMusicTrack {
  trackId: string
  videoId: string
  title: string
  artist: string
  playing: boolean
  offline?: boolean
  region?: string
}

type FeedbackEvent = 'start' | 'skip' | 'complete' | 'like' | 'dislike' | 'unlike'

function isOfflineTrack(track: Pick<ActiveMusicTrack, 'trackId' | 'offline'> | null | undefined): boolean {
  if (!track) return false
  return Boolean(track.offline || track.trackId.startsWith('local:'))
}

function trackKey(track: Pick<ActiveMusicTrack, 'trackId' | 'videoId'>): string {
  return track.trackId || track.videoId || ''
}

async function postMusicFeedback(
  target: Pick<ActiveMusicTrack, 'trackId' | 'videoId' | 'title' | 'artist' | 'region'>,
  event: FeedbackEvent,
  extra?: { listenedSec?: number; durationSec?: number },
): Promise<void> {
  try {
    await kalki().post('/api/music/feedback', {
      ...(target.trackId ? { trackId: target.trackId } : {}),
      ...(target.videoId ? { videoId: target.videoId } : {}),
      title: target.title,
      artist: target.artist,
      ...(target.region ? { region: target.region } : {}),
      event,
      ...extra,
    })
  } catch {
    // Telemetry must never interrupt playback.
  }
}

export function PersistentMusicPlayer({
  hidden,
  onOpenMusicPage,
}: {
  hidden?: boolean
  onOpenMusicPage: () => void
}) {
  const [track, setTrack] = useState<ActiveMusicTrack | null>(null)
  const [volume, setVolume] = useState(85)
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const [useIframe, setUseIframe] = useState(false)
  const [failedKey, setFailedKey] = useState('')
  const [repeat, setRepeat] = useState(false)
  const [progress, setProgress] = useState({ cur: 0, dur: 0 })
  const [feedback, setFeedback] = useState<'like' | 'dislike' | null>(null)
  const speaking = useStore((s) => s.status?.speaking)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const audioRef = useRef<HTMLAudioElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const lastStartedKeyRef = useRef('')
  const startedAtRef = useRef(0)

  const getListenedSec = (): number => {
    const a = audioRef.current
    if (a && Number.isFinite(a.currentTime) && a.currentTime > 0) return Math.round(a.currentTime)
    if (progress.cur > 0) return Math.round(progress.cur)
    if (startedAtRef.current > 0) return Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000))
    return 0
  }

  useEffect(() => {
    if (!ready) return
    void kalki().get<{
      source?: string
      status?: string
      trackId?: string
      videoId?: string
      title?: string
      artist?: string
      offline?: boolean
      region?: string
    }>('/api/media/now_json').then((r) => {
      const tid = r.data?.trackId || ''
      const vid = r.data?.videoId || ''
      if (r.ok && (tid || vid) && r.data.source === 'KALKI Music' && r.data.status !== 'NoMedia') {
        setTrack({
          trackId: tid,
          videoId: vid,
          title: r.data.title || 'Now playing',
          artist: r.data.artist || 'KALKI Music',
          playing: r.data.status === 'Playing',
          offline: Boolean(r.data.offline || tid.startsWith('local:')),
          region: r.data.region,
        })
      }
    })
  }, [ready])

  useEffect(() => {
    const k = kalki()
    const offEv = k.events.on((ev) => {
      if (ev.type !== 'music' || !ev.data || typeof ev.data !== 'object') return
      const d = ev.data as {
        action?: string
        status?: string
        volume?: number
        trackId?: string
        videoId?: string
        title?: string
        artist?: string
        offline?: boolean
        region?: string
      }
      if (d.action === 'volume' && typeof d.volume === 'number') {
        setVolume(Math.max(0, Math.min(100, d.volume)))
        return
      }
      if (d.action === 'pause' || d.action === 'stop') {
        setTrack((cur) => (cur ? { ...cur, playing: false } : null))
        return
      }
      const tid = d.trackId || ''
      const vid = d.videoId || ''
      if (tid || vid) {
        const offline = Boolean(d.offline || tid.startsWith('local:'))
        setUseIframe(false)
        setProgress({ cur: 0, dur: 0 })
        setTrack({
          trackId: tid,
          videoId: vid,
          title: d.title || 'Now playing',
          artist: d.artist || 'KALKI Music',
          playing: d.action !== 'pause' && d.status !== 'Paused',
          offline,
          region: d.region,
        })
      } else if (d.action === 'play') {
        setTrack((cur) => (cur ? { ...cur, playing: true } : null))
      }
    })
    const offVoice = k.voice.onState(setVoice)
    const onSeek = (e: Event) => {
      const val = (e as CustomEvent<{ time?: number }>).detail?.time
      if (typeof val === 'number' && audioRef.current && Number.isFinite(val)) {
        audioRef.current.currentTime = Math.max(0, val)
      }
    }
    window.addEventListener('kalki-music-seek', onSeek)
    return () => { offEv(); offVoice(); window.removeEventListener('kalki-music-seek', onSeek) }
  }, [])

  // Report track start telemetry whenever the active track identity changes.
  useEffect(() => {
    if (!track) {
      lastStartedKeyRef.current = ''
      setFeedback(null)
      return
    }
    const key = trackKey(track)
    if (!key || key === lastStartedKeyRef.current) return
    lastStartedKeyRef.current = key
    startedAtRef.current = Date.now()
    setFeedback(null)
    void postMusicFeedback(track, 'start')
  }, [track])

  const ducked = voice.phase === 'listening' || voice.phase === 'speaking' || !!speaking
  const offlineTrack = isOfflineTrack(track)

  // Sync HTML5 audio play/pause state & volume ducking cleanly.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || (useIframe && !offlineTrack)) return
    const targetVol = Math.max(0, Math.min(1, (ducked ? Math.min(18, volume) : volume) / 100))
    audio.volume = targetVol
    if (track?.playing) {
      if (audio.paused) void audio.play().catch(() => { /* wait for user/ready event */ })
    } else if (!audio.paused) {
      audio.pause()
    }
  }, [track?.trackId, track?.videoId, track?.playing, volume, ducked, useIframe, offlineTrack])

  const handleNext = () => {
    play('tick')
    if (track) {
      const listenedSec = getListenedSec()
      if (listenedSec < 25) {
        void postMusicFeedback(track, 'skip', {
          listenedSec,
          durationSec: progress.dur > 0 ? Math.round(progress.dur) : undefined,
        })
      }
    }
    void kalki().post('/api/media/next', {})
  }

  const toggleFeedback = (kind: 'like' | 'dislike') => {
    if (!track) return
    play('tick')
    const next = feedback === kind ? null : kind
    setFeedback(next)
    void postMusicFeedback(track, next === null ? 'unlike' : next)
  }

  // Sync Windows / Chromium MediaSession transport metadata
  useEffect(() => {
    if (!track || !('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: 'KALKI Music',
    })
    navigator.mediaSession.playbackState = track.playing ? 'playing' : 'paused'
    navigator.mediaSession.setActionHandler('play', () => void kalki().post('/api/media/play', {}))
    navigator.mediaSession.setActionHandler('pause', () => void kalki().post('/api/media/pause', {}))
    navigator.mediaSession.setActionHandler('previoustrack', () => void kalki().post('/api/media/prev', {}))
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      const listenedSec = getListenedSec()
      if (listenedSec < 25) {
        void postMusicFeedback(track, 'skip', {
          listenedSec,
          durationSec: progress.dur > 0 ? Math.round(progress.dur) : undefined,
        })
      }
      void kalki().post('/api/media/next', {})
    })
  }, [track, progress.dur])

  // Control YouTube iframe playback & volume ducking via postMessage without unmounting on pause.
  useEffect(() => {
    const win = frameRef.current?.contentWindow
    if (!win || !useIframe || offlineTrack) return
    try {
      win.postMessage(
        JSON.stringify({ event: 'command', func: track?.playing ? 'playVideo' : 'pauseVideo', args: [] }),
        '*',
      )
      if (track?.playing) {
        win.postMessage(
          JSON.stringify({ event: 'command', func: 'setVolume', args: [ducked ? Math.min(18, volume) : volume] }),
          '*',
        )
      }
    } catch {
      /* iframe still initializing */
    }
  }, [ducked, volume, track?.playing, useIframe, offlineTrack])

  // Broadcast live progress to MusicPage without coupling store polling.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('kalki-music-progress', {
      detail: { ...progress, playing: Boolean(track?.playing), useIframe: useIframe && !offlineTrack },
    }))
  }, [progress, track?.playing, useIframe, offlineTrack])

  if (!track) return null

  const audioQs = new URLSearchParams()
  if (track.trackId) audioQs.set('trackId', track.trackId)
  if (track.videoId) audioQs.set('videoId', track.videoId)
  const audioSrc = `kalki-audio://track?${audioQs.toString()}`
  const currentKey = trackKey(track)
  const clock = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')

  return (
    <>
      {(!useIframe || offlineTrack) && (
        <audio
          ref={audioRef}
          key={currentKey}
          src={audioSrc}
          loop={repeat}
          onPlaying={() => setFailedKey('')}
          autoPlay={track.playing}
          preload="auto"
          onCanPlay={() => {
            if (track.playing && audioRef.current?.paused) {
              void audioRef.current.play().catch(() => { /* user interaction fallback if blocked */ })
            }
          }}
          onLoadedMetadata={() => {
            const a = audioRef.current
            if (!a) return
            setProgress({
              cur: Number.isFinite(a.currentTime) ? a.currentTime : 0,
              dur: Number.isFinite(a.duration) ? a.duration : 0,
            })
          }}
          onTimeUpdate={() => {
            const a = audioRef.current
            if (!a) return
            setProgress({
              cur: Number.isFinite(a.currentTime) ? a.currentTime : 0,
              dur: Number.isFinite(a.duration) ? a.duration : 0,
            })
          }}
          onEnded={() => {
            const dur = audioRef.current?.duration
            const listenedSec = Number.isFinite(dur) && dur ? Math.round(dur) : getListenedSec()
            void postMusicFeedback(track, 'complete', {
              listenedSec,
              durationSec: Number.isFinite(dur) && dur ? Math.round(dur) : undefined,
            })
            void kalki().post('/api/media/next', {})
          }}
          onError={() => {
            // Never fall back to online YouTube iframe for local/offline tracks.
            if (!offlineTrack && track.videoId && !useIframe) setUseIframe(true)
            else setFailedKey(currentKey)
          }}
          className="hidden"
        />
      )}

      {useIframe && !offlineTrack && Boolean(track.videoId) && (
        <iframe
          ref={frameRef}
          key={`yt-${track.videoId}`}
          title={`KALKI Music — ${track.title}`}
          src={`https://www.youtube-nocookie.com/embed/${track.videoId}?autoplay=${track.playing ? 1 : 0}&enablejsapi=1`}
          allow="autoplay; encrypted-media"
          className="pointer-events-none fixed -bottom-96 -right-96 size-1 opacity-0"
        />
      )}

      {!hidden && (
        <div className="kl-toast-in surface-popover fixed bottom-5 right-5 z-30 flex w-[368px] flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center gap-2 p-2.5 pr-3">
            <button
              type="button"
              onClick={onOpenMusicPage}
              className="tone-amber grid size-9 shrink-0 place-items-center rounded-xl transition hover:opacity-85"
              title="Open Music"
            >
              <Music2 size={15} className={track.playing ? 'animate-pulse' : ''} />
            </button>
            <button type="button" onClick={onOpenMusicPage} className="min-w-0 flex-1 text-left">
              <div className="truncate text-[12.5px] font-medium text-text">{track.title}</div>
              <div className="flex items-center gap-1.5 truncate text-[11px] text-mut">
                <span className="truncate">{ducked ? 'Ducked for voice' : track.artist}</span>
                {offlineTrack && (
                  <span className="rounded border border-ok/30 bg-ok/10 px-1 py-0 font-mono text-[9px] uppercase text-ok">
                    Offline
                  </span>
                )}
                {track.playing && <span className="inline-block size-1.5 shrink-0 rounded-full bg-ok" />}
              </div>
            </button>
            <button
              type="button"
              aria-label="Like track"
              aria-pressed={feedback === 'like'}
              onClick={() => toggleFeedback('like')}
              title="Like"
              className={`grid size-6 shrink-0 place-items-center rounded-full transition-colors ${
                feedback === 'like' ? 'bg-fil/15 text-fil' : 'text-mut hover:bg-float hover:text-text'
              }`}
            >
              <ThumbsUp size={11} />
            </button>
            <button
              type="button"
              aria-label="Dislike track"
              aria-pressed={feedback === 'dislike'}
              onClick={() => toggleFeedback('dislike')}
              title="Dislike"
              className={`grid size-6 shrink-0 place-items-center rounded-full transition-colors ${
                feedback === 'dislike' ? 'bg-dng/15 text-dng' : 'text-mut hover:bg-float hover:text-text'
              }`}
            >
              <ThumbsDown size={11} />
            </button>
            <button
              type="button"
              aria-label="Previous track"
              onClick={() => { play('tick'); void kalki().post('/api/media/prev', {}) }}
              className="grid size-6 shrink-0 place-items-center rounded-full text-mut hover:bg-float hover:text-text"
            >
              <SkipBack size={11} />
            </button>
            <button
              type="button"
              aria-label={track.playing ? 'Pause music' : 'Resume music'}
              onClick={() => {
                play('tick')
                void kalki().post(track.playing ? '/api/media/pause' : '/api/media/play', {})
              }}
              className="surface-pill grid size-7 shrink-0 place-items-center rounded-full text-text"
            >
              {track.playing ? <Pause size={12} /> : <Play size={12} />}
            </button>
            <button
              type="button"
              aria-label="Next track"
              onClick={handleNext}
              className="grid size-6 shrink-0 place-items-center rounded-full text-mut hover:bg-float hover:text-text"
            >
              <SkipForward size={11} />
            </button>
            <button
              type="button"
              aria-label="Close mini player"
              onClick={() => {
                void kalki().post('/api/media/pause', {})
                setTrack(null)
              }}
              className="grid size-6 shrink-0 place-items-center rounded-full text-faint hover:text-text"
              title="Stop & close"
            >
              <X size={12} />
            </button>
          </div>
          {failedKey === currentKey ? <div role="alert" className="flex justify-between p-3 text-xs text-warn">
            Playback unavailable
            <button onClick={() => { setFailedKey(''); audioRef.current?.load() }}>Retry</button>
            <button onClick={() => void kalki().post('/api/media/next', {})}>Skip</button>
          </div> : progress.dur > 0 && (!useIframe || offlineTrack) && (
            <div className="flex items-center gap-2 px-3 pb-2 text-xs tabular-nums">
              {clock(progress.cur)}
              <input type="range" min="0" step="0.5" max={progress.dur}
                className="min-w-0 flex-1 cursor-pointer accent-fil" aria-label="Seek within track"
                aria-valuetext={clock(progress.cur)} value={Math.min(progress.cur, progress.dur)}
                onChange={e => {
                  const cur = Number(e.target.value)
                  if (audioRef.current) audioRef.current.currentTime = cur
                  setProgress(value => ({...value, cur}))
                }}/>
              {clock(progress.dur)}
              <button aria-pressed={repeat} className="rounded px-1.5 py-1 aria-pressed:bg-fil/25"
                onClick={() => setRepeat(v => !v)}>Repeat</button>
            </div>
          )}
          <div className="sr-only"><Volume2 size={10} /></div>
        </div>
      )}
    </>
  )
}
