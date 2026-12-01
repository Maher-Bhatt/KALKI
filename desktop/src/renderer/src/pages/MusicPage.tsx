/**
 * Music: live OS/Spotify now-playing controls (/api/media/*) plus built-in instant playback
 * playlists using YouTube embeds — works right away without Spotify API credentials.
 */
import { useEffect, useState } from 'react'
import { ListMusic, Music2, Pause, Play, Plus, SkipBack, SkipForward, Trash2 } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string }
interface TrackItem { id: string; title: string; videoId: string; artist: string }

const STORAGE_KEY = 'kalki.music.tracks.v1'

const STARTER_TRACKS: TrackItem[] = [
  { id: 'lofi', title: 'Lofi Hip Hop Beats to Relax/Study', videoId: 'jfKfPfyJRdk', artist: 'Lofi Girl' },
  { id: 'synth', title: 'Synthwave Radio — Chill / Focus', videoId: '4xDzrJKXOOY', artist: 'Lofi Girl Synth' },
  { id: 'rain', title: 'Rainy Night Ambience & Piano', videoId: 'q76bMs-NwRk', artist: 'Ambient' },
]

function extractYoutubeId(input: string): string | null {
  const s = input.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s
  try {
    const u = new URL(s)
    if (u.hostname.includes('youtu.be')) return u.pathname.replace('/', '').slice(0, 11) || null
    const v = u.searchParams.get('v')
    if (v) return v.slice(0, 11)
  } catch {
    /* ignore */
  }
  return null
}

export function MusicPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [tracks, setTracks] = useState<TrackItem[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      return Array.isArray(saved) && saved.length ? saved : STARTER_TRACKS
    } catch {
      return STARTER_TRACKS
    }
  })
  const [active, setActive] = useState<TrackItem | null>(null)
  const [urlInput, setUrlInput] = useState('')
  const [titleInput, setTitleInput] = useState('')

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks)) } catch { /* ignore */ }
  }, [tracks])

  useEffect(() => {
    if (!ready) return
    let stop = false
    const load = async () => {
      const r = await kalki().get<NowPlaying>('/api/media/now_json')
      if (!stop && r.ok) setMedia(r.data)
    }
    void load()
    const id = setInterval(load, 4000)
    return () => { stop = true; clearInterval(id) }
  }, [ready])

  const addTrack = () => {
    const vid = extractYoutubeId(urlInput)
    if (!vid) return
    play('tick')
    const item: TrackItem = {
      id: `${vid}-${Date.now()}`,
      videoId: vid,
      title: titleInput.trim() || `YouTube Track (${vid})`,
      artist: 'Saved station',
    }
    setTracks((t) => [item, ...t])
    setActive(item)
    setUrlInput('')
    setTitleInput('')
  }

  const playing = media && media.status !== 'NoMedia'

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-10 py-8 kl-content-in">
        <div className="mb-6">
          <h1 className="m-0 font-display text-[26px] font-semibold text-text">Music</h1>
          <p className="mt-1 text-[13px] text-mut">Control system media playback or play focus streams directly inside KALKI.</p>
        </div>

        {/* System media / Spotify bar */}
        <div className="glass-card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex min-w-0 items-center gap-3.5">
            {media?.thumbnail
              ? <img src={media.thumbnail} alt="" className="size-12 rounded-xl object-cover shadow" />
              : <span className="grid size-12 place-items-center rounded-xl bg-[#9a7bea]/18 text-[#c4b0f5]"><Music2 size={20} /></span>}
            <div className="min-w-0">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{media?.source || 'System media'}</div>
              <div className="truncate text-[15px] font-medium text-text">{playing ? media.title : 'Nothing playing on PC'}</div>
              <div className="truncate text-[12.5px] text-mut">{playing ? media.artist : 'Play audio from any app or pick a focus station below'}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous" onClick={() => { play('tick'); void kalki().post('/api/media/prev', {}) }}
              className="kl-btn-press grid size-9 place-items-center rounded-full bg-white/8 text-t2 hover:bg-white/14"><SkipBack size={15} /></button>
            <button type="button" aria-label={media?.status === 'Playing' ? 'Pause' : 'Play'}
              onClick={() => { play('tick'); void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : '/api/media/play', {}) }}
              className="kl-btn-press grid size-10 place-items-center rounded-full bg-fil text-on-fil">
              {media?.status === 'Playing' ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button type="button" aria-label="Next" onClick={() => { play('tick'); void kalki().post('/api/media/next', {}) }}
              className="kl-btn-press grid size-9 place-items-center rounded-full bg-white/8 text-t2 hover:bg-white/14"><SkipForward size={15} /></button>
          </div>
        </div>

        {/* Built-in Focus Player */}
        {active && (
          <div className="glass-card mb-6 overflow-hidden p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-fil">Built-in player</div>
                <div className="text-[14.5px] font-medium text-text">{active.title}</div>
              </div>
              <button type="button" onClick={() => setActive(null)} className="rounded-lg bg-white/8 px-3 py-1 text-[12px] text-t2 hover:bg-white/12">
                Stop player
              </button>
            </div>
            <div className="aspect-video w-full max-w-[520px] overflow-hidden rounded-xl bg-black">
              <iframe
                title={active.title}
                src={`https://www.youtube-nocookie.com/embed/${active.videoId}?autoplay=1`}
                allow="autoplay; encrypted-media"
                className="h-full w-full border-0"
              />
            </div>
          </div>
        )}

        {/* Add YouTube link */}
        <form onSubmit={(e) => { e.preventDefault(); addTrack() }} className="glass-card mb-6 grid gap-2.5 p-4 md:grid-cols-[1fr_200px_auto]">
          <input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste YouTube URL or 11-char video ID to add…"
            className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13px] text-text outline-none focus:border-lst"
          />
          <input
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Station name (optional)"
            className="rounded-xl border border-line bg-inset px-3.5 py-2 text-[13px] text-text outline-none focus:border-lst"
          />
          <button type="submit" disabled={!extractYoutubeId(urlInput)}
            className="kl-btn-press inline-flex items-center justify-center gap-1.5 rounded-xl bg-fil px-4 py-2 text-[12.5px] font-medium text-on-fil disabled:opacity-35">
            <Plus size={14} /> Add & play
          </button>
        </form>

        <h2 className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-faint">
          <ListMusic size={13} /> Saved stations & streams
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tracks.map((tr) => {
            const isNow = active?.id === tr.id
            return (
              <div key={tr.id} className={`glass-card flex flex-col justify-between p-4 ${isNow ? 'ring-1 ring-fil/60' : ''}`}>
                <div>
                  <div className="text-[14px] font-medium text-text">{tr.title}</div>
                  <div className="mt-0.5 text-[12px] text-mut">{tr.artist}</div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <button type="button" onClick={() => { play('tick'); setActive(tr) }}
                    className={`kl-btn-press inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium ${
                      isNow ? 'bg-fil text-on-fil' : 'bg-white/8 text-t2 hover:bg-white/14'
                    }`}>
                    <Play size={12} /> {isNow ? 'Playing' : 'Play'}
                  </button>
                  <button type="button" aria-label="Remove station"
                    onClick={() => setTracks((cur) => cur.filter((x) => x.id !== tr.id))}
                    className="rounded-md p-1.5 text-mut hover:bg-dng/15 hover:text-dng">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
