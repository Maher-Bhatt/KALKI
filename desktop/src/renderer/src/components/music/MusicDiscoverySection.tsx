/**
 * Search results, personalized For You feed, and Liked/Recently Played library panel.
 */
import { Heart, History, Music2, Play, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react'
import { type LibraryTrack, TrackBadges, type TrackItem, trackKey } from './musicShared'

export function MusicDiscoverySection(p: {
  searchResults: TrackItem[]
  clearSearch: () => void
  firstPlaylistId?: string
  firstPlaylistTitle?: string
  playTrack: (tr: TrackItem) => Promise<void>
  saveSearchTrackToPlaylist: (pid: string, tr: TrackItem) => Promise<void>
  loadingRecs: boolean
  recommendations: TrackItem[]
  feedbackMap: Record<string, 'like' | 'dislike'>
  sendTrackFeedback: (tr: TrackItem, rating: 'like' | 'dislike') => Promise<void>
  libTab: 'liked' | 'recent'
  setLibTab: (t: 'liked' | 'recent') => void
  library: { liked: LibraryTrack[]; recent: LibraryTrack[] }
  queueAction: (action: 'jump' | 'play_liked' | 'play_recent' | 'remove', index?: number) => Promise<void>
}) {
  const {
    searchResults, clearSearch, firstPlaylistId, firstPlaylistTitle, playTrack,
    saveSearchTrackToPlaylist, loadingRecs, recommendations, feedbackMap,
    sendTrackFeedback, libTab, setLibTab, library, queueAction,
  } = p
  const libItems = libTab === 'liked' ? library.liked : library.recent

  return (
    <>
      {searchResults.length > 0 && (
        <section className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">Search Results</span>
            <button type="button" onClick={clearSearch} className="text-[11.5px] text-mut hover:text-text">Clear</button>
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
                {firstPlaylistId && (
                  <button type="button" title={`Save to ${firstPlaylistTitle}`}
                    onClick={() => void saveSearchTrackToPlaylist(firstPlaylistId, tr)}
                    className="surface-pill rounded-lg px-2 py-1 text-[11px] text-t2 hover:text-text">
                    + Save
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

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
            {libItems.length > 0 && (
              <button type="button" onClick={() => void queueAction(libTab === 'liked' ? 'play_liked' : 'play_recent', 0)}
                className="kl-btn-press surface-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] text-t2 hover:text-text">
                <Play size={11} fill="currentColor" /> Play all
              </button>
            )}
          </div>
        </div>
        {libItems.length === 0 ? (
          <p className="m-0 py-4 text-center text-[12.5px] text-mut">
            {libTab === 'liked'
              ? 'No liked songs yet. Tap the thumbs up on a song, or say "like this" while it plays.'
              : 'Songs you play here or in Spotify, Apple Music and other players show up here.'}
          </p>
        ) : (
          <div className="scroll-quiet grid max-h-[220px] gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
            {libItems.map((t, i) => (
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
    </>
  )
}
