/**
 * Bento command deck tiles rendered inside the expanded NotchWindow.
 */
import type React from 'react'
import {
  AudioLines, BatteryCharging, BatteryMedium, Bell, Bluetooth, BluetoothOff, CalendarDays,
  CheckSquare, Cpu, File as FileIcon, Flame, Folder, Gamepad2, GraduationCap, Link2,
  MessageSquare, Pause, Play, ScanEye, SkipBack, SkipForward, Sparkles, Sun, Timer,
  Trash2, Volume2, VolumeX, Wifi, WifiOff, X, Zap,
} from 'lucide-react'
import { ask } from '@/audio/voiceEngine'
import { kalki, type ClipEntry, type Prefs, type ShelfItem, type VoiceState } from '@/lib/bridge'
import type { Status } from '@/state/store'
import { deckRowHeight } from './deckLayout'
import {
  Chip, formatSeconds, IconButton, Label, type NowPlaying, type QuickSys, type TaskItem,
  Tile, voiceWords, Waveform,
} from './NotchPrimitives'

export interface NotchTilesDeckProps {
  deckRows: Array<Array<{ id: string; span: number }>>
  live: boolean
  voice: VoiceState
  talkLabel: string
  replyRibbon: string
  setTab: (tab: 'grid' | 'chat' | 'approvals') => void
  media: NowPlaying | null
  playing: boolean
  isMusicPlaying: boolean
  appVol: { text: string; until: number } | null
  lyricLine: string
  onMusicWheel: (e: React.WheelEvent) => void
  refreshMedia: () => void
  canSeek: boolean
  seekDraft: number | null
  setSeekDraft: (v: number | null) => void
  position: number
  duration: number
  commitSeek: (to: number) => void
  focus: Status['focus']
  focusSec: number
  startFocus: (m: number) => Promise<unknown>
  pauseFocus: () => Promise<unknown>
  resumeFocus: () => Promise<unknown>
  extendFocus: (m: number) => Promise<unknown>
  stopFocus: () => Promise<unknown>
  activeMode: string | null
  triggerMode: (mode: string) => Promise<void>
  watchingScreen: string | null
  clips: ClipEntry[]
  clipText: string
  copiedId: string
  copyClip: (id: string) => void
  shelf: ShelfItem[]
  setShelf: (items: ShelfItem[]) => void
  fileDrag: boolean
  dropOnShelf: (e: React.DragEvent) => void
  sys: QuickSys | null
  sysBusy: string
  sysAction: (key: string, path: string, body: Record<string, unknown>) => Promise<void>
  pendingCount: number
  unackedAlerts: number
  tasks: TaskItem[]
  customShortcuts: NonNullable<Prefs['notchCustomShortcuts']>
  triggerShortcut: (target: string) => void
  status: Status | null
}

export function NotchTilesDeck(p: NotchTilesDeckProps) {
  const {
    deckRows, live, voice, talkLabel, replyRibbon, setTab, media, playing, isMusicPlaying,
    appVol, lyricLine, onMusicWheel, refreshMedia, canSeek, seekDraft, setSeekDraft,
    position, duration, commitSeek, focus, focusSec, startFocus, pauseFocus, resumeFocus,
    extendFocus, stopFocus, activeMode, triggerMode, watchingScreen, clips, clipText,
    copiedId, copyClip, shelf, setShelf, fileDrag, dropOnShelf, sys, sysBusy, sysAction,
    pendingCount, unackedAlerts, tasks, customShortcuts, triggerShortcut, status,
  } = p
  const nextEvent = status?.todayEvents?.[0]

  const renderTile = (id: string) => {
    switch (id) {
      case 'talk':
        return (
          <Tile key="talk" label="Talk to KALKI" onClick={() => kalki().voice.toggle()} className="notch-talk col-span-3 items-center justify-center gap-0.5">
            {live ? <Waveform level={voice.level} phase={voice.phase} bars={10} /> : <AudioLines size={16} />}
            <span className="text-[12px] font-semibold leading-tight">{live && voice.phase !== 'error' ? voiceWords(voice) : 'Talk'}</span>
            <span className="truncate text-[9.5px] opacity-80">{talkLabel}</span>
          </Tile>
        )
      case 'chat':
        return (
          <Tile key="chat" label="Open AI Chat" onClick={() => setTab('chat')} className="col-span-3 justify-between">
            <div className="flex items-center justify-between">
              <Label>AI Chat</Label>
              <Chip tone="n-chip-accent"><MessageSquare size={10} /></Chip>
            </div>
            <p className="n-t2 m-0 line-clamp-2 text-[10.5px] leading-3.5">
              {voice.reply || replyRibbon || 'Ask a question or run an action…'}
            </p>
          </Tile>
        )
      case 'music':
        return (
          <Tile key="music" className="col-span-6 justify-center">
            {media?.thumbnail && <img src={media.thumbnail} alt="" className={`notch-ambient-art pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-20 blur-xl ${isMusicPlaying ? 'notch-art-ambient' : ''}`} />}
            <div className="relative flex items-center gap-2" onWheel={onMusicWheel} title={isMusicPlaying ? "Scroll to change this app's volume" : undefined}>
              {media?.thumbnail
                ? (
                  <div className={`notch-disc size-8 shrink-0 ${media?.mediaKind !== 'cinema' ? `notch-art-spin ${isMusicPlaying ? '' : 'is-paused'}` : 'rounded-lg'}`}>
                    <img src={media.thumbnail} alt="" className="size-full object-cover" />
                  </div>
                )
                : <div className={`n-pill grid size-8 shrink-0 place-items-center rounded-full ring-1 ring-[var(--n-hair)] ${isMusicPlaying && media?.mediaKind !== 'cinema' ? 'notch-art-spin' : ''}`}><Play size={12} /></div>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <Label>{media?.source || 'Now playing'}</Label>
                  {isMusicPlaying && media?.mediaKind !== 'cinema' && (
                    <span className="notch-eq notch-eq-5" aria-hidden="true">
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                      <span className="notch-eq-bar" />
                    </span>
                  )}
                </div>
                <p key={media?.title || 'none'} className="notch-track-enter n-text m-0 truncate text-[12px] font-semibold leading-tight">{playing ? media?.title : 'Nothing playing'}</p>
                {appVol
                  ? <p role="status" className="n-accent-text m-0 truncate font-mono text-[10.5px] leading-tight">{appVol.text}</p>
                  : lyricLine
                    ? <p key={lyricLine} className="notch-lyric n-accent-text m-0 truncate text-[10.5px] italic leading-tight opacity-90">{lyricLine}</p>
                    : <p className="n-mut m-0 truncate text-[10.5px] leading-tight">{playing ? (media?.artist || 'Ready') : 'Open Music or hit Play'}</p>}
              </div>
              <div className="relative flex shrink-0 items-center gap-0.5">
                <IconButton label="Previous" onClick={() => void kalki().post('/api/media/prev', {}).then(refreshMedia)}><SkipBack size={10} /></IconButton>
                <IconButton label={media?.status === 'Playing' ? 'Pause' : 'Play'} active
                  onClick={() => void kalki().post(media?.status === 'Playing' ? '/api/media/pause' : (playing ? '/api/media/play' : '/api/music/play'), playing ? {} : { query: 'upbeat music' }).then(refreshMedia)}>
                  {media?.status === 'Playing' ? <Pause size={10} /> : <Play size={10} />}
                </IconButton>
                <IconButton label="Next" onClick={() => void kalki().post('/api/media/next', {}).then(refreshMedia)}><SkipForward size={10} /></IconButton>
              </div>
            </div>
            {canSeek ? (
              <div className="n-mut relative mt-1.5 flex items-center gap-1.5 font-mono text-[8.5px] tabular-nums">
                <span className="w-7 text-right">{formatSeconds(seekDraft ?? position)}</span>
                <input
                  type="range"
                  aria-label="Seek"
                  className="notch-seek min-w-0 flex-1"
                  min={0}
                  max={Math.round(duration)}
                  step={1}
                  value={Math.round(seekDraft ?? position)}
                  style={{ '--fill': `${((seekDraft ?? position) / duration) * 100}%` } as React.CSSProperties}
                  onChange={(e) => setSeekDraft(Number(e.target.value))}
                  onPointerUp={(e) => commitSeek(Number((e.target as HTMLInputElement).value))}
                  onKeyUp={(e) => { if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') commitSeek(Number((e.target as HTMLInputElement).value)) }}
                />
                <span className="w-7">{formatSeconds(duration)}</span>
              </div>
            ) : isMusicPlaying && media?.mediaKind !== 'cinema' && (
              <div className="notch-wave-line mt-1.5" aria-hidden="true" />
            )}
          </Tile>
        )
      case 'focus':
        return (
          <Tile key="focus" className="col-span-3 justify-between">
            <div className="flex items-center justify-between gap-1">
              <Label>
                {focus?.active
                  ? focus.paused
                    ? 'Paused'
                    : focus.mode === 'pomodoro'
                      ? `C${focus.cycle ?? 1} · ${focus.phase === 'break' ? 'Break' : 'Work'}`
                      : 'Focus'
                  : 'focus'}
              </Label>
              <Chip tone="n-chip-accent"><Timer size={10} /></Chip>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!focus?.active) void startFocus(25)
                else if (focus.paused) void resumeFocus()
                else void pauseFocus()
              }}
              title={focus?.active ? (focus.paused ? 'Resume focus' : 'Pause focus') : 'Start 25m focus'}
              className="n-text text-left font-mono text-[15px] font-semibold leading-none tabular-nums hover:text-[var(--n-accent-soft)]"
            >
              {focus?.active ? formatSeconds(focusSec) : '25:00'}
            </button>
            <div className="flex items-center gap-1">
              {focus?.active ? (
                <>
                  <button type="button" onClick={() => void (focus.paused ? resumeFocus() : pauseFocus())} className="n-pill rounded px-1.5 py-0.5 text-[9px] font-medium">
                    {focus.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button type="button" onClick={() => void extendFocus(5)} className="n-pill rounded px-1.5 py-0.5 text-[9px] font-medium">+5m</button>
                  <button type="button" onClick={() => void stopFocus()} className="n-chip-dng ml-auto rounded px-1.5 py-0.5 text-[9px] font-medium">Stop</button>
                </>
              ) : (
                [15, 25, 45].map((m) => (
                  <button key={m} type="button" onClick={() => void startFocus(m)} className="n-pill rounded px-1.5 py-0.5 text-[9px] font-medium">{m}m</button>
                ))
              )}
            </div>
          </Tile>
        )
      case 'modes':
        return (
          <Tile key="modes" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Quick Actions</Label>
              <Chip tone="n-chip-accent"><Zap size={10} /></Chip>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {[
                { id: 'study mode', name: 'Study', Icon: GraduationCap },
                { id: 'gaming mode', name: 'Gaming', Icon: Gamepad2 },
                { id: 'focus mode', name: 'Focus', Icon: Flame },
                { id: 'morning routine', name: 'Morning', Icon: Sun },
              ].map(({ id: modeId, name, Icon }) => (
                <button key={modeId} type="button" onClick={() => void triggerMode(modeId)}
                  className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ${activeMode === modeId ? 'n-btn-accent' : 'n-pill'}`}>
                  <Icon size={10} className="shrink-0" />
                  <span className="truncate">{name}</span>
                </button>
              ))}
            </div>
          </Tile>
        )
      case 'screen':
        return (
          <Tile key="screen" label="Analyze screen" onClick={() => { setTab('chat'); void ask("What's on my screen right now?") }} className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Screen</Label>
              <Chip tone="n-chip-dusk"><ScanEye size={10} /></Chip>
            </div>
            <p className="n-text m-0 truncate text-[11px] font-medium">{watchingScreen || 'Screen ready'}</p>
            <span className="n-mut text-[9.5px]">Tap to analyze active window</span>
          </Tile>
        )
      case 'clipboard': {
        const latest = clips[0]?.text || clipText
        return (
          <Tile key="clipboard" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>{clips.length > 1 ? `Clipboard · ${clips.length}` : 'Clipboard'}</Label>
              <button type="button" disabled={!latest} title="Ask KALKI about the latest copy" aria-label="Ask KALKI about the latest copy"
                onClick={() => { setTab('chat'); void ask(`Summarize or help with this clipboard text:\n\n${latest.slice(0, 600)}`) }}
                className="n-pill rounded p-1 disabled:opacity-40"><Sparkles size={10} /></button>
            </div>
            {clips.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Recent copies, newest first. Click one to copy it again.">
                {clips.slice(0, 3).map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => copyClip(c.id)} title={c.text.slice(0, 300)}
                      className="n-t2 flex w-full items-center gap-1 rounded px-1 py-px text-left text-[10px] hover:bg-[var(--n-pill)]">
                      <span className="min-w-0 flex-1 truncate">{c.text.replace(/\s+/g, ' ')}</span>
                      {copiedId === c.id && <span className="n-accent-text shrink-0 text-[9px]" role="status">Copied</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="n-mut m-0 line-clamp-2 text-[10.5px]">{clipText || 'Copy some text and it shows up here.'}</p>
            )}
          </Tile>
        )
      }
      case 'shelf':
        return (
          <Tile key="shelf" className={`col-span-4 justify-between ${fileDrag ? 'ring-1 ring-[var(--n-accent)]' : ''}`}>
            <div className="flex h-full min-h-0 flex-col justify-between" onDragOver={(e) => e.preventDefault()} onDrop={dropOnShelf}>
              <div className="flex items-center justify-between">
                <Label>{shelf.length ? `Shelf · ${shelf.length}` : 'Shelf'}</Label>
                {shelf.length > 0 && (
                  <button type="button" title="Clear the shelf (files stay where they are)" aria-label="Clear the shelf"
                    onClick={() => void kalki().shelf?.clear().then(setShelf)} className="n-pill rounded p-1"><Trash2 size={10} /></button>
                )}
              </div>
              {shelf.length > 0 && !fileDrag ? (
                <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Parked files. Drag one into any app; double-click to show it in Explorer.">
                  {shelf.slice(0, 3).map((f) => (
                    <li key={f.path} className="group flex items-center gap-1 rounded px-1 py-px hover:bg-[var(--n-pill)]">
                      <span draggable title={f.path}
                        onDragStart={(e) => {
                          e.preventDefault()
                          window.dispatchEvent(new CustomEvent('kalki:shelf-drag', { detail: true }))
                          kalki().shelf?.drag(f.path)
                        }}
                        onDoubleClick={() => void kalki().shelf?.reveal(f.path)}
                        className="n-t2 flex min-w-0 flex-1 cursor-grab items-center gap-1 text-[10px]">
                        {f.isDir ? <Folder size={10} className="n-accent-text shrink-0" /> : <FileIcon size={10} className="n-mut shrink-0" />}
                        <span className="min-w-0 truncate">{f.name}</span>
                      </span>
                      <button type="button" aria-label={`Remove ${f.name} from the shelf`}
                        onClick={() => void kalki().shelf?.remove(f.path).then(setShelf)}
                        className="n-faint shrink-0 rounded p-px opacity-0 hover:text-[var(--n-text)] group-hover:opacity-100 focus:opacity-100"><X size={9} /></button>
                    </li>
                  ))}
                  {shelf.length > 3 && <li className="n-faint px-1 text-[9px]">+{shelf.length - 3} more</li>}
                </ul>
              ) : (
                <p className="n-mut m-0 text-[10.5px]">{fileDrag ? 'Drop to park it here' : 'Drop files here, drag them out later.'}</p>
              )}
            </div>
          </Tile>
        )
      case 'toggles': {
        const vol = sys?.volume
        const bri = sys?.brightness
        const bt = sys?.radios?.bluetoothOn
        const bat = sys?.battery
        const btn = 'flex h-7 items-center justify-center rounded-lg transition-colors disabled:opacity-35'
        const on = 'n-btn-soft'
        const off = 'n-pill'
        return (
          <Tile key="toggles" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Quick toggles</Label>
              {bat?.present ? (
                <span className="n-t2 flex items-center gap-0.5 font-mono text-[9.5px] tabular-nums" title={bat.plugged ? 'Plugged in' : 'On battery'}>
                  {bat.plugged ? <BatteryCharging size={11} className="text-[var(--n-ok)]" /> : <BatteryMedium size={11} />}{bat.percent}%
                </span>
              ) : sys?.wifi?.ssid ? (
                <span className="n-mut flex min-w-0 items-center gap-0.5 text-[9.5px]" title={`Wi-Fi: ${sys.wifi.ssid}`}><Wifi size={10} /><span className="max-w-[70px] truncate">{sys.wifi.ssid}</span></span>
              ) : sys ? <WifiOff size={10} className="n-faint" aria-label="No Wi-Fi connection" /> : null}
            </div>
            <div className="grid grid-cols-4 gap-1">
              <button type="button" className={`${btn} ${vol?.muted ? on : off}`} disabled={!vol?.supported || !!sysBusy}
                aria-label={vol?.muted ? 'Unmute the PC' : 'Mute the PC'} aria-pressed={!!vol?.muted}
                title={vol?.level != null ? `Volume ${vol.level}%${vol.muted ? ' (muted)' : ''}` : 'Volume'}
                onClick={() => void sysAction('mute', '/api/system/volume', { muted: !vol?.muted })}>
                {vol?.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                {vol?.level != null && !vol.muted && <span className="ml-0.5 font-mono text-[9px] tabular-nums">{vol.level}</span>}
              </button>
              <button type="button" className={`${btn} ${off}`} disabled={!bri?.supported || !!sysBusy}
                aria-label="Brightness down" title={bri?.level != null ? `Brightness ${bri.level}%` : (bri?.reason || 'Brightness')}
                onClick={() => void sysAction('bri', '/api/system/brightness', { level: Math.max(0, (bri?.level ?? 50) - 10) })}>
                <Sun size={10} className="opacity-60" />
              </button>
              <button type="button" className={`${btn} ${off}`} disabled={!bri?.supported || !!sysBusy}
                aria-label="Brightness up" title={bri?.level != null ? `Brightness ${bri.level}%` : (bri?.reason || 'Brightness')}
                onClick={() => void sysAction('bri', '/api/system/brightness', { level: Math.min(100, (bri?.level ?? 50) + 10) })}>
                <Sun size={13} />
                {bri?.level != null && <span className="ml-0.5 font-mono text-[9px] tabular-nums">{bri.level}</span>}
              </button>
              <button type="button" className={`${btn} ${bt ? on : off}`} disabled={bt == null || !!sysBusy}
                aria-label={bt ? 'Turn Bluetooth off' : 'Turn Bluetooth on'} aria-pressed={!!bt}
                title={bt == null ? 'Bluetooth not available' : `Bluetooth ${bt ? 'on' : 'off'}`}
                onClick={() => void sysAction('bt', '/api/system/bluetooth', { enabled: !bt })}>
                {bt === false ? <BluetoothOff size={12} /> : <Bluetooth size={12} />}
              </button>
            </div>
          </Tile>
        )
      }
      case 'notifications':
        return (
          <Tile key="notifications" label="Notifications" onClick={() => setTab('approvals')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Notifications</Label>
              <Chip tone={pendingCount + unackedAlerts > 0 ? 'n-chip-accent' : 'n-pill'}><Bell size={10} /></Chip>
            </div>
            <p className="n-text m-0 text-[11px] font-medium">{pendingCount} approvals · {unackedAlerts} alerts</p>
            <span className="n-mut text-[9.5px]">Tap to review queue</span>
          </Tile>
        )
      case 'tasks':
        return (
          <Tile key="tasks" label="Open Tasks" onClick={() => kalki().showMain('planner')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Tasks ({tasks.length})</Label>
              <Chip tone="n-chip-ok"><CheckSquare size={10} /></Chip>
            </div>
            <p className="n-t2 m-0 line-clamp-2 text-[10.5px] leading-3.5">{tasks[0]?.text || 'No open tasks'}</p>
          </Tile>
        )
      case 'shortcuts':
        return (
          <Tile key="shortcuts" className="col-span-4 justify-between">
            <div className="flex items-center justify-between">
              <Label>Shortcuts</Label>
              <Chip tone="n-pill"><Link2 size={10} /></Chip>
            </div>
            <div className="flex flex-wrap gap-1">
              {customShortcuts.slice(0, 3).map((s, idx) => (
                <button key={`${s.label}-${idx}`} type="button" onClick={() => triggerShortcut(s.target)}
                  className="n-pill max-w-[95px] truncate rounded px-1.5 py-0.5 text-[9.5px]">{s.label}</button>
              ))}
              {customShortcuts.length === 0 && <span className="n-faint text-[9.5px]">Add in Customize</span>}
            </div>
          </Tile>
        )
      case 'next':
        return (
          <Tile key="next" label="Open Planner" onClick={() => kalki().showMain('planner')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between"><Label>next up</Label><Chip tone="n-chip-dusk"><CalendarDays size={10} /></Chip></div>
            {status?.gcalConfigured
              ? nextEvent
                ? <><p className="n-text m-0 line-clamp-2 text-[11px] font-medium leading-3.5">{nextEvent.summary}</p><span className="n-mut truncate text-[9.5px]">{nextEvent.when}</span></>
                : <p className="n-mut m-0 text-[11px]">Clear schedule today</p>
              : <p className="n-mut m-0 text-[10.5px] leading-3.5">Connect calendar →</p>}
          </Tile>
        )
      case 'pc':
        return (
          <Tile key="pc" label="Open System & Security" onClick={() => kalki().showMain('system')} className="col-span-4 justify-between">
            <div className="flex items-center justify-between"><Label>this pc</Label><Chip tone="n-chip-accent"><Cpu size={10} /></Chip></div>
            <div className="space-y-1">
              {([['CPU', status?.cpu], ['RAM', status?.ram]] as Array<[string, number | undefined]>).map(([name, value]) => (
                <div key={name}>
                  <div className="n-t2 flex justify-between font-mono text-[9.5px] leading-none tabular-nums">
                    <span>{name}</span>
                    <span>{value != null ? `${Math.round(value)}%` : '–'}</span>
                  </div>
                  <div className="n-track mt-1 h-1 rounded-full">
                    <div className="h-1 rounded-full" style={{ width: `${Math.min(100, value ?? 0)}%`, background: 'linear-gradient(90deg, var(--n-accent-2), var(--n-accent-soft))' }} />
                  </div>
                </div>
              ))}
            </div>
          </Tile>
        )
      default:
        return null
    }
  }

  return (
    <div className="notch-deck scroll-quiet grid min-h-0 flex-1 grid-cols-12 gap-1.5 overflow-y-auto"
      style={{ gridAutoRows: `${deckRowHeight(deckRows.length)}px` }}>
      {deckRows.flat().map(({ id, span }, index) => (
        <div key={id} className="flex min-h-0 min-w-0 *:min-w-0 *:flex-1" style={{ gridColumn: `span ${span}`, '--i': Math.min(index, 5) } as React.CSSProperties}>{renderTile(id)}</div>
      ))}
    </div>
  )
}
