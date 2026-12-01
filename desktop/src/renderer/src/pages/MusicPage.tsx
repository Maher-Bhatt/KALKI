/**
 * Music: Spotify / Apple Music / YouTube / Deezer playlist link importer, screenshot track
 * extraction (/api/music/import_image), built-in persistent player, and OS media controls.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { ImageUp, Link2, ListMusic, Music2, Pause, Play, Plus, SkipBack, SkipForward, Trash2 } from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { play } from '@/audio/sfx'

interface NowPlaying { status: string; title: string; artist: string; thumbnail: string | null; source: string; videoId?: string }
interface TrackItem { id: string; title: string; videoId: string; artist: string }
interface Playlist { id: string; title: string; provider: string; sourceUrl?: string; tracks: TrackItem[] }

export function MusicPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [linkInput, setLinkInput] = useState('')
  const [importing, setImporting] = useState(false)
  const [creatingEmpty, setCreatingEmpty] = useState(false)
  const [emptyName, setEmptyName] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [trackQuery, setTrackQuery] = useState('')
  const [notice, setNotice] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const flash = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice((m) => (m === msg ? '' : m)), 2800)
  }

  const loadPlaylists = useCallback(async () => {
    if (!ready) return
    const r = await kalki().get<{ playlists?: Playlist[] }>('/api/music/playlists')
    if (r.ok && Array.isArray(r.data?.playlists)) setPlaylists(r.data.playlists)
  }, [ready])

  useEffect(() => {
    void loadPlaylists()
  }, [loadPlaylists])

  useEffect(() => {
    if (!ready) return
    let stop = false
    const load = async () => {
      const r = await kalki().get<NowPlaying>('/api/media/now_json')
      if (!stop && r.ok) setMedia(r.data)
    }
    void load()
    const id = setInterval(load, 3500)
    return () => { stop = true; clearInterval(id) }
  }, [ready])

  const importUrl = async () => {
    if (!linkInput.trim() || importing) return
    play('tick')
    setImporting(true)
    const r = await kalki().post<{ ok?: boolean; error?: string; playlists?: Playlist[]; playlist?: Playlist }>('/api/music/import_url', {
      url: linkInput.trim(),
    })
    setImporting(false)
    if (r.ok && r.data?.ok) {
      if (Array.isArray(r.data.playlists)) setPlaylists(r.data.playlists)
      setLinkInput('')
      flash(`Imported "${r.data.playlist?.title || 'Playlist'}"`)
    } else {
      flash(r.data?.error || 'Could not import that link')
    }
  }

  const importScreenshot = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImporting(true)
    flash('Reading tracks from screenshot…')
    const reader = new FileReader()
    reader.onload = async () => {
      const dataUrl = String(reader.result || '')
      const r = await kalki().post<{ ok?: boolean; error?: string; playlists?: Playlist[]; playlist?: Playlist }>('/api/music/import_image', {
        image: dataUrl,
      })
      setImporting(false)
      if (r.ok && r.data?.ok) {
        if (Array.isArray(r.data.playlists)) setPlaylists(r.data.playlists)
        flash(`Extracted "${r.data.playlist?.title || 'Playlist'}"`)
      } else {
        flash(r.data?.error || 'Could not extract songs from image')
      }
    }
    reader.readAsDataURL(file)
  }

  const createEmpty = async () => {
    if (!emptyName.trim()) return
    play('tick')
    const r = await kalki().post<{ playlists?: Playlist[] }>('/api/music/playlists', {
      action: 'create',
      title: emptyName.trim(),
      tracks: [],
    })
    if (r.ok && Array.isArray(r.data?.playlists)) setPlaylists(r.data.playlists)
    setEmptyName('')
    setCreatingEmpty(false)
    flash('Playlist created')
  }

  const refreshNow = useCallback(async () => {
    const r = await kalki().get<NowPlaying>('/api/media/now_json')
    if (r.ok) setMedia(r.data)
  }, [])

  const transport = async (endpoint: '/api/media/prev' | '/api/media/play' | '/api/media/pause' | '/api/media/next') => {
    play('tick')
    await kalki().post(endpoint, {})
    await refreshNow()
  }

  const playTrack = async (tr: TrackItem) => {
    play('tick')
    await kalki().post('/api/music/play', {
      videoId: tr.videoId,
      title: tr.title,
      artist: tr.artist,
    })
    await refreshNow()
  }

  const playPlaylist = async (pl: Playlist) => {
    if (!pl.tracks.length) return
    play('tick')
    await kalki().post('/api/music/play', { playlistId: pl.id })
    await refreshNow()
    flash(`Playing "${pl.title}"`)
  }

  const addTrack = async (playlistId: string) => {
    const q = trackQuery.trim()
    if (!q) return
    play('tick')
    const isUrl = /^https?:\/\//i.test(q)
    const r = await kalki().post<{ ok?: boolean; playlists?: Playlist[]; error?: string }>('/api/music/playlists', {
      action: 'add_track',
      id: playlistId,
      ...(isUrl ? { url: q } : { query: q }),
    })
    if (r.ok && Array.isArray(r.data?.playlists)) {
      setPlaylists(r.data.playlists)
      setTrackQuery('')
      setAddingTo(null)
      flash('Track added')
    } else {
      flash(r.data?.error || 'Could not add track')
    }
  }

  const deletePlaylist = async (id: string) => {
    play('tick')
    const r = await kalki().post<{ playlists?: Playlist[] }>('/api/music/playlists', { action: 'delete', id })
    if (r.ok && Array.isArray(r.data?.playlists)) setPlaylists(r.data.playlists)
  }

  const playing = media && media.status !== 'NoMedia'

  return (
    <div className="scroll-quiet flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-10 py-8 kl-content-in">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h1 className="m-0 font-display text-[26px] font-semibold text-text">Music</h1>
            <p className="mt-1 text-[13px] text-mut">Import playlists from links or screenshots, or say “play upbeat music”.</p>
          </div>
          {notice && <span role="status" className="font-mono text-[11px] uppercase tracking-wider text-fil">{notice}</span>}
        </div>

        {/* Now Playing Deck */}
        <div className="glass-card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex min-w-0 items-center gap-3.5">
            {media?.thumbnail
              ? <img src={media.thumbnail} alt="" className="size-12 rounded-xl object-cover shadow" />
              : <span className="grid size-12 place-items-center rounded-xl bg-fil/15 text-fil"><Music2 size={20} /></span>}
            <div className="min-w-0">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">{media?.source || 'KALKI Music'}</div>
              <div className="truncate text-[15px] font-medium text-text">{playing ? media.title : 'Nothing playing'}</div>
              <div className="truncate text-[12.5px] text-mut">{playing ? media.artist : 'Import a playlist below or ask KALKI by voice'}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous" onClick={() => void transport('/api/media/prev')}
              className="kl-btn-press surface-pill grid size-9 place-items-center rounded-full text-t2"><SkipBack size={15} /></button>
            <button type="button" aria-label={media?.status === 'Playing' ? 'Pause' : 'Play'}
              onClick={() => void transport(media?.status === 'Playing' ? '/api/media/pause' : '/api/media/play')}
              className="kl-btn-press grid size-10 place-items-center rounded-full bg-fil text-on-fil">
              {media?.status === 'Playing' ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button type="button" aria-label="Next" onClick={() => void transport('/api/media/next')}
              className="kl-btn-press surface-pill grid size-9 place-items-center rounded-full text-t2"><SkipForward size={15} /></button>
          </div>
        </div>

        {/* Playlist Import Hero Card */}
        <div className="glass-card mb-7 p-6 text-center">
          <h2 className="m-0 font-display text-[19px] font-semibold text-text">Bring your playlists to KALKI</h2>
          <p className="mt-1.5 text-[13px] text-mut">Paste a link from Spotify, Apple Music, YouTube or Deezer, or extract tracks from a screenshot.</p>

          <form onSubmit={(e) => { e.preventDefault(); void importUrl() }} className="mx-auto mt-4 flex max-w-[540px] items-center gap-2 rounded-xl border border-line bg-inset p-1.5 focus-within:border-lst">
            <Link2 size={15} className="ml-2 text-mut" />
            <input
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="Paste a playlist link…"
              className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-[13.5px] text-text outline-none placeholder:text-faint"
            />
            <button type="submit" disabled={!linkInput.trim() || importing}
              className="kl-btn-press rounded-lg bg-fil px-4 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-35">
              {importing ? 'Importing…' : 'Import'}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap justify-center gap-2.5">
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={importScreenshot} />
            <button type="button" disabled={importing} onClick={() => fileRef.current?.click()}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] text-t2 disabled:opacity-40">
              <ImageUp size={14} /> Import from screenshot
            </button>
            <button type="button" onClick={() => setCreatingEmpty((v) => !v)}
              className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] text-t2">
              <Plus size={14} /> Start an empty playlist
            </button>
          </div>

          {creatingEmpty && (
            <form onSubmit={(e) => { e.preventDefault(); void createEmpty() }} className="mx-auto mt-3 flex max-w-[380px] gap-2">
              <input value={emptyName} onChange={(e) => setEmptyName(e.target.value)} placeholder="Playlist name…"
                className="flex-1 rounded-lg border border-line bg-inset px-3 py-1.5 text-[13px] text-text outline-none" />
              <button type="submit" disabled={!emptyName.trim()} className="rounded-lg bg-fil px-3.5 py-1.5 text-[12px] font-medium text-on-fil disabled:opacity-35">Create</button>
            </form>
          )}
        </div>

        {/* Saved Playlists */}
        <h2 className="mb-3 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-faint">
          <ListMusic size={13} /> Saved playlists ({playlists.length})
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {playlists.map((pl) => {
            const isExpanded = !!expanded[pl.id]
            const shownTracks = isExpanded ? pl.tracks : pl.tracks.slice(0, 4)
            return (
              <div key={pl.id} className="glass-card flex flex-col justify-between p-4">
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[14.5px] font-medium text-text">{pl.title}</div>
                      <div className="font-mono text-[10.5px] uppercase tracking-wider text-faint">{pl.provider} · {pl.tracks.length} track(s)</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {pl.tracks.length > 0 && (
                        <button type="button" onClick={() => void playPlaylist(pl)}
                          className="kl-btn-press inline-flex items-center gap-1 rounded-lg bg-fil px-2.5 py-1 text-[11px] font-medium text-on-fil">
                          <Play size={10} /> Play all
                        </button>
                      )}
                      <button type="button" aria-label="Add track" title="Add track to playlist"
                        onClick={() => { setAddingTo((cur) => (cur === pl.id ? null : pl.id)); setTrackQuery('') }}
                        className="surface-pill rounded-md p-1.5 text-t2 hover:text-text"><Plus size={12} /></button>
                      <button type="button" aria-label="Delete playlist" onClick={() => void deletePlaylist(pl.id)}
                        className="rounded-md p-1.5 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  {addingTo === pl.id && (
                    <form onSubmit={(e) => { e.preventDefault(); void addTrack(pl.id) }} className="mb-2.5 flex gap-1.5">
                      <input value={trackQuery} onChange={(e) => setTrackQuery(e.target.value)}
                        placeholder="Song title or YouTube URL…"
                        className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-2.5 py-1 text-[12px] text-text outline-none focus:border-lst" />
                      <button type="submit" disabled={!trackQuery.trim()} className="rounded-lg bg-fil px-2.5 py-1 text-[11.5px] font-medium text-on-fil disabled:opacity-35">Add</button>
                    </form>
                  )}
                  <div className="space-y-1.5">
                    {pl.tracks.length === 0 ? (
                      <div className="text-[12px] text-mut">Empty playlist — click + above to add a song or link.</div>
                    ) : shownTracks.map((tr) => {
                      const activeNow = playing && media?.title === tr.title
                      return (
                        <div key={tr.id} className="surface-soft flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12.5px] text-text">{tr.title}</div>
                            <div className="truncate text-[11px] text-mut">{tr.artist}</div>
                          </div>
                          <button type="button" onClick={() => void playTrack(tr)}
                            className={`kl-btn-press inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11.5px] font-medium ${
                              activeNow ? 'bg-fil text-on-fil' : 'surface-pill text-t2'
                            }`}>
                            <Play size={11} /> {activeNow ? 'Playing' : 'Play'}
                          </button>
                        </div>
                      )
                    })}
                    {pl.tracks.length > 4 && (
                      <button type="button" onClick={() => setExpanded((e) => ({ ...e, [pl.id]: !isExpanded }))}
                        className="w-full pt-1 text-center font-mono text-[11px] text-mut hover:text-text">
                        {isExpanded ? 'Show fewer tracks' : `Show all ${pl.tracks.length} tracks`}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
