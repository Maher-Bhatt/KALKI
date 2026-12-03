/**
 * Persistent background music player mounted inside MainApp so audio plays seamlessly
 * across page navigation, responds live to AI `music` events over /ws/events, streams
 * real audio via kalki-audio:// (/api/music/stream), ducks on voice, and falls back
 * cleanly to YouTube iframe if direct streaming isn't available.
 */
import { useEffect, useRef, useState } from 'react'
import { Music2, Pause, Play, SkipBack, SkipForward, Volume2, X } from 'lucide-react'
import { IDLE_VOICE, kalki, type VoiceState } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'

export interface ActiveMusicTrack {
  videoId: string
  title: string
  artist: string
  playing: boolean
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
  const [progress, setProgress] = useState({ cur: 0, dur: 0 })
  const speaking = useStore((s) => s.status?.speaking)
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const audioRef = useRef<HTMLAudioElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    if (!ready) return
    void kalki().get<{ source?: string; status?: string; videoId?: string; title?: string; artist?: string }>('/api/media/now_json').then((r) => {
      if (r.ok && r.data?.videoId && r.data.source === 'KALKI Music' && r.data.status !== 'NoMedia') {
        setTrack({
          videoId: r.data.videoId,
          title: r.data.title || 'Now playing',
          artist: r.data.artist || 'KALKI Music',
          playing: r.data.status === 'Playing',
        })
      }
    })
  }, [ready])

  useEffect(() => {
    const k = kalki()
    const offEv = k.events.on((ev) => {
      if (ev.type !== 'music' || !ev.data || typeof ev.data !== 'object') return
      const d = ev.data as { action?: string; volume?: number; videoId?: string; title?: string; artist?: string }
      if (d.action === 'volume' && typeof d.volume === 'number') {
        setVolume(Math.max(0, Math.min(100, d.volume)))
        return
      }
      if (d.action === 'pause' || d.action === 'stop') {
        setTrack((cur) => (cur ? { ...cur, playing: false } : null))
        return
      }
      if (d.videoId) {
        setUseIframe(false)
        setProgress({ cur: 0, dur: 0 })
        setTrack({
          videoId: d.videoId,
          title: d.title || 'Now playing',
          artist: d.artist || 'KALKI Music',
          playing: d.action !== 'pause',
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

  const ducked = voice.phase === 'listening' || voice.phase === 'speaking' || !!speaking

  // Sync HTML5 audio play/pause state & volume ducking cleanly.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || useIframe) return
    const targetVol = Math.max(0, Math.min(1, (ducked ? Math.min(18, volume) : volume) / 100))
    audio.volume = targetVol
    if (track?.playing) {
      if (audio.paused) void audio.play().catch(() => { /* wait for user/ready event */ })
    } else if (!audio.paused) {
      audio.pause()
    }
  }, [track?.videoId, track?.playing, volume, ducked, useIframe])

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
    navigator.mediaSession.setActionHandler('nexttrack', () => void kalki().post('/api/media/next', {}))
  }, [track])

  // Control YouTube iframe playback & volume ducking via postMessage without unmounting on pause.
  useEffect(() => {
    const win = frameRef.current?.contentWindow
    if (!win || !useIframe) return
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
  }, [ducked, volume, track?.playing, useIframe])

  // Broadcast live progress to MusicPage without coupling store polling.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('kalki-music-progress', {
      detail: { ...progress, playing: Boolean(track?.playing), useIframe },
    }))
  }, [progress, track?.playing, useIframe])

  if (!track) return null

  const audioSrc = `kalki-audio://track?videoId=${encodeURIComponent(track.videoId)}`
  const pct = progress.dur > 0 ? Math.min(100, (progress.cur / progress.dur) * 100) : 0

  return (
    <>
      {!useIframe && (
        <audio
          ref={audioRef}
          key={track.videoId}
          src={audioSrc}
          autoPlay={track.playing}
          preload="auto"
          onCanPlay={() => {
            if (track.playing && audioRef.current?.paused) {
              void audioRef.current.play().catch(() => { /* user interaction fallback if blocked */ })
            }
          }}
          onTimeUpdate={() => {
            const a = audioRef.current
            if (!a) return
            setProgress({
              cur: Number.isFinite(a.currentTime) ? a.currentTime : 0,
              dur: Number.isFinite(a.duration) ? a.duration : 0,
            })
          }}
          onEnded={() => { void kalki().post('/api/media/next', {}) }}
          onError={() => {
            if (track.videoId && !useIframe) setUseIframe(true)
          }}
          className="hidden"
        />
      )}

      {useIframe && Boolean(track.videoId) && (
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
        <div className="kl-toast-in surface-popover fixed bottom-5 right-5 z-30 flex w-[316px] flex-col overflow-hidden rounded-2xl">
          <div className="flex items-center gap-2.5 p-2.5 pr-3">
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
                <span>{ducked ? 'Ducked for voice' : track.artist}</span>
                {track.playing && <span className="inline-block size-1.5 rounded-full bg-ok" />}
              </div>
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
              onClick={() => { play('tick'); void kalki().post('/api/media/next', {}) }}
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
          {progress.dur > 0 && (
            <div className="h-[2.5px] w-full bg-float/60">
              <div className="h-full bg-fil transition-[width] duration-300" style={{ width: `${pct}%` }} />
            </div>
          )}
          <div className="sr-only"><Volume2 size={10} /></div>
        </div>
      )}
    </>
  )
}
