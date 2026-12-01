/**
 * Music studio: built-in audible streaming (/api/music/stream via kalki-audio://),
 * live scrubbar + animated equalizer, curated vibe stations, playlist URL/screenshot
 * import, preferred app selector (Built-in / Apple Music / Spotify / YouTube), and
 * OS transport controls.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  AudioLines, Camera, ChevronDown, ChevronRight, Link2, ListMusic, Music2,
  Pause, Play, Plus, Radio, SkipBack, SkipForward, Sparkles, Trash2, Volume2,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { play } from '@/audio/sfx'
import { useStore } from '@/state/store'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string; videoId?: string }
interface TrackItem { id: string; title: string; videoId: string; artist: string }
interface Playlist { id: string; title: string; provider: string; sourceUrl?: string; tracks: TrackItem[] }

const VIBES = [
  { label: 'Lo-Fi Study', query: 'lofi hip hop beats', tag: 'Chill' },
  { label: 'Upbeat Focus', query: 'upbeat focus electronic', tag: 'Energy' },
  { label: 'Deep Synth', query: 'synthwave chill instrumental', tag: 'Focus' },
  { label: 'Late Night Jazz', query: 'chill jazz piano', tag: 'Smooth' },
  { label: 'Workout Drive', query: 'high energy workout mix', tag: 'Boost' },
]

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function MusicPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [musicApp, setMusicApp] = useState<string>('auto')
  const [linkInput, setLinkInput] = useState('')
  const [importing, setImporting] = useState(false)
  const [creatingEmpty, setCreatingEmpty] = useState(false)
  const [emptyName, setEmptyName] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [trackQuery, setTrackQuery] = useState('')
  const [musicVol, setMusicVol] = useState(85)
  const [progress, setProgress] = useState({ cur: 0, dur: 0 })
  const [notice, setNotice] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const flash = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice((m) => (m === msg ? '' : m)), 2800)
  }

  const loadPlaylists = useCallback(async () => {
    if (!ready) return
    const [pRes, sRes] = await Promise.all([
      kalki().get<{ playlists?: Playlist[] }>('/api/music/playlists'),
      kalki().get<{ settings?: Record<string, unknown> }>('/api/settings/get'),
    ])
    if (pRes.ok && Array.isArray(pRes.data?.playlists)) setPlaylists(pRes.data.playlists)
    if (sRes.ok && sRes.data?.settings?.MUSIC_APP) {
      setMusicApp(String(sRes.data.settings.MUSIC_APP))
    }
  }, [ready])

  useEffect(() => {
    void loadPlaylists()
  }, [loadPlaylists])

  useEffect(() => {
    if (!ready) return
    let stop = false
    const loadNow = async () => {
      const r = await kalki().get<NowPlaying>('/api/media/now_json')
      if (!stop && r.ok) setMedia(r.data)
    }
    void loadNow()
    const id = setInterval(loadNow, 4000)
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent<{ cur?: number; dur?: number }>).detail
      if (d) setProgress({ cur: d.cur ?? 0, dur: d.dur ?? 0 })
    }
    window.addEventListener('kalki-music-progress', onProgress)
    return () => { stop = true; clearInterval(id); window.removeEventListener('kalki-music-progress', onProgress) }
  }, [ready])

  const importUrl = async () => {
    if (!linkInput.trim() || importing) return
    play('tick')
    setImporting(true)
    const r = await kalki().post<{ ok?: boolean; error?: string; playlists?: Playlist[]; playlist?: Playlist }>('/api/music/import_url', {
      url: linkInput.trim(),
    })
    setImporting(false)
    if (r.ok && Array.isArray(r.data?.playlists)) {
      setPlaylists(r.data.playlists)
      setLinkInput('')
      if (r.data?.playlist?.id) setExpanded((e) => ({ ...e, [r.data!.playlist!.id]: true }))
      flash(`Imported "${r.data?.playlist?.title || 'playlist'}"`)
    } else {
      flash(r.data?.error || 'Could not import that link')
    }
  }

  const onImagePicked = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return
      setImporting(true)
      const r = await kalki().post<{ ok?: boolean; error?: string; playlists?: Playlist[]; playlist?: Playlist }>('/api/music/import_image', {
        image: reader.result,
        title: file.name.replace(/\.[^.]+$/, ''),
      })
      setImporting(false)
      if (r.ok && Array.isArray(r.data?.playlists)) {
        setPlaylists(r.data.playlists)
        if (r.data?.playlist?.id) setExpanded((ex) => ({ ...ex, [r.data!.playlist!.id]: true }))
        flash(`Extracted tracks from screenshot`)
      } else {
        flash(r.data?.error || 'Could not read tracks from that image')
      }
    }
    reader.readAsDataURL(file)
  }

  const createPlaylist = async () => {
    const t = emptyName.trim()
    if (!t) return
    play('tick')
    const r = await kalki().post<{ playlists?: Playlist[] }>('/api/music/playlists', {
      action: 'create',
      title: t,
      tracks: [],
    })
    if (r.ok && Array.isArray(r.data?.playlists)) {
      setPlaylists(r.data.playlists)
      setEmptyName('')
      setCreatingEmpty(false)
      flash(`Created "${t}"`)
    }
  }

  const refreshMedia = async () => {
    const r = await kalki().get<NowPlaying>('/api/media/now_json')
    if (r.ok) setMedia(r.data)
  }

  const transport = async (endpoint: '/api/media/prev' | '/api/media/play' | '/api/media/pause' | '/api/media/next') => {
    play('tick')
    await kalki().post(endpoint, {})
    await refreshMedia()
  }

  const playVibe = async (query: string, label: string) => {
    play('tick')
    await kalki().post('/api/music/play', { query })
    await refreshMedia()
    flash(`Playing ${label}`)
  }

  const playTrack = async (tr: TrackItem) => {
    play('tick')
    await kalki().post('/api/music/play', {
      videoId: tr.videoId,
      title: tr.title,
      artist: tr.artist,
    })
    await refreshMedia()
    flash(`Playing ${tr.title}`)
  }

  const playPlaylist = async (pl: Playlist) => {
    play('tick')
    await kalki().post('/api/music/play', { playlistId: pl.id })
    await refreshMedia()
    flash(`Playing ${pl.title}`)
  }

  const addTrackToPlaylist = async (playlistId: string) => {
    const q = trackQuery.trim()
    if (!q) return
    play('tick')
    const r = await kalki().post<{ ok?: boolean; playlists?: Playlist[]; error?: string }>('/api/music/playlists', {
      action: 'add_track',
      playlistId,
      query: q,
    })
    if (r.ok && Array.isArray(r.data?.playlists)) {
      setPlaylists(r.data.playlists)
      setTrackQuery('')
      setAddingTo(null)
      flash('Track added')
    } else {
      flash(r.data?.error || 'Could not add that track')
    }
  }

  const deletePlaylist = async (id: string) => {
    play('tick')
    const r = await kalki().post<{ playlists?: Playlist[] }>('/api/music/playlists', { action: 'delete', id })
    if (r.ok && Array.isArray(r.data?.playlists)) setPlaylists(r.data.playlists)
  }

  const removeTrack = async (playlistId: string, trackId: string) => {
    play('tick')
    const r = await kalki().post<{ playlists?: Playlist[] }>('/api/music/playlists', {
      action: 'remove_track',
      playlistId,
      trackId,
    })
    if (r.ok && Array.isArray(r.data?.playlists)) setPlaylists(r.data.playlists)
  }

  const changeMusicApp = async (val: string) => {
    play('tick')
    setMusicApp(val)
    await kalki().post('/api/settings/save', { MUSIC_APP: val })
    flash(`Default player set to ${val.replace('_', ' ')}`)
  }

  const isPlaying = media?.status === 'Playing'
  const active = media && media.status !== 'NoMedia'

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[900px] space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[24px] font-semibold tracking-tight text-text">Music & Vibes</h1>
            <p className="m-0 mt-1 text-[13px] text-mut">Direct in-app audio streaming, vibe stations, and imported playlists.</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Preferred music app"
              value={musicApp}
              onChange={(e) => void changeMusicApp(e.target.value)}
              className="surface-pill rounded-full px-3 py-1.5 text-[12px] text-t2 outline-none"
            >
              <option value="auto">Auto (Apple Music / Built-in)</option>
              <option value="youtube">Built-in KALKI Stream</option>
              <option value="apple_music">Apple Music + Auto-Fallback</option>
              <option value="spotify">Spotify Connected</option>
            </select>
            {notice && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-text">{notice}</span>}
          </div>
        </header>

        {/* Now Playing Hero Stage */}
        <section className="glass-card relative overflow-hidden p-5">
          {media?.thumbnail && (
            <img src={media.thumbnail} alt="" className="pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-12 blur-3xl" />
          )}
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              {media?.thumbnail
                ? <img src={media.thumbnail} alt="" className="size-16 shrink-0 rounded-2xl object-cover shadow-lg ring-1 ring-white/10" />
                : <div className="tone-amber grid size-16 shrink-0 place-items-center rounded-2xl shadow-lg"><Music2 size={24} /></div>}
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
                  <span>{media?.source || 'KALKI Audio Engine'}</span>
                  {isPlaying && (
                    <span className="inline-flex items-end gap-[2px] h-3">
                      <span className="w-[2px] animate-pulse rounded-full bg-fil h-2" />
                      <span className="w-[2px] animate-pulse rounded-full bg-fil h-3 [animation-delay:120ms]" />
                      <span className="w-[2px] animate-pulse rounded-full bg-fil h-2.5 [animation-delay:240ms]" />
                    </span>
                  )}
                </div>
                <div className="mt-1 truncate font-display text-[19px] font-semibold text-text">
                  {active ? media.title : 'Pick a vibe station or playlist below'}
                </div>
                <div className="truncate text-[13px] text-mut">{active ? media.artist : 'Plays audibly inside KALKI with voice ducking'}</div>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                onClick={() => void (active ? transport(isPlaying ? '/api/media/pause' : '/api/media/play') : playVibe('lofi hip hop beats', 'Lo-Fi Study'))}
                className="kl-btn-press grid size-10 place-items-center rounded-full bg-fil text-on-fil shadow-md">
                {isPlaying ? <Pause size={17} /> : <Play size={17} />}
              </button>
              <button type="button" aria-label="Next" onClick={() => void transport('/api/media/next')}
                className="kl-btn-press surface-pill grid size-9 place-items-center rounded-full text-t2"><SkipForward size={15} /></button>
            </div>
          </div>

          {progress.dur > 0 && (
            <div className="relative mt-4 flex items-center gap-3 text-[11px] font-mono text-mut">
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

        {/* Quick Vibe Stations */}
        <section className="glass-card p-4">
          <div className="mb-2.5 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
            <Radio size={12} className="text-fil" /> Instant Vibe Stations
          </div>
          <div className="flex flex-wrap gap-2">
            {VIBES.map((v) => (
              <button
                key={v.label}
                type="button"
                onClick={() => void playVibe(v.query, v.label)}
                className="kl-btn-press surface-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] text-text"
              >
                <AudioLines size={12} className="text-fil" />
                <span>{v.label}</span>
                <span className="rounded-full bg-overlay px-1.5 py-0.5 text-[10px] text-mut">{v.tag}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Import Playlist Card */}
        <section className="glass-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="text-fil" />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Import a playlist</span>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setCreatingEmpty((c) => !c)}
                className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] text-t2">
                <Plus size={12} /> New playlist
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={importing}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] text-t2 disabled:opacity-45">
                <Camera size={12} /> Scan screenshot
              </button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onImagePicked} />
            </div>
          </div>

          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void importUrl() }}>
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-subtle bg-raised/60 px-3 py-2 focus-within:border-lst">
              <Link2 size={14} className="shrink-0 text-mut" />
              <input
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="Paste a Spotify, YouTube, or Apple Music playlist URL…"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
              />
            </div>
            <button type="submit" disabled={!linkInput.trim() || importing}
              className="kl-btn-press rounded-xl bg-fil px-4 py-2 text-[13px] font-medium text-on-fil disabled:opacity-40">
              {importing ? 'Importing…' : 'Import'}
            </button>
          </form>

          {creatingEmpty && (
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void createPlaylist() }}>
              <input
                value={emptyName}
                onChange={(e) => setEmptyName(e.target.value)}
                placeholder="Playlist name…"
                className="min-w-0 flex-1 rounded-xl border border-subtle bg-raised/60 px-3 py-1.5 text-[13px] text-text outline-none focus:border-lst"
                autoFocus
              />
              <button type="submit" disabled={!emptyName.trim()}
                className="kl-btn-press rounded-xl bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-40">Create</button>
            </form>
          )}
        </section>

        {/* Playlists & Tracks */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
            <ListMusic size={12} /> Your Playlists ({playlists.length})
          </div>
          {playlists.length === 0 ? (
            <div className="glass-card p-6 text-center text-[13px] text-mut">
              No saved playlists yet. Tap a Vibe Station above or import any link to get started.
            </div>
          ) : playlists.map((pl) => {
            const isOpen = !!expanded[pl.id]
            return (
              <div key={pl.id} className="glass-card overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <button
                    type="button"
                    onClick={() => setExpanded((ex) => ({ ...ex, [pl.id]: !isOpen }))}
                    className="grid size-7 place-items-center rounded-lg text-mut hover:bg-float hover:text-text"
                    aria-label={isOpen ? 'Collapse tracks' : 'Expand tracks'}
                  >
                    {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpanded((ex) => ({ ...ex, [pl.id]: !isOpen }))}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[14px] font-medium text-text">{pl.title}</div>
                    <div className="text-[11.5px] text-mut">{pl.tracks.length} tracks · {pl.provider}</div>
                  </button>
                  <button type="button" onClick={() => { setAddingTo(addingTo === pl.id ? null : pl.id); setExpanded((ex) => ({ ...ex, [pl.id]: true })) }}
                    className="kl-btn-press surface-pill rounded-full px-2.5 py-1 text-[11.5px] text-t2">+ Add track</button>
                  {pl.tracks.length > 0 && (
                    <button type="button" onClick={() => void playPlaylist(pl)}
                      className="kl-btn-press inline-flex items-center gap-1 rounded-full bg-fil px-3 py-1 text-[12px] font-medium text-on-fil">
                      <Play size={11} /> Play
                    </button>
                  )}
                  <button type="button" aria-label={`Delete ${pl.title}`} onClick={() => void deletePlaylist(pl.id)}
                    className="grid size-7 place-items-center rounded-lg text-faint hover:bg-dng/15 hover:text-dng"><Trash2 size={13} /></button>
                </div>

                {addingTo === pl.id && (
                  <form className="flex gap-2 border-t border-subtle bg-inset/40 px-4 py-2.5"
                    onSubmit={(e) => { e.preventDefault(); void addTrackToPlaylist(pl.id) }}>
                    <input value={trackQuery} onChange={(e) => setTrackQuery(e.target.value)}
                      placeholder="Song name or artist…"
                      className="min-w-0 flex-1 rounded-lg border border-subtle bg-raised px-2.5 py-1 text-[12.5px] text-text outline-none" autoFocus />
                    <button type="submit" disabled={!trackQuery.trim()}
                      className="kl-btn-press rounded-lg bg-fil px-3 py-1 text-[12px] font-medium text-on-fil disabled:opacity-40">Add</button>
                  </form>
                )}

                {isOpen && (
                  <div className="divide-y divide-subtle border-t border-subtle">
                    {pl.tracks.length === 0 ? (
                      <div className="px-4 py-3 text-[12.5px] text-mut">Empty playlist — add a song or scan a screenshot.</div>
                    ) : pl.tracks.map((tr) => (
                      <div key={tr.id} className="flex items-center gap-3 px-4 py-2.5 hover:bg-float/35">
                        <button type="button" onClick={() => void playTrack(tr)}
                          className="surface-pill grid size-7 shrink-0 place-items-center rounded-full text-t2 hover:bg-fil hover:text-on-fil"
                          aria-label={`Play ${tr.title}`}>
                          <Play size={11} />
                        </button>
                        <button type="button" onClick={() => void playTrack(tr)} className="min-w-0 flex-1 text-left">
                          <div className="truncate text-[13px] text-text">{tr.title}</div>
                          <div className="truncate text-[11px] text-mut">{tr.artist}</div>
                        </button>
                        <button type="button" aria-label={`Remove ${tr.title}`} onClick={() => void removeTrack(pl.id, tr.id)}
                          className="grid size-6 place-items-center rounded text-faint hover:text-dng"><Trash2 size={12} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </section>
      </div>
    </div>
  )
}
