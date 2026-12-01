/**
 * Persistent background music player mounted inside MainApp so playback continues
 * across page navigation, responds live to AI `music` events over /ws/events, and
 * ducks softly when KALKI is listening or speaking.
 */
import { useEffect, useState } from 'react'
import { Music2, Pause, Play, X } from 'lucide-react'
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
  const [voice, setVoice] = useState<VoiceState>(IDLE_VOICE)
  const speaking = useStore((s) => s.status?.speaking)

  useEffect(() => {
    const k = kalki()
    const offEv = k.events.on((ev) => {
      if (ev.type !== 'music' || !ev.data || typeof ev.data !== 'object') return
      const d = ev.data as { action?: string; videoId?: string; title?: string; artist?: string }
      if (d.action === 'pause' || d.action === 'stop') {
        setTrack((cur) => (cur ? { ...cur, playing: false } : null))
        return
      }
      if (d.videoId) {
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
    return () => { offEv(); offVoice() }
  }, [])

  if (!track) return null

  // Duck volume when voice is actively listening or speaking
  const ducked = voice.phase === 'listening' || voice.phase === 'speaking' || !!speaking

  return (
    <>
      {/* Hidden/embedded iframe keeps playback alive even when navigated away from Music */}
      {track.playing && (
        <iframe
          key={`${track.videoId}-${ducked ? 'd' : 'n'}`}
          title={track.title}
          src={`https://www.youtube-nocookie.com/embed/${track.videoId}?autoplay=1&enablejsapi=1`}
          allow="autoplay; encrypted-media"
          className="pointer-events-none fixed -bottom-96 -right-96 size-1 opacity-0"
        />
      )}

      {!hidden && (
        <div className="kl-toast-in fixed bottom-5 right-5 z-30 flex max-w-[300px] items-center gap-2.5 rounded-2xl border border-white/10 bg-[#141417]/95 p-2.5 pr-3 shadow-[0_14px_40px_rgba(0,0,0,0.6)] backdrop-blur-xl">
          <button
            type="button"
            onClick={onOpenMusicPage}
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-fil/15 text-fil hover:bg-fil/25"
            title="Open Music"
          >
            <Music2 size={15} />
          </button>
          <button type="button" onClick={onOpenMusicPage} className="min-w-0 flex-1 text-left">
            <div className="truncate text-[12.5px] font-medium text-text">{track.title}</div>
            <div className="truncate text-[11px] text-mut">{ducked ? 'Ducked for voice' : track.artist}</div>
          </button>
          <button
            type="button"
            aria-label={track.playing ? 'Pause music' : 'Resume music'}
            onClick={() => {
              play('tick')
              void kalki().post(track.playing ? '/api/media/pause' : '/api/media/play', {})
            }}
            className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-text hover:bg-white/20"
          >
            {track.playing ? <Pause size={12} /> : <Play size={12} />}
          </button>
          <button
            type="button"
            aria-label="Close mini player"
            onClick={() => {
              void kalki().post('/api/media/pause', {})
              setTrack(null)
            }}
            className="grid size-6 shrink-0 place-items-center rounded-full text-mut hover:bg-white/10 hover:text-text"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </>
  )
}
