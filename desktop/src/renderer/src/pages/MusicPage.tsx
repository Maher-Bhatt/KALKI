/**
 * Music Studio: visual dark-glass player, segmented player switcher, live song search,
 * 1-click Vibe Stations, side-by-side Playlists + Up Next Queue, and URL/screenshot import.
 */
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  AudioLines, Camera, CheckCircle2, ChevronDown, ChevronRight, Disc3, Download,
  HardDrive, Link2, ListMusic, Music2, Pause, Play, Plus, Radio, RefreshCw,
  Search, SkipBack, SkipForward, Sparkles, ThumbsDown, ThumbsUp, Trash2, Volume2,
  Heart, History, X,
} from 'lucide-react'
import { kalki } from '@/lib/bridge'
import { useStore } from '@/state/store'

type FilterKey = 'all' | 'hindi' | 'intl' | 'offline'

interface TrackItem {
  id?: string
  trackId?: string
  title: string
  videoId: string
  artist: string
  thumbnail?: string | null
  region?: string
  offline?: boolean
}

interface StationItem {
  id: string
  trackId?: string
  videoId?: string
  label: string
  query?: string
  tag?: string
  region?: string
  offline?: boolean
}

interface OfflinePack {
  id: string
  title: string
  description?: string
  region?: string
  sizeMb?: number
  trackCount?: number
  bundled?: boolean
  installed?: boolean
}

interface NowPlaying {
  status: string
  title: string
  artist: string
  thumbnail: string | null
  source: string
  trackId?: string
  videoId?: string
  offline?: boolean
  region?: string
  queue?: TrackItem[]
  queueIndex?: number
}

interface Playlist {
  id: string
  title: string
  provider: string
  sourceUrl?: string
  tracks: TrackItem[]
}

const FILTER_PILLS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'hindi', label: 'Hindi & Indian' },
  { key: 'intl', label: 'International' },
  { key: 'offline', label: 'Offline Ready' },
]

const FALLBACK_STATIONS: StationItem[] = [
  { id: 'lofi-study', trackId: 'radio:lofi-study', label: 'Lo-Fi Study', query: 'lofi hip hop beats', tag: 'Chill', region: 'intl', offline: true },
  { id: 'hindi-lofi', trackId: 'radio:hindi-lofi', label: 'Hindi Lo-Fi', query: 'hindi lofi bollywood chill beats', tag: 'Hindi', region: 'hindi', offline: true },
  { id: 'bollywood-gold', trackId: 'radio:bollywood-gold', label: 'Bollywood Gold', query: 'hindi evergreen bollywood hits', tag: 'Classics', region: 'hindi', offline: false },
  { id: 'indian-indie', trackId: 'radio:indian-indie', label: 'Indie India', query: 'indian indie acoustic chill', tag: 'Indie', region: 'hindi', offline: false },
  { id: 'classical-raga', trackId: 'radio:classical-raga', label: 'Sitar & Raga', query: 'indian classical instrumental sitar flute calm', tag: 'Focus', region: 'hindi', offline: true },
  { id: 'upbeat-focus', trackId: 'radio:upbeat-focus', label: 'Upbeat Focus', query: 'upbeat focus electronic', tag: 'Energy', region: 'intl', offline: false },
  { id: 'deep-synth', trackId: 'radio:deep-synth', label: 'Deep Synth', query: 'synthwave chill instrumental', tag: 'Focus', region: 'intl', offline: true },
  { id: 'late-night-jazz', trackId: 'radio:late-night-jazz', label: 'Late Night Jazz', query: 'chill jazz piano', tag: 'Smooth', region: 'intl', offline: false },
  { id: 'workout-drive', trackId: 'radio:workout-drive', label: 'Workout Drive', query: 'high energy workout mix', tag: 'Boost', region: 'intl', offline: false },
]

const PLAYERS: Array<[string, string]> = [
  ['auto', 'Auto'],
  ['youtube', 'Built-in'],
  ['apple_music', 'Apple Music'],
  ['spotify', 'Spotify'],
]

function normalizeRegion(region?: string): 'hindi' | 'intl' | null {
  if (!region) return null
  const r = region.trim().toLowerCase()
  if (r === 'hindi' || r === 'indian' || r === 'in' || r.includes('hindi') || r.includes('india')) return 'hindi'
  if (r === 'intl' || r === 'international' || r === 'global' || r === 'en' || r.includes('intl')) return 'intl'
  return null
}

function isOfflineItem(item: { offline?: boolean; trackId?: string; id?: string }): boolean {
  return Boolean(item.offline || item.trackId?.startsWith('local:') || item.id?.startsWith('local:'))
}

function resolveTrackId(tr: Pick<TrackItem, 'trackId' | 'id' | 'videoId'>): string {
  if (tr.trackId) return tr.trackId
  if (tr.id && (tr.id.includes(':') || !tr.videoId)) return tr.id
  return ''
}

function trackKey(tr: Pick<TrackItem, 'trackId' | 'id' | 'videoId' | 'title'>): string {
  return tr.trackId || tr.videoId || tr.id || tr.title
}

function filterStationList(list: StationItem[], filter: FilterKey): StationItem[] {
  if (filter === 'all') return list
  if (filter === 'offline') return list.filter((s) => isOfflineItem(s))
  return list.filter((s) => normalizeRegion(s.region) === filter)
}

function TrackBadges({ region, offline, trackId }: { region?: string; offline?: boolean; trackId?: string }) {
  const reg = normalizeRegion(region)
  const isOff = Boolean(offline || trackId?.startsWith('local:'))
  if (!reg && !isOff) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {isOff && (
        <span className="rounded border border-ok/30 bg-ok/10 px-1.5 py-[1px] font-mono text-[9px] uppercase tracking-[0.08em] text-ok">
          OFFLINE
        </span>
      )}
      {reg === 'hindi' && (
        <span className="rounded border border-fil/35 bg-fil/12 px-1.5 py-[1px] font-mono text-[9px] uppercase tracking-[0.08em] text-fil">
          HINDI
        </span>
      )}
      {reg === 'intl' && (
        <span className="rounded border border-subtle bg-float/70 px-1.5 py-[1px] font-mono text-[9px] uppercase tracking-[0.08em] text-mut">
          INTL
        </span>
      )}
    </span>
  )
}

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

interface LibraryTrack { title: string; artist: string; trackId?: string; videoId?: string; source?: string }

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
    const id = setInterval(loadLibrary, 30_000)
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

  const playStation = async (st: StationItem) => {
    const tid = st.trackId || (st.id.includes(':') ? st.id : `radio:${st.id}`)
    await kalki().post('/api/music/play', {
      trackId: tid,
      ...(st.videoId ? { videoId: st.videoId } : {}),
      ...(st.query ? { query: st.query } : {}),
      title: st.label,
      ...(st.region ? { region: st.region } : {}),
      ...(st.offline !== undefined ? { offline: st.offline } : {}),
    })
    await refreshMedia()
    flash(`Playing ${st.label}`)
  }

  const playTrack = async (tr: TrackItem) => {
    const tid = resolveTrackId(tr)
    await kalki().post('/api/music/play', {
      ...(tid ? { trackId: tid } : {}),
      ...(tr.videoId ? { videoId: tr.videoId } : {}),
      title: tr.title,
      artist: tr.artist,
      ...(tr.offline !== undefined ? { offline: tr.offline } : {}),
      ...(tr.region ? { region: tr.region } : {}),
    })
    await refreshMedia()
    flash(`Playing ${tr.title}`)
  }

  const playPlaylist = async (pl: Playlist) => {
    const firstTid = pl.tracks[0] ? resolveTrackId(pl.tracks[0]) : ''
    await kalki().post('/api/music/play', {
      playlistId: pl.id,
      ...(firstTid ? { trackId: firstTid } : {}),
    })
    await refreshMedia()
    flash(`Playing ${pl.title}`)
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
                  {active && <TrackBadges region={media?.region} offline={media?.offline} trackId={media?.trackId} />}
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

        {/* Search + Region/Offline Filter Pills + Vibe Stations */}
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

          {/* Region & Offline Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Music catalog filter" className="flex flex-wrap items-center gap-1.5">
              {FILTER_PILLS.map((pill) => {
                const selected = filter === pill.key
                return (
                  <button
                    key={pill.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setFilter(pill.key)}
                    className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                      selected
                        ? 'bg-fil text-on-fil'
                        : 'surface-pill text-mut hover:text-text'
                    }`}
                  >
                    {pill.label}
                  </button>
                )
              })}
            </div>

            {/* Offline Packs Trigger */}
            <button
              type="button"
              onClick={() => setPacksOpen((v) => !v)}
              aria-expanded={packsOpen}
              className="surface-pill inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12px] text-t2 hover:text-text"
            >
              <HardDrive size={12} className="text-fil" />
              <span>Offline Packs</span>
              <span className={`rounded px-1.5 py-[1px] font-mono text-[9.5px] uppercase ${
                starterReady ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn'
              }`}>
                {starterReady ? 'Starter Ready' : 'Not Bundled'}
              </span>
              {downloadableCount > 0 && (
                <span className="font-mono text-[10px] text-fil">+{downloadableCount}</span>
              )}
              {packsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </button>
          </div>

          {/* Collapsible Offline Packs Bar */}
          {packsOpen && (
            <section className="glass-card space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive size={14} className="text-fil" />
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Offline Audio Packs</span>
                  <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${
                    starterReady
                      ? 'border-ok/30 bg-ok/10 text-ok'
                      : 'border-warn/30 bg-warn/10 text-warn'
                  }`}>
                    <CheckCircle2 size={10} />
                    {starterReady
                      ? `Starter Pack Bundled${starterCount !== null ? ` (${starterCount} tracks)` : ''}`
                      : 'Starter Pack Unavailable'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadPacks()}
                  disabled={loadingPacks}
                  className="surface-pill inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-mut hover:text-text disabled:opacity-50"
                >
                  <RefreshCw size={10} className={loadingPacks ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>

              {packError && (
                <div className="rounded-lg border border-dng/35 bg-dng/10 px-3 py-2 text-[12px] text-dng">
                  {packError}
                </div>
              )}

              {packs.length === 0 ? (
                <div className="text-[12px] text-mut">
                  {loadingPacks
                    ? 'Checking available offline packs…'
                    : 'Starter offline tracks are ready for zero-network playback. Additional downloadable packs will appear here when published.'}
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {packs.map((pack) => {
                    const readyOffline = Boolean(pack.bundled || pack.installed)
                    const busy = downloadingPackId === pack.id
                    return (
                      <div key={pack.id} className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-inset/60 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[12.5px] font-medium text-text">{pack.title}</span>
                            <TrackBadges region={pack.region} offline={readyOffline} />
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-mut">
                            {[
                              pack.description,
                              typeof pack.trackCount === 'number' ? `${pack.trackCount} tracks` : '',
                              typeof pack.sizeMb === 'number' ? `${pack.sizeMb} MB` : '',
                            ].filter(Boolean).join(' · ') || 'Offline audio pack'}
                          </div>
                        </div>
                        {readyOffline ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ok/30 bg-ok/10 px-2.5 py-1 text-[11px] font-medium text-ok">
                            <CheckCircle2 size={11} /> Ready
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(downloadingPackId)}
                            onClick={() => void downloadPack(pack)}
                            className="kl-btn-press inline-flex shrink-0 items-center gap-1 rounded-full bg-fil px-3 py-1 text-[11.5px] font-medium text-on-fil disabled:opacity-45"
                          >
                            <Download size={11} className={busy ? 'animate-bounce' : ''} />
                            {busy ? 'Downloading…' : 'Download'}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {/* Stations Row */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
              <Radio size={11} className="text-fil" /> Stations
            </span>
            {stations.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => void playStation(st)}
                className="kl-btn-press surface-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] text-t2 hover:text-text"
              >
                <AudioLines size={11} className="text-fil" />
                <span>{st.label}</span>
                <TrackBadges region={st.region} offline={st.offline} trackId={st.trackId} />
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
              {searchResults.map((tr, i) => (
                <div key={tr.trackId || tr.videoId || `${tr.title}-${i}`} className="flex items-center gap-3 rounded-xl bg-inset/60 p-2.5 hover:bg-float/50">
                  <button type="button" onClick={() => void playTrack(tr)} className="relative shrink-0 overflow-hidden rounded-lg">
                    {tr.thumbnail
                      ? <img src={tr.thumbnail} alt="" className="size-11 object-cover" />
                      : <div className="tone-amber grid size-11 place-items-center"><Music2 size={16} /></div>}
                    <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition-opacity hover:opacity-100">
                      <Play size={14} fill="currentColor" />
                    </span>
                  </button>
                  <button type="button" onClick={() => void playTrack(tr)} className="min-w-0 flex-1 text-left">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-text">{tr.title}</span>
                      <TrackBadges region={tr.region} offline={tr.offline} trackId={tr.trackId} />
                    </div>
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

        {/* Personalized "For You" Recommendations */}
        {(loadingRecs || recommendations.length > 0) && (
          <section className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                <Sparkles size={12} className="text-fil" /> For You
              </div>
              {loadingRecs && <span className="text-[11px] text-mut">Refreshing…</span>}
            </div>
            {recommendations.length === 0 ? (
              <div className="py-3 text-[12px] text-mut">
                Play tracks or tap Thumbs Up to build your personalized taste profile.
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {recommendations.map((tr, i) => {
                  const k = trackKey(tr)
                  const fb = feedbackMap[k]
                  return (
                    <div key={k || i} className="flex items-center gap-2.5 rounded-xl bg-inset/60 p-2.5 hover:bg-float/50">
                      <button
                        type="button"
                        onClick={() => void playTrack(tr)}
                        className="surface-pill grid size-9 shrink-0 place-items-center rounded-lg text-fil hover:bg-fil hover:text-on-fil"
                        aria-label={`Play ${tr.title}`}
                      >
                        <Play size={13} fill="currentColor" />
                      </button>
                      <button type="button" onClick={() => void playTrack(tr)} className="min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[12.5px] font-medium text-text">{tr.title}</span>
                          <TrackBadges region={tr.region} offline={tr.offline} trackId={tr.trackId} />
                        </div>
                        <div className="truncate text-[11px] text-mut">{tr.artist}</div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Like ${tr.title}`}
                          aria-pressed={fb === 'like'}
                          onClick={() => void sendTrackFeedback(tr, 'like')}
                          className={`grid size-6 place-items-center rounded-full transition-colors ${
                            fb === 'like' ? 'bg-fil/15 text-fil' : 'text-mut hover:bg-float hover:text-text'
                          }`}
                        >
                          <ThumbsUp size={11} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Dislike ${tr.title}`}
                          aria-pressed={fb === 'dislike'}
                          onClick={() => void sendTrackFeedback(tr, 'dislike')}
                          className={`grid size-6 place-items-center rounded-full transition-colors ${
                            fb === 'dislike' ? 'bg-dng/15 text-dng' : 'text-mut hover:bg-float hover:text-text'
                          }`}
                        >
                          <ThumbsDown size={11} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* Your library: liked songs and what you played recently, in any player */}
        <section className="glass-card p-4" aria-labelledby="music-library-title">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="music-library-title" className="m-0 flex items-center gap-2 font-mono text-[11px] font-normal uppercase tracking-[0.14em] text-faint">
              <Heart size={12} className="text-fil" /> Your library
            </h2>
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Library">
              {([['liked', `Liked (${library.liked.length})`, Heart], ['recent', 'Recently played', History]] as const).map(([id, label, Icon]) => (
                <button key={id} type="button" role="tab" aria-selected={libTab === id} onClick={() => setLibTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] transition-colors ${libTab === id ? 'bg-fil/18 text-text' : 'text-mut hover:text-text'}`}>
                  <Icon size={11} /> {label}
                </button>
              ))}
              {(libTab === 'liked' ? library.liked : library.recent).length > 0 && (
                <button type="button" onClick={() => void queueAction(libTab === 'liked' ? 'play_liked' : 'play_recent', 0)}
                  className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] text-t2 hover:text-text">
                  <Play size={11} fill="currentColor" /> Play all
                </button>
              )}
            </div>
          </div>
          {(libTab === 'liked' ? library.liked : library.recent).length === 0 ? (
            <p className="m-0 py-4 text-center text-[12.5px] text-mut">
              {libTab === 'liked'
                ? 'No liked songs yet. Tap the thumbs up on a song, or say "like this" while it plays.'
                : 'Songs you play here or in Spotify, Apple Music and other players show up here.'}
            </p>
          ) : (
            <div className="scroll-quiet grid max-h-[220px] gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
              {(libTab === 'liked' ? library.liked : library.recent).map((t, i) => (
                <button key={`${t.title}-${t.artist}-${i}`} type="button"
                  onClick={() => void queueAction(libTab === 'liked' ? 'play_liked' : 'play_recent', i)}
                  className="flex min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-mut hover:bg-float/45 hover:text-text">
                  <Play size={10} className="shrink-0 opacity-60" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-t2">{t.title}</span>
                    <span className="block truncate text-[10.5px] opacity-70">{t.artist}{t.source && libTab === 'recent' ? ` · ${t.source}` : ''}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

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
                            <div key={tr.id || tr.trackId || `${tr.videoId}-${i}`} className="flex items-center gap-2.5 px-3 py-2 hover:bg-float/35">
                              <button type="button" onClick={() => void playTrack(tr)}
                                className="surface-pill grid size-6 shrink-0 place-items-center rounded-full text-t2 hover:bg-fil hover:text-on-fil" aria-label={`Play ${tr.title}`}>
                                <Play size={10} />
                              </button>
                              <button type="button" onClick={() => void playTrack(tr)} className="min-w-0 flex-1 text-left">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[12.5px] text-text">{tr.title}</span>
                                  <TrackBadges region={tr.region} offline={tr.offline} trackId={tr.trackId} />
                                </div>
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
                  const k = trackKey(qItem)
                  const fb = feedbackMap[k]
                  return (
                    <div
                      key={`${k}-${idx}`}
                      className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] transition-colors ${
                        isCurrent ? 'bg-fil/18 text-text' : 'hover:bg-float/45 text-mut hover:text-text'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void queueAction('jump', idx)}
                        aria-current={isCurrent ? 'true' : undefined}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span className="w-4 shrink-0 font-mono text-[10px] opacity-65">{idx + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-medium">{qItem.title}</span>
                            <TrackBadges region={qItem.region} offline={qItem.offline} trackId={qItem.trackId} />
                          </div>
                          <div className="truncate text-[10.5px] opacity-65">{qItem.artist}</div>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {!isCurrent && (
                          <button type="button" aria-label={`Remove ${qItem.title} from the queue`}
                            onClick={() => void queueAction('remove', idx)}
                            className="grid size-6 place-items-center rounded-full text-mut hover:bg-float hover:text-text">
                            <X size={11} />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Like ${qItem.title}`}
                          aria-pressed={fb === 'like'}
                          onClick={() => void sendTrackFeedback(qItem, 'like')}
                          className={`grid size-6 place-items-center rounded-full transition-colors ${
                            fb === 'like' ? 'bg-fil/15 text-fil' : 'text-mut hover:bg-float hover:text-text'
                          }`}
                        >
                          <ThumbsUp size={11} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Dislike ${qItem.title}`}
                          aria-pressed={fb === 'dislike'}
                          onClick={() => void sendTrackFeedback(qItem, 'dislike')}
                          className={`grid size-6 place-items-center rounded-full transition-colors ${
                            fb === 'dislike' ? 'bg-dng/15 text-dng' : 'text-mut hover:bg-float hover:text-text'
                          }`}
                        >
                          <ThumbsDown size={11} />
                        </button>
                      </div>
                    </div>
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
