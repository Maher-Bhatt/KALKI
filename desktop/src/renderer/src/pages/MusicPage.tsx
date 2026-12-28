/**
 * Music Studio: visual dark-glass player, segmented player switcher, live song search,
 * 1-click Vibe Stations, side-by-side Playlists + Up Next Queue, and URL/screenshot import.
 */
import { attempt, confirmed, requestSequence } from '../../../shared/deskRequests'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'
import { HeroPlayerCard } from '@/components/music/HeroPlayerCard'
import { MusicDiscoverySection } from '@/components/music/MusicDiscoverySection'
import { OfflinePacksAndStations } from '@/components/music/OfflinePacksBar'
import { PlaylistQueueDeck } from '@/components/music/PlaylistQueueDeck'
import {
  FALLBACK_STATIONS, filterStationList, isOfflineItem, type LibraryTrack, normalizeRegion,
  type NowPlaying, type OfflinePack, PLAYERS, type Playlist, resolveTrackId,
  type StationItem, type TrackItem, trackKey, type FilterKey,
} from '@/components/music/musicShared'

export function MusicPage() {
  const ready = useStore((s) => s.sidecar.phase === 'ready')
  const status = useStore((s) => s.status)
  const [media, setMedia] = useState<NowPlaying | null>(null)
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [musicApp, setMusicApp] = useState<string>('auto')
  const [filter, setFilter] = useState<FilterKey>('all')
  const [stations, setStations] = useState<StationItem[]>(FALLBACK_STATIONS)
  const [recommendations, setRecommendations] = useState<TrackItem[]>([])
  const [loadingRecs, setLoadingRecs] = useState(false)
  const [packsOpen, setPacksOpen] = useState(false)
  const [packs, setPacks] = useState<OfflinePack[]>([])
  const [starterReady, setStarterReady] = useState(true)
  const [starterCount, setStarterCount] = useState<number | null>(null)
  const [loadingPacks, setLoadingPacks] = useState(false)
  const [downloadingPackId, setDownloadingPackId] = useState<string | null>(null)
  const [packError, setPackError] = useState('')
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'like' | 'dislike'>>({})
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
  const [playerError, setPlayerError] = useState('')
  const [mediaReads] = useState(requestSequence)
  const [searchReads] = useState(requestSequence)
  const [notice, setNotice] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  // Your library: liked songs and recently played (any player), and queue actions.
  const [library, setLibrary] = useState<{ liked: LibraryTrack[]; recent: LibraryTrack[] }>({ liked: [], recent: [] })
  const [libTab, setLibTab] = useState<'liked' | 'recent'>('liked')
  const loadLibrary = useCallback(async () => {
    const r = await kalki().get<{ liked?: LibraryTrack[]; recent?: LibraryTrack[] }>('/api/music/library')
    if (r.ok && r.data) setLibrary({ liked: r.data.liked ?? [], recent: r.data.recent ?? [] })
  }, [])
  useEffect(() => {
    if (!ready) return
    void loadLibrary()
    const id = setInterval(() => { if (!document.hidden) void loadLibrary() }, 30_000)
    return () => clearInterval(id)
  }, [ready, loadLibrary])
  const queueAction = async (action: 'play_liked' | 'play_recent' | 'jump' | 'remove', index = 0) => {
    const r = await kalki().post<{ ok?: boolean; error?: string; queue?: TrackItem[]; queueIndex?: number }>('/api/music/queue', { action, index })
    if (!r.ok || r.data?.ok === false) { flash(r.data?.error || "Couldn't do that."); return }
    if (r.data?.queue) setMedia((m) => (m ? { ...m, queue: r.data?.queue, queueIndex: r.data?.queueIndex } : m))
  }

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

  const loadStationsAndRecs = useCallback(async (activeFilter: FilterKey) => {
    const regionParam = activeFilter === 'hindi' ? 'hindi' : activeFilter === 'intl' ? 'intl' : 'all'
    const offlineParam = activeFilter === 'offline' ? 'true' : 'false'

    // Keep immediate filtered fallback stations while fetching live backend catalog.
    setStations(filterStationList(FALLBACK_STATIONS, activeFilter))

    if (!ready) return
    setLoadingRecs(true)
    try {
      const [stRes, recRes] = await Promise.all([
        kalki().get<{ stations?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>>(
          `/api/music/stations?region=${encodeURIComponent(regionParam)}&offlineOnly=${offlineParam}`,
        ),
        kalki().get<{ recommendations?: TrackItem[]; tracks?: TrackItem[] }>(
          `/api/music/recommendations?region=${encodeURIComponent(regionParam)}${activeFilter === 'offline' ? '&offlineOnly=true' : ''}`,
        ),
      ])

      if (stRes.ok) {
        const rawList = Array.isArray(stRes.data)
          ? stRes.data
          : Array.isArray(stRes.data?.stations)
            ? stRes.data.stations
            : null
        if (rawList && rawList.length > 0) {
          const normalized: StationItem[] = rawList.map((raw, idx) => {
            const id = String(raw.id || raw.trackId || `station-${idx}`)
            const tid = typeof raw.trackId === 'string' ? raw.trackId : (id.includes(':') ? id : `radio:${id}`)
            return {
              id,
              trackId: tid,
              videoId: typeof raw.videoId === 'string' ? raw.videoId : undefined,
              label: String(raw.label || raw.title || raw.name || 'Station'),
              query: typeof raw.query === 'string' ? raw.query : undefined,
              tag: typeof raw.tag === 'string' ? raw.tag : undefined,
              region: typeof raw.region === 'string' ? raw.region : undefined,
              offline: Boolean(raw.offline || tid.startsWith('local:')),
            }
          })
          setStations(filterStationList(normalized, activeFilter))
        }
      }

      if (recRes.ok) {
        const recs = Array.isArray(recRes.data?.recommendations)
          ? recRes.data.recommendations
          : Array.isArray(recRes.data?.tracks)
            ? recRes.data.tracks
            : []
        setRecommendations(recs)
      }
    } catch {
      // Fall back gracefully to curated list.
    } finally {
      setLoadingRecs(false)
    }
  }, [ready])

  useEffect(() => {
    void loadStationsAndRecs(filter)
  }, [filter, loadStationsAndRecs])

  const loadPacks = useCallback(async () => {
    if (!ready) return
    setLoadingPacks(true)
    setPackError('')
    try {
      const r = await kalki().get<{
        ok?: boolean
        starterPack?: { installed?: boolean; bundled?: boolean; trackCount?: number }
        packs?: OfflinePack[]
        error?: string
      }>('/api/music/packs')
      if (r.ok && r.data) {
        if (r.data.starterPack) {
          setStarterReady(Boolean(r.data.starterPack.installed ?? r.data.starterPack.bundled ?? true))
          if (typeof r.data.starterPack.trackCount === 'number') setStarterCount(r.data.starterPack.trackCount)
        }
        if (Array.isArray(r.data.packs)) {
          setPacks(r.data.packs)
          const starter = r.data.packs.find((p) => p.bundled || p.id.includes('starter'))
          if (starter && !r.data.starterPack) {
            setStarterReady(Boolean(starter.installed || starter.bundled))
            if (typeof starter.trackCount === 'number') setStarterCount(starter.trackCount)
          }
        }
      } else if (r.status !== 404) {
        setPackError(r.data?.error || 'Could not load offline packs.')
      }
    } catch {
      setPackError('Could not reach offline packs service.')
    } finally {
      setLoadingPacks(false)
    }
  }, [ready])

  useEffect(() => {
    void loadPacks()
  }, [loadPacks])

  useEffect(() => {
    if (!ready) return
    let stop = false
    let loading = false
    const loadNow = async () => {
      if (document.hidden || loading) return
      loading = true
      const latest = mediaReads.begin()
      const r = await attempt(kalki().get<NowPlaying>('/api/media/now_json'))
      loading = false
      if (!stop && latest() && r.ok && r.data) setMedia(r.data)
    }
    void loadNow()
    document.addEventListener('visibilitychange', loadNow)
    const id = setInterval(loadNow, 3000)
    const onProgress = (e: Event) => {
      const d = (e as CustomEvent<{ cur?: number; dur?: number }>).detail
      if (d) setProgress({ cur: d.cur ?? 0, dur: d.dur ?? 0 })
    }
    window.addEventListener('kalki-music-progress', onProgress)
    return () => { stop = true; clearInterval(id); document.removeEventListener('visibilitychange', loadNow); window.removeEventListener('kalki-music-progress', onProgress) }
  }, [ready, mediaReads])

  const searchSongs = async () => {
    const q = searchQuery.trim()
    if (!q || searching) return
    setSearching(true)
    const current = searchReads.begin()
    const r = await attempt(kalki().post<{ ok?: boolean; tracks?: TrackItem[] }>('/api/music/search', { query: q, limit: 8 }))
    if (!current()) return
    setSearching(false)
    if (r.ok && Array.isArray(r.data?.tracks)) {
      setSearchResults(r.data.tracks)
      if (r.data.tracks.length === 0) flash('No matching tracks found.')
    } else setPlayerError('Search failed. Check the connection and try again.')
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
    const current = mediaReads.begin()
    const r = await attempt(kalki().get<NowPlaying>('/api/media/now_json'))
    if (current() && r.ok && r.data) setMedia(r.data)
  }

  const transport = async (endpoint: '/api/media/prev' | '/api/media/play' | '/api/media/pause' | '/api/media/next') => {
    const result = await attempt(kalki().post<{ok?:boolean}>(endpoint, {}))
    setPlayerError(result.ok && result.data?.ok !== false ? '' : 'The player did not accept that command.')
    await refreshMedia()
  }

  const startTrack = async (label: string, request: Record<string, unknown>) => {
    setPlayerError('')
    const result = await attempt(kalki().post<{ok:boolean;error?:string}>('/api/music/play', request))
    if (!confirmed(result)) {
      setPlayerError(result.data?.error || 'Could not start this track. Try another song.')
      return
    }
    await refreshMedia()
    flash(`Queued ${label}`)
  }

  const playStation = async (st: StationItem) => {
    const tid = st.trackId || (st.id.includes(':') ? st.id : `radio:${st.id}`)
    await startTrack(st.label, {
      trackId: tid,
      ...(st.videoId ? { videoId: st.videoId } : {}),
      ...(st.query ? { query: st.query } : {}),
      title: st.label,
      ...(st.region ? { region: st.region } : {}),
      ...(st.offline !== undefined ? { offline: st.offline } : {}),
    })
  }

  const playTrack = async (tr: TrackItem) => {
    const tid = resolveTrackId(tr)
    await startTrack(tr.title, {
      ...(tid ? { trackId: tid } : {}),
      ...(tr.videoId ? { videoId: tr.videoId } : {}),
      title: tr.title,
      artist: tr.artist,
      ...(tr.offline !== undefined ? { offline: tr.offline } : {}),
      ...(tr.region ? { region: tr.region } : {}),
    })
  }

  const playPlaylist = async (pl: Playlist) => {
    const firstTid = pl.tracks[0] ? resolveTrackId(pl.tracks[0]) : ''
    await startTrack(pl.title, {
      playlistId: pl.id,
      ...(firstTid ? { trackId: firstTid } : {}),
    })
  }

  const sendTrackFeedback = async (tr: TrackItem, kind: 'like' | 'dislike') => {
    const key = trackKey(tr)
    const current = feedbackMap[key]
    const next = current === kind ? null : kind
    setFeedbackMap((prev) => {
      const updated = { ...prev }
      if (next) updated[key] = next
      else delete updated[key]
      return updated
    })
    const tid = resolveTrackId(tr)
    try {
      await kalki().post('/api/music/feedback', {
        ...(tid ? { trackId: tid } : {}),
        ...(tr.videoId ? { videoId: tr.videoId } : {}),
        title: tr.title,
        artist: tr.artist,
        ...(tr.region ? { region: tr.region } : {}),
        event: next ?? 'unlike',
      })
    } catch {
      // Telemetry failures must stay silent.
    }
  }

  const downloadPack = async (pack: OfflinePack) => {
    if (downloadingPackId) return
    setDownloadingPackId(pack.id)
    setPackError('')
    try {
      const r = await kalki().post<{ ok?: boolean; error?: string; packs?: OfflinePack[] }>(
        '/api/music/packs/download',
        { packId: pack.id, id: pack.id },
      )
      if (r.ok) {
        if (Array.isArray(r.data?.packs)) {
          setPacks(r.data.packs)
        } else {
          setPacks((prev) => prev.map((p) => (p.id === pack.id ? { ...p, installed: true } : p)))
        }
        flash(`Downloaded ${pack.title}`)
      } else {
        setPackError(r.data?.error || `Failed to download "${pack.title}".`)
      }
    } catch {
      setPackError(`Network error downloading "${pack.title}".`)
    } finally {
      setDownloadingPackId(null)
    }
  }

  const saveSearchTrackToPlaylist = async (playlistId: string, tr: TrackItem) => {
    const tid = resolveTrackId(tr)
    const r = await kalki().post<{ ok?: boolean; playlists?: Playlist[] }>('/api/music/playlists', {
      action: 'add_track',
      id: playlistId,
      ...(tid ? { trackId: tid } : {}),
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
  const downloadableCount = packs.filter((p) => !p.installed && !p.bundled).length

  return (
    <div className="scroll-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6 kl-content-in">
      <div className="mx-auto w-full max-w-[960px] space-y-5">

        {/* Header + Segmented Player Source */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[25px] font-semibold tracking-tight text-text">Music Studio</h1>
            <p className="m-0 mt-0.5 text-[13px] text-mut">Instant built-in radio, Hindi &amp; global discovery, offline packs, or Apple Music &amp; Spotify.</p>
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
        {playerError && <div role="alert" className="flex justify-between rounded-xl border border-warn/40 px-4 py-3 text-sm text-warn">
          {playerError}<button onClick={() => setPlayerError('')}>Dismiss</button>
        </div>}

        {musicApp === 'spotify' && !status?.spotifyConfigured && (
          <div className="glass-card border border-warn/35 px-4 py-2.5 text-[12px] text-t2">
            Spotify Web API is not linked yet — link your Spotify Client ID &amp; Secret under <strong>Assistant → Integrations</strong> for full Spotify playback, or use <strong>Built-in</strong> / <strong>Auto</strong> right now.
          </div>
        )}

        <HeroPlayerCard
          media={media} active={Boolean(active)} isPlaying={isPlaying} musicVol={musicVol}
          setMusicVol={setMusicVol} progress={progress} stations={stations}
          transport={transport} playStation={playStation}
        />

        <OfflinePacksAndStations
          searchQuery={searchQuery} setSearchQuery={value => { searchReads.cancel(); setSearchQuery(value); setSearching(false); setSearchResults([]) }} searching={searching}
          searchSongs={searchSongs} filter={filter} setFilter={setFilter} packsOpen={packsOpen}
          setPacksOpen={setPacksOpen} starterReady={starterReady} starterCount={starterCount}
          downloadableCount={downloadableCount} packs={packs} packError={packError}
          loadingPacks={loadingPacks} downloadingPackId={downloadingPackId}
          loadPacks={loadPacks} downloadPack={downloadPack} stations={stations} playStation={playStation}
        />

        <MusicDiscoverySection
          searchResults={searchResults} clearSearch={() => setSearchResults([])}
          firstPlaylistId={playlists[0]?.id} firstPlaylistTitle={playlists[0]?.title}
          playTrack={playTrack} saveSearchTrackToPlaylist={saveSearchTrackToPlaylist}
          loadingRecs={loadingRecs} recommendations={recommendations} feedbackMap={feedbackMap}
          sendTrackFeedback={sendTrackFeedback} libTab={libTab} setLibTab={setLibTab}
          library={library} queueAction={queueAction}
        />

        <PlaylistQueueDeck
          playlists={playlists} creatingEmpty={creatingEmpty} setCreatingEmpty={setCreatingEmpty}
          emptyName={emptyName} setEmptyName={setEmptyName} createPlaylist={createPlaylist}
          showImport={showImport} setShowImport={setShowImport} linkInput={linkInput}
          setLinkInput={setLinkInput} importUrl={importUrl} importing={importing} fileRef={fileRef}
          onImagePicked={onImagePicked} expanded={expanded} setExpanded={setExpanded}
          addingTo={addingTo} setAddingTo={setAddingTo} trackQuery={trackQuery}
          setTrackQuery={setTrackQuery} addTrackToPlaylist={addTrackToPlaylist}
          playPlaylist={playPlaylist} deletePlaylist={deletePlaylist} playTrack={playTrack}
          removeTrack={removeTrack} queue={queue} media={media} feedbackMap={feedbackMap}
          queueAction={queueAction} sendTrackFeedback={sendTrackFeedback}
        />
      </div>
    </div>
  )
}
