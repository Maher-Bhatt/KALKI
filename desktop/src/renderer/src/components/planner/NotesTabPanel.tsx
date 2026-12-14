/**
 * Planner Notes tab panel: markdown composer, tag filtering, undo delete, and export.
 */
import { Download, Edit3, Plus, Search, Trash2 } from 'lucide-react'
import { Markdown } from '@/components/Markdown'
import type { NoteItem } from './plannerShared'

export function NotesTabPanel(p: {
  newNote: string
  setNewNote: (v: string) => void
  addNote: () => Promise<void>
  noteQuery: string
  setNoteQuery: (v: string) => void
  tags: string[]
  noteTag: string
  setNoteTag: React.Dispatch<React.SetStateAction<string>>
  exportNotes: () => Promise<void>
  deletedUndo: NoteItem | null
  restoreNote: () => Promise<void>
  notes: NoteItem[]
  editingNote: { id: number; text: string } | null
  setEditingNote: (n: { id: number; text: string } | null) => void
  saveEditNote: () => Promise<void>
  deleteNote: (n: NoteItem) => Promise<void>
}) {
  const {
    newNote, setNewNote, addNote, noteQuery, setNoteQuery, tags, noteTag, setNoteTag,
    exportNotes, deletedUndo, restoreNote, notes, editingNote, setEditingNote, saveEditNote, deleteNote,
  } = p

  return (
    <div className="kl-content-in space-y-4">
      <div className="glass-card p-4">
        <textarea
          rows={3}
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          placeholder="Write a note… Use #tags for quick grouping, or Markdown for formatting."
          className="w-full resize-none bg-transparent text-[13.5px] leading-6 text-text outline-none placeholder:text-faint"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11.5px] text-faint">Supports #tags & Markdown</span>
          <button type="button" disabled={!newNote.trim()} onClick={() => void addNote()}
            className="kl-btn-press inline-flex items-center gap-1.5 rounded-xl bg-fil px-3.5 py-1.5 text-[12.5px] font-medium text-on-fil disabled:opacity-35">
            <Plus size={14} /> Save note
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-line bg-inset px-3 py-1.5">
          <Search size={14} className="text-mut" />
          <input
            value={noteQuery}
            onChange={(e) => setNoteQuery(e.target.value)}
            placeholder="Search notes…"
            className="w-full bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
          />
        </div>
        {tags.slice(0, 8).map((tg) => (
          <button key={tg} type="button" onClick={() => setNoteTag((cur) => (cur === tg ? '' : tg))}
            className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition-colors ${
              noteTag === tg ? 'bg-fil text-on-fil' : 'surface-pill text-mut hover:text-t2'
            }`}>
            #{tg}
          </button>
        ))}
        <button type="button" onClick={() => void exportNotes()}
          className="kl-btn-press inline-flex items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-[12px] text-t2 hover:bg-overlay">
          <Download size={13} /> Export .md
        </button>
      </div>

      {deletedUndo && (
        <div className="flex items-center justify-between rounded-xl border border-line bg-raised px-4 py-2 text-[12.5px] text-t2">
          <span>Deleted note.</span>
          <button type="button" onClick={() => void restoreNote()} className="font-medium text-fil hover:underline">Undo delete</button>
        </div>
      )}

      <div className="space-y-3">
        {notes.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-mut">No notes match.</div>
        ) : notes.map((n) => (
          <div key={n.id} className="glass-card p-4">
            {editingNote?.id === n.id ? (
              <div>
                <textarea
                  rows={4}
                  value={editingNote.text}
                  onChange={(e) => setEditingNote({ id: n.id, text: e.target.value })}
                  className="w-full resize-y rounded-lg border border-line bg-inset p-2.5 text-[13.5px] text-text outline-none focus:border-lst"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setEditingNote(null)} className="surface-pill rounded-lg px-3 py-1 text-[12px] text-t2">Cancel</button>
                  <button type="button" onClick={() => void saveEditNote()} className="rounded-lg bg-fil px-3 py-1 text-[12px] font-medium text-on-fil">Save</button>
                </div>
              </div>
            ) : (
              <div>
                <div className="text-[13.5px] leading-6 text-t2"><Markdown text={n.text} /></div>
                <div className="mt-3 flex items-center justify-between text-[11.5px] text-faint">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono">{n.date}</span>
                    {n.tags.map((tg) => (
                      <span key={tg} className="surface-pill rounded px-1.5 py-0.5 font-mono text-[10.5px] text-mut">#{tg}</span>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" aria-label="Edit note" onClick={() => setEditingNote({ id: n.id, text: n.text })}
                      className="rounded-md p-1 text-mut hover:bg-overlay hover:text-text"><Edit3 size={13} /></button>
                    <button type="button" aria-label="Delete note" onClick={() => void deleteNote(n)}
                      className="rounded-md p-1 text-mut hover:bg-dng/15 hover:text-dng"><Trash2 size={13} /></button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
