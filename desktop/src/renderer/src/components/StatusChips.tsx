/** What's connected, from /api/status. A dot is lit only when the service says so. */
import { useStore } from '@/state/store'

function Chip({ label, on, title }: { label: string; on: boolean; title: string }) {
  return (
    <span title={title} className="no-drag inline-flex items-center gap-1.5 rounded-full bg-white/4 px-2.5 py-1 text-[11.5px] text-mut shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
      <span className={`size-1.5 rounded-full ${on ? 'bg-ok shadow-[0_0_6px_rgba(95,184,122,0.8)]' : 'bg-lst'}`} aria-hidden="true" />
      {label}
      <span className="sr-only">{on ? 'connected' : 'not connected'}</span>
    </span>
  )
}

export function StatusChips() {
  const st = useStore((s) => s.status)
  if (!st) return null
  const ai = Boolean(st.aiConfigured || st.groqConfigured || st.cloudConfigured || st.ollamaOnline)
  const aiTitle = !ai
    ? 'No AI service is set up yet'
    : st.cloudConfigured && !st.groqConfigured && st.model === 'auto'
      ? 'Using KALKI Cloud'
      : `Using ${st.model}`
  return (
    <div className="flex flex-wrap gap-1.5">
      <Chip label="AI" on={ai} title={aiTitle} />
      <Chip label="Voice" on={st.listenerOnline} title={st.listenerOnline ? 'The microphone listener is running' : "The microphone listener isn't running"} />
      <Chip label="Calendar" on={st.gcalConfigured} title="Google Calendar" />
      <Chip label="Mail" on={st.mailConfigured} title="Email" />
      <Chip label="Spotify" on={st.spotifyConfigured} title="Spotify" />
      <Chip label="GitHub" on={st.githubConfigured} title="GitHub" />
    </div>
  )
}
