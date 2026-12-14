/**
 * Offline audio packs manager, region/offline catalog filter pills, and vibe stations bar.
 */
import { AudioLines, CheckCircle2, ChevronDown, ChevronRight, Download, HardDrive, Radio, RefreshCw, Search } from 'lucide-react'
import { FILTER_PILLS, type FilterKey, type OfflinePack, type StationItem, TrackBadges } from './musicShared'

export function OfflinePacksAndStations(p: {
  searchQuery: string
  setSearchQuery: (q: string) => void
  searching: boolean
  searchSongs: () => Promise<void>
  filter: FilterKey
  setFilter: (f: FilterKey) => void
  packsOpen: boolean
  setPacksOpen: React.Dispatch<React.SetStateAction<boolean>>
  starterReady: boolean
  starterCount: number | null
  downloadableCount: number
  packs: OfflinePack[]
  packError: string
  loadingPacks: boolean
  downloadingPackId: string | null
  loadPacks: () => Promise<void>
  downloadPack: (pack: OfflinePack) => Promise<void>
  stations: StationItem[]
  playStation: (st: StationItem) => Promise<void>
}) {
  const {
    searchQuery, setSearchQuery, searching, searchSongs, filter, setFilter, packsOpen,
    setPacksOpen, starterReady, starterCount, downloadableCount, packs, packError,
    loadingPacks, downloadingPackId, loadPacks, downloadPack, stations, playStation,
  } = p

  return (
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
                  selected ? 'bg-fil text-on-fil' : 'surface-pill text-mut hover:text-text'
                }`}
              >
                {pill.label}
              </button>
            )
          })}
        </div>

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
          {downloadableCount > 0 && <span className="font-mono text-[10px] text-fil">+{downloadableCount}</span>}
          {packsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      </div>

      {packsOpen && (
        <section className="glass-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive size={14} className="text-fil" />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Offline Audio Packs</span>
              <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${
                starterReady ? 'border-ok/30 bg-ok/10 text-ok' : 'border-warn/30 bg-warn/10 text-warn'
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
            <div className="rounded-lg border border-dng/35 bg-dng/10 px-3 py-2 text-[12px] text-dng">{packError}</div>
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
  )
}
