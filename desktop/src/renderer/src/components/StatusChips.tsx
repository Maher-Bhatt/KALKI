/** What's connected, from /api/status. A dot is lit only when the service says so. */
import { useStore } from '@/state/store'

function Chip({ label, on, title }: { label: string; on: boolean; title: string }) {
  return (
    <span title={title} className="no-drag inline-flex items-center gap-1.5 rounded-full border border-ls px-2.5 py-1 text-[11.5px] text-mut">
      <span className={`size-1.5 rounded-full ${on ? 'bg-ok' : 'bg-lst'}`} aria-hidden="true" />
      {label}
      <span className="sr-only">{on ? 'connected' : 'not connected'}</span>
    </span>
  )
}

export function StatusChips() {
  const st = useStore((s) => s.status)
  if (!st) return null
  const ai = st.groqConfigured || st.ollamaOnline
  return (
    <div className="flex flex-wrap gap-1.5">
      <Chip label="AI" on={ai} title={ai ? `Using ${st.model}` : 'No AI service is set up yet'} />
      <Chip label="Voice" on={st.listenerOnline} title={st.listenerOnline ? 'The microphone listener is running' : "The microphone listener isn't running"} />
      <Chip label="Calendar" on={st.gcalConfigured} title="Google Calendar" />
      <Chip label="Mail" on={st.mailConfigured} title="Email" />
      <Chip label="Spotify" on={st.spotifyConfigured} title="Spotify" />
      <Chip label="GitHub" on={st.githubConfigured} title="GitHub" />
    </div>
  )
}
