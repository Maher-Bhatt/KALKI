/**
 * Hero player card for Music Studio (art, equalizer, transport, volume, seekbar).
 */
import { Disc3, Pause, Play, SkipBack, SkipForward, Volume2 } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { EqVisualizer, FALLBACK_STATIONS, fmtTime, type NowPlaying, type StationItem, TrackBadges } from './musicShared'

export function HeroPlayerCard(p: {
  media: NowPlaying | null
  active: boolean
  isPlaying: boolean
  musicVol: number
  setMusicVol: (vol: number) => void
  progress: { cur: number; dur: number }
  stations: StationItem[]
  transport: (endpoint: '/api/media/prev' | '/api/media/play' | '/api/media/pause' | '/api/media/next') => Promise<void>
  playStation: (st: StationItem) => Promise<void>
}) {
  const { media, active, isPlaying, musicVol, setMusicVol, progress, stations, transport, playStation } = p
  return (
    <section className="glass-card relative overflow-hidden p-5">
      {media?.thumbnail && (
        <img src={media.thumbnail} alt="" className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-15 blur-3xl" />
      )}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative shrink-0">
            {media?.thumbnail
              ? <img src={media.thumbnail} alt="" className="size-18 rounded-2xl object-cover shadow-xl ring-1 ring-white/15" />
              : <div className="tone-amber grid size-18 place-items-center rounded-2xl shadow-lg"><Disc3 size={28} className={isPlaying ? 'animate-spin' : ''} style={{ animationDuration: '6s' }} /></div>}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.15em] text-faint">
              <span>{media?.source || 'KALKI Audio Engine'}</span>
              <EqVisualizer active={isPlaying} />
              {active && <TrackBadges region={media?.region} offline={media?.offline} trackId={media?.trackId} />}
            </div>
            <div className="mt-1 truncate font-display text-[21px] font-semibold text-text">
              {active ? media?.title : 'Ready to play'}
            </div>
            <div className="truncate text-[13px] text-mut">
              {active ? (media?.artist || 'Streaming') : 'Search any track below or tap a vibe station'}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="surface-pill flex items-center gap-1.5 rounded-full px-3 py-1.5" title={`Volume ${musicVol}%`}>
            <Volume2 size={13} className="text-mut" />
            <input
              type="range"
              min={0}
              max={100}
              aria-label="Music volume"
              value={musicVol}
              onChange={(e) => {
                const vol = Number(e.target.value)
                setMusicVol(vol)
                void kalki().post('/api/music/volume', { volume: vol })
              }}
              className="w-20 accent-[var(--color-fil)]"
            />
          </div>
          <button type="button" aria-label="Previous" onClick={() => void transport('/api/media/prev')}
            className="kl-btn-press surface-pill grid size-9 place-items-center rounded-full text-t2"><SkipBack size={15} /></button>
          <button type="button" aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={() => void (active ? transport(isPlaying ? '/api/media/pause' : '/api/media/play') : playStation(stations[0] || FALLBACK_STATIONS[0]))}
            className="kl-btn-press grid size-11 place-items-center rounded-full bg-fil text-on-fil shadow-lg">
            {isPlaying ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button type="button" aria-label="Next" onClick={() => void transport('/api/media/next')}
            className="kl-btn-press surface-pill grid size-9 place-items-center rounded-full text-t2"><SkipForward size={15} /></button>
        </div>
      </div>

      {progress.dur > 0 && (
        <div className="relative mt-4 flex items-center gap-3 font-mono text-[11px] text-mut">
          <span className="w-10 text-right">{fmtTime(progress.cur)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, progress.dur)}
            value={Math.min(progress.dur, progress.cur)}
            onChange={(e) => {
              const t = Number(e.target.value)
              window.dispatchEvent(new CustomEvent('kalki-music-seek', { detail: { time: t } }))
            }}
            aria-label="Seek track position"
            className="h-1 flex-1 cursor-pointer accent-[var(--color-fil)]"
          />
          <span className="w-10">{fmtTime(progress.dur)}</span>
        </div>
      )}
    </section>
  )
}
