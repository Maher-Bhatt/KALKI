/**
 * Music Studio: visual dark-glass player, segmented player switcher, live song search,
 * 1-click Vibe Stations, side-by-side Playlists + Up Next Queue, and URL/screenshot import.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  AudioLines, Camera, ChevronDown, ChevronRight, Disc3, Link2, ListMusic,
  Music2, Pause, Play, Plus, Radio, Search, SkipBack, SkipForward, Trash2, Volume2,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'

interface TrackItem { id?: string; title: string; videoId: string; artist: string; thumbnail?: string | null }
interface NowPlaying {
  status: string
  title: string
  artist: string
  thumbnail: string | null
  source: string
  videoId?: string
  queue?: TrackItem[]
  queueIndex?: number
}
interface Playlist { id: string; title: string; provider: string; sourceUrl?: string; tracks: TrackItem[] }

const VIBES = [
  { label: 'Lo-Fi Study', query: 'lofi hip hop beats', tag: 'Chill' },
  { label: 'Upbeat Focus', query: 'upbeat focus electronic', tag: 'Energy' },
  { label: 'Deep Synth', query: 'synthwave chill instrumental', tag: 'Focus' },
  { label: 'Late Night Jazz', query: 'chill jazz piano', tag: 'Smooth' },
  { label: 'Workout Drive', query: 'high energy workout mix', tag: 'Boost' },
]

const PLAYERS: Array<[string, string]> = [
  ['auto', 'Auto'],
  ['youtube', 'Built-in'],
  ['apple_music', 'Apple Music'],
  ['spotify', 'Spotify'],
]

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

function EqVisualizer({ active }: { active: boolean }) {
  return (
    <div className="flex h-4 items-end gap-[2.5px]" aria-hidden="true">
      {[0.65, 1.0, 0.5, 0.9, 0.72].map((h, i) => (
        <span
          key={i}
          className={`w-[2.5px] rounded-full bg-fil transition-all duration-150 ${active ? 'animate-pulse' : 'opacity-35'}`}
          style={{
            height: active ? `${Math.round(5 + h * 11)}px` : '3px',
            animationDelay: `${i * 95}ms`,
          }}
        />
      ))}
    </div>
  )
}

export function MusicPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [musicApp, setMusicApp] = useState<string>('auto')
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<TrackItem[]>([])
  const [showImport, setShowImport] = useState(false)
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
    const id = setInterval(loadNow, 3000)
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent<{ cur?: number; dur?: number }>).detail
      if (d) setProgress({ cur: d.cur ?? 0, dur: d.dur ?? 0 })
    }
    window.addEventListener('kalki-music-progress', onProgress)
    return () => { stop = true; clearInterval(id); window.removeEventListener('kalki-music-progress', onProgress) }
  }, [ready])

  const searchSongs = async () => {
    const q = searchQuery.trim()
    if (!q || searching) return
    setSearching(true)
    const r = await kalki().post<{ ok?: boolean; tracks?: TrackItem[] }>('/api/music/search', { query: q, limit: 8 })
    setSearching(false)
    if (r.ok && Array.isArray(r.data?.tracks)) {
      setSearchResults(r.data.tracks)
      if (r.data.tracks.length === 0) flash('No matching tracks found.')
    }
  }

  const importUrl = async () => {
    if (!linkInput.trim() || importing) return
    setImporting(true)
    const r = await kalki().post<{ ok?: boolean; error?: string; playlists?: Playlist[]; playlist?: Playlist }>('/api/music/import_url', {
      url: linkInput.trim(),
    })
    setImporting(false)
    if (r.ok && Array.isArray(r.data?.playlists)) {
      setPlaylists(r.data.playlists)
      setLinkInput('')
      setShowImport(false)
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
        setShowImport(false)
        if (r.data?.playlist?.id) setExpanded((ex) => ({ ...ex, [r.data!.playlist!.id]: true }))
        flash('Extracted tracks from screenshot')
      } else {
        flash(r.data?.error || 'Could not read tracks from that image')
      }
    }
    reader.readAsDataURL(file)
  }

  const createPlaylist = async () => {
    const t = emptyName.trim()
    if (!t) return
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
    await kalki().post(endpoint, {})
    await refreshMedia()
  }

  const playVibe = async (query: string, label: string) => {
    await kalki().post('/api/music/play', { query })
    await refreshMedia()
    flash(`Playing ${label}`)
  }

  const playTrack = async (tr: TrackItem) => {
    await kalki().post('/api/music/play', {
      videoId: tr.videoId,
      title: tr.title,
      artist: tr.artist,
    })
    await refreshMedia()
    flash(`Playing ${tr.title}`)
  }

  const playPlaylist = async (pl: Playlist) => {
    await kalki().post('/api/music/play', { playlistId: pl.id })
    await refreshMedia()
    flash(`Playing ${pl.title}`)
  }

  const saveSearchTrackToPlaylist = async (playlistId: string, tr: TrackItem) => {
    const r = await kalki().post<{ ok?: boolean; playlists?: Playlist[] }>('/api/music/playlists', {
      action: 'add_track',
      id: playlistId,
      query: tr.title,
      url: tr.videoId ? `https://www.youtube.com/watch?v=${tr.videoId}` : '',
    })
    if (r.ok && Array.isArray(r.data?.playlists)) {
      setPlaylists(r.data.playlists)
      flash('Saved to playlist')
    }
  }

  const addTrackToPlaylist = async (playlistId: string) => {
    const q = trackQuery.trim()
    if (!q) return
    const r = await kalki().post<{ ok?: boolean; playlists?: Playlist[]; error?: string }>('/api/music/playlists', {
      action: 'add_track',
      id: playlistId,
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
    const r = await kalki().post<{ playlists?: Playlist[] }>('/api/music/playlists', { action: 'delete', id })
    if (r.ok && Array.isArray(r.data?.playlists)) setPlaylists(r.data.playlists)
  }

  const removeTrack = async (playlistId: string, trackId: string) => {
    const r = await kalki().post<{ playlists?: Playlist[] }>('/api/music/playlists', {
      action: 'remove_track',
      id: playlistId,
      trackId,
    })
    if (r.ok && Array.isArray(r.data?.playlists)) setPlaylists(r.data.playlists)
  }

  const changeMusicApp = async (val: string) => {
    setMusicApp(val)
    await kalki().post('/api/settings/save', { MUSIC_APP: val })
    flash(`Player: ${PLAYERS.find(([k]) => k === val)?.[1] || val}`)
  }

  const isPlaying = media?.status === 'Playing'
  const active = media && media.status !== 'NoMedia' && !!media.title && media.title !== 'Nothing playing'
  const queue = Array.isArray(media?.queue) ? media.queue : []

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[960px] space-y-5">

        {/* Header + Segmented Player Source */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[25px] font-semibold tracking-tight text-text">Music Studio</h1>
            <p className="m-0 mt-0.5 text-[13px] text-mut">Instant built-in radio, song search, or hands-free Apple Music &amp; Spotify.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {notice && <span className="surface-pill kl-toast-in rounded-full px-3 py-1 text-[12px] text-ok">{notice}</span>}
            <div role="radiogroup" aria-label="Preferred music app" className="surface-pill inline-flex rounded-full p-0.5">
              {PLAYERS.map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  role="radio"
                  aria-checked={musicApp === val}
                  onClick={() => void changeMusicApp(val)}
                  className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                    musicApp === val ? 'bg-fil font-medium text-on-fil' : 'text-mut hover:text-text'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </header>

        {musicApp === 'spotify' && !status?.spotifyConfigured && (
          <div className="glass-card border border-warn/35 px-4 py-2.5 text-[12px] text-t2">
            Spotify Web API is not linked yet — link your Spotify Client ID &amp; Secret under <strong>Assistant → Integrations</strong> for full Spotify playback, or use <strong>Built-in</strong> / <strong>Auto</strong> right now.
          </div>
        )}

        {/* Hero Player Card */}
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
                </div>
                <div className="mt-1 truncate font-display text-[21px] font-semibold text-text">
                  {active ? media.title : 'Ready to play'}
                </div>
                <div className="truncate text-[13px] text-mut">
                  {active ? (media.artist || 'Streaming') : 'Search any track below or tap a vibe station'}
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
                onClick={() => void (active ? transport(isPlaying ? '/api/media/pause' : '/api/media/play') : playVibe('lofi hip hop beats', 'Lo-Fi Study'))}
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

        {/* Search + Instant Vibe Stations */}
        <div className="space-y-3">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void searchSongs() }}>
            <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line bg-inset px-3.5 py-2 focus-within:border-fil">
              <Search size={15} className="shrink-0 text-mut" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any song, artist, album or vibe…"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] text-text outline-none placeholder:text-faint"
              />
            </div>
            <button type="submit" disabled={!searchQuery.trim() || searching}
              className="kl-btn-press rounded-xl bg-fil px-5 py-2 text-[13px] font-medium text-on-fil disabled:opacity-40">
              {searching ? 'Searching…' : 'Search'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
              <Radio size={11} className="text-fil" /> Stations
            </span>
            {VIBES.map((v) => (
              <button
                key={v.label}
                type="button"
                onClick={() => void playVibe(v.query, v.label)}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] text-t2 hover:text-text"
              >
                <AudioLines size={11} className="text-fil" />
                <span>{v.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Search Results */}
        {searchResults.length > 0 && (
          <section className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Search Results</span>
              <button type="button" onClick={() => setSearchResults([])} className="text-[11.5px] text-mut hover:text-text">Clear</button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {searchResults.map((tr) => (
                <div key={tr.videoId} className="flex items-center gap-3 rounded-xl bg-inset/60 p-2.5 hover:bg-float/50">
                  <button type="button" onClick={() => void playTrack(tr)} className="relative shrink-0 overflow-hidden rounded-lg">
                    {tr.thumbnail
                      ? <img src={tr.thumbnail} alt="" className="size-11 object-cover" />
                      : <div className="tone-amber grid size-11 place-items-center"><Music2 size={16} /></div>}
                    <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition-opacity hover:opacity-100">
                      <Play size={14} fill="currentColor" />
                    </span>
                  </button>
                  <button type="button" onClick={() => void playTrack(tr)} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-[13px] font-medium text-text">{tr.title}</div>
                    <div className="truncate text-[11.5px] text-mut">{tr.artist}</div>
                  </button>
                  {playlists[0] && (
                    <button type="button" title={`Save to ${playlists[0].title}`}
                      onClick={() => void saveSearchTrackToPlaylist(playlists[0].id, tr)}
                      className="surface-pill rounded-lg px-2 py-1 text-[11px] text-t2 hover:text-text">
                      + Save
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Split Lower Deck: Playlists + Up Next Queue */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
          <section className="glass-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <ListMusic size={12} /> Playlists ({playlists.length})
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setCreatingEmpty((c) => !c)}
                  className="surface-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-t2 hover:text-text">
                  <Plus size={11} /> New
                </button>
                <button type="button" onClick={() => setShowImport((v) => !v)}
                  className="surface-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-t2 hover:text-text">
                  <Link2 size={11} /> Import
                </button>
                <button type="button" onClick={() => fileRef.current?.click()} disabled={importing}
                  className="surface-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] text-t2 hover:text-text disabled:opacity-45">
                  <Camera size={11} /> Scan
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onImagePicked} />
              </div>
            </div>

            {creatingEmpty && (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void createPlaylist() }}>
                <input
                  value={emptyName}
                  onChange={(e) => setEmptyName(e.target.value)}
                  placeholder="Playlist name…"
                  className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-fil"
                  autoFocus
                />
                <button type="submit" disabled={!emptyName.trim()}
                  className="rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40">Create</button>
              </form>
            )}

            {showImport && (
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void importUrl() }}>
                <input
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder="Paste Spotify, YouTube, or Apple Music URL…"
                  className="min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 py-1.5 text-[12.5px] text-text outline-none focus:border-fil"
                  autoFocus
                />
                <button type="submit" disabled={!linkInput.trim() || importing}
                  className="rounded-xl bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-40">
                  {importing ? 'Importing…' : 'Go'}
                </button>
              </form>
            )}

            {playlists.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-mut">
                No playlists yet. Click <strong>+ New</strong> or <strong>Import</strong> above.
              </div>
            ) : (
              <div className="space-y-2">
                {playlists.map((pl) => {
                  const isOpen = !!expanded[pl.id]
                  return (
                    <div key={pl.id} className="overflow-hidden rounded-xl border border-subtle bg-inset/45">
                      <div className="flex items-center gap-2 px-3 py-2.5">
                        <button type="button" onClick={() => setExpanded((ex) => ({ ...ex, [pl.id]: !isOpen }))}
                          className="grid size-6 place-items-center rounded text-mut hover:text-text" aria-label={isOpen ? 'Collapse' : 'Expand'}>
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                        <button type="button" onClick={() => setExpanded((ex) => ({ ...ex, [pl.id]: !isOpen }))} className="min-w-0 flex-1 text-left">
                          <div className="truncate text-[13px] font-medium text-text">{pl.title}</div>
                          <div className="text-[11px] text-mut">{pl.tracks.length} tracks · {pl.provider}</div>
                        </button>
                        <button type="button" onClick={() => { setAddingTo(addingTo === pl.id ? null : pl.id); setExpanded((ex) => ({ ...ex, [pl.id]: true })) }}
                          className="surface-pill rounded-full px-2 py-0.5 text-[11px] text-t2">+ Track</button>
                        {pl.tracks.length > 0 && (
                          <button type="button" onClick={() => void playPlaylist(pl)}
                            className="inline-flex items-center gap-1 rounded-full bg-fil px-2.5 py-0.5 text-[11.5px] font-medium text-on-fil">
                            <Play size={10} /> Play
                          </button>
                        )}
                        <button type="button" aria-label={`Delete ${pl.title}`} onClick={() => void deletePlaylist(pl.id)}
                          className="grid size-6 place-items-center rounded text-faint hover:text-dng"><Trash2 size={12} /></button>
                      </div>

                      {addingTo === pl.id && (
                        <form className="flex gap-2 border-t border-subtle px-3 py-2"
                          onSubmit={(e) => { e.preventDefault(); void addTrackToPlaylist(pl.id) }}>
                          <input value={trackQuery} onChange={(e) => setTrackQuery(e.target.value)} placeholder="Song name or artist…"
                            className="min-w-0 flex-1 rounded-lg border border-subtle bg-raised px-2.5 py-1 text-[12px] text-text outline-none" autoFocus />
                          <button type="submit" disabled={!trackQuery.trim()}
                            className="rounded-lg bg-fil px-3 py-1 text-[11.5px] font-medium text-on-fil disabled:opacity-40">Add</button>
                        </form>
                      )}

                      {isOpen && (
                        <div className="divide-y divide-subtle border-t border-subtle">
                          {pl.tracks.length === 0 ? (
                            <div className="px-3 py-2.5 text-[12px] text-mut">Empty playlist.</div>
                          ) : pl.tracks.map((tr, i) => (
                            <div key={tr.id || `${tr.videoId}-${i}`} className="flex items-center gap-2.5 px-3 py-2 hover:bg-float/35">
                              <button type="button" onClick={() => void playTrack(tr)}
                                className="surface-pill grid size-6 shrink-0 place-items-center rounded-full text-t2 hover:bg-fil hover:text-on-fil" aria-label={`Play ${tr.title}`}>
                                <Play size={10} />
                              </button>
                              <button type="button" onClick={() => void playTrack(tr)} className="min-w-0 flex-1 text-left">
                                <div className="truncate text-[12.5px] text-text">{tr.title}</div>
                                <div className="truncate text-[10.5px] text-mut">{tr.artist}</div>
                              </button>
                              {tr.id && (
                                <button type="button" aria-label={`Remove ${tr.title}`} onClick={() => void removeTrack(pl.id, tr.id!)}
                                  className="grid size-5 place-items-center rounded text-faint hover:text-dng"><Trash2 size={11} /></button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <section className="glass-card flex flex-col p-4">
            <div className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              <ListMusic size={12} className="text-fil" /> Up Next ({queue.length})
            </div>
            {queue.length === 0 ? (
              <div className="grid flex-1 place-items-center py-8 text-center text-[12.5px] text-mut">
                Play a station, search result, or playlist to populate your queue.
              </div>
            ) : (
              <div className="scroll-quiet max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                {queue.map((qItem, idx) => {
                  const isCurrent = idx === media?.queueIndex
                  return (
                    <button key={`${qItem.videoId}-${idx}`} type="button" onClick={() => void playTrack(qItem)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                        isCurrent ? 'bg-fil/18 text-text' : 'hover:bg-float/45 text-mut hover:text-text'
                      }`}>
                      <span className="w-4 font-mono text-[10px] opacity-65">{idx + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{qItem.title}</div>
                        <div className="truncate text-[10.5px] opacity-65">{qItem.artist}</div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
