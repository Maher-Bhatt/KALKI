/**
 * Lower Music Studio deck: Playlists CRUD/URL/screenshot import + Up Next playback queue.
 */
import type React from 'react'
import type { ChangeEvent } from 'react'
import { Camera, ChevronDown, ChevronRight, Link2, ListMusic, Play, Plus, ThumbsDown, ThumbsUp, Trash2, X } from 'lucide-react'
import { type NowPlaying, type Playlist, TrackBadges, type TrackItem, trackKey } from './musicShared'

export function PlaylistQueueDeck(p: {
  playlists: Playlist[]
  creatingEmpty: boolean
  setCreatingEmpty: React.Dispatch<React.SetStateAction<boolean>>
  emptyName: string
  setEmptyName: (v: string) => void
  createPlaylist: () => Promise<void>
  showImport: boolean
  setShowImport: React.Dispatch<React.SetStateAction<boolean>>
  linkInput: string
  setLinkInput: (v: string) => void
  importUrl: () => Promise<void>
  importing: boolean
  fileRef: React.RefObject<HTMLInputElement | null>
  onImagePicked: (e: ChangeEvent<HTMLInputElement>) => void
  expanded: Record<string, boolean>
  setExpanded: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  addingTo: string | null
  setAddingTo: (id: string | null) => void
  trackQuery: string
  setTrackQuery: (q: string) => void
  addTrackToPlaylist: (pid: string) => Promise<void>
  playPlaylist: (pl: Playlist) => Promise<void>
  deletePlaylist: (pid: string) => Promise<void>
  playTrack: (tr: TrackItem) => Promise<void>
  removeTrack: (pid: string, tid: string) => Promise<void>
  queue: TrackItem[]
  media: NowPlaying | null
  feedbackMap: Record<string, 'like' | 'dislike'>
  queueAction: (action: 'jump' | 'play_liked' | 'play_recent' | 'remove', index?: number) => Promise<void>
  sendTrackFeedback: (tr: TrackItem, rating: 'like' | 'dislike') => Promise<void>
}) {
  const {
    playlists, creatingEmpty, setCreatingEmpty, emptyName, setEmptyName, createPlaylist,
    showImport, setShowImport, linkInput, setLinkInput, importUrl, importing, fileRef,
    onImagePicked, expanded, setExpanded, addingTo, setAddingTo, trackQuery, setTrackQuery,
    addTrackToPlaylist, playPlaylist, deletePlaylist, playTrack, removeTrack, queue, media,
    feedbackMap, queueAction, sendTrackFeedback,
  } = p

  return (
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
  )
}
