import type { TalkKey } from '@/lib/bridge'
import { UiohookKey } from '../../../main/uiohookKeys'

const PRESETS: TalkKey[] = [
  { kind: 'key', code: UiohookKey.AltRight, label: 'Right Alt' },
  { kind: 'mouse', code: 5, label: 'Mouse 5' },
]

export function TalkKeyPresets({ selected, disabled, onSelect }: {
  selected: TalkKey | null
  disabled: boolean
  onSelect: (key: TalkKey) => Promise<void>
}) {
  return <div className="flex flex-wrap gap-2">
    {PRESETS.map(key => <button key={key.label} type="button"
      className="rounded-lg border border-line px-3 py-2 text-sm text-text aria-pressed:bg-fil aria-pressed:text-on-fil disabled:opacity-50"
      aria-pressed={selected?.kind === key.kind && selected.code === key.code}
      disabled={disabled} onClick={() => void onSelect(key)}>{key.label}</button>)}
  </div>
}
