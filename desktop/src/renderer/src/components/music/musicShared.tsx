/**
 * Shared types, catalog constants, pure helpers, and small badges/visualizers for Music Studio.
 */
export type FilterKey = 'all' | 'hindi' | 'intl' | 'offline'

export interface TrackItem {
  id?: string
  trackId?: string
  title: string
  videoId: string
  artist: string
  thumbnail?: string | null
  region?: string
  offline?: boolean
}

export interface StationItem {
  id: string
  trackId?: string
  videoId?: string
  label: string
  query?: string
  tag?: string
  region?: string
  offline?: boolean
}

export interface OfflinePack {
  id: string
  title: string
  description?: string
  region?: string
  sizeMb?: number
  trackCount?: number
  bundled?: boolean
  installed?: boolean
}

export interface NowPlaying {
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

export interface Playlist {
  id: string
  title: string
  provider: string
  sourceUrl?: string
  tracks: TrackItem[]
}

export interface LibraryTrack {
  title: string
  artist: string
  trackId?: string
  videoId?: string
  source?: string
}

export const FILTER_PILLS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'hindi', label: 'Hindi & Indian' },
  { key: 'intl', label: 'International' },
  { key: 'offline', label: 'Offline Ready' },
]

export const FALLBACK_STATIONS: StationItem[] = [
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

export const PLAYERS: Array<[string, string]> = [
  ['auto', 'Auto'],
  ['youtube', 'Built-in'],
  ['apple_music', 'Apple Music'],
  ['spotify', 'Spotify'],
]

export function normalizeRegion(region?: string): 'hindi' | 'intl' | null {
  if (!region) return null
  const r = region.trim().toLowerCase()
  if (r === 'hindi' || r === 'indian' || r === 'in' || r.includes('hindi') || r.includes('india')) return 'hindi'
  if (r === 'intl' || r === 'international' || r === 'global' || r === 'en' || r.includes('intl')) return 'intl'
  return null
}

export function isOfflineItem(item: { offline?: boolean; trackId?: string; id?: string }): boolean {
  return Boolean(item.offline || item.trackId?.startsWith('local:') || item.id?.startsWith('local:'))
}

export function resolveTrackId(tr: Pick<TrackItem, 'trackId' | 'id' | 'videoId'>): string {
  if (tr.trackId) return tr.trackId
  if (tr.id && (tr.id.includes(':') || !tr.videoId)) return tr.id
  return ''
}

export function trackKey(tr: Pick<TrackItem, 'trackId' | 'id' | 'videoId' | 'title'>): string {
  return tr.trackId || tr.videoId || tr.id || tr.title
}

export function filterStationList(list: StationItem[], filter: FilterKey): StationItem[] {
  if (filter === 'all') return list
  if (filter === 'offline') return list.filter((s) => isOfflineItem(s))
  return list.filter((s) => normalizeRegion(s.region) === filter)
}

export function TrackBadges({ region, offline, trackId }: { region?: string; offline?: boolean; trackId?: string }) {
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

export function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function EqVisualizer({ active }: { active: boolean }) {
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
