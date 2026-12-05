/**
 * Which notch scene fits the app in front: a short, original animation per kind of app
 * (a cinema intro for streaming, a typed prompt for code, bubbles for chat...).
 *
 * Pure: takes the foreground process name and window title, returns the scene or null.
 * The title is only read here to spot streaming sites in a browser and to name Store apps
 * (which all run inside ApplicationFrameHost.exe and are titled with the app's name);
 * it never leaves this function.
 */

export type SceneKind = 'cinema' | 'code' | 'terminal' | 'chat' | 'music' | 'design' | 'game' | 'office' | 'ai'

export interface AppScene {
  kind: SceneKind
  /** The app's name as people say it. */
  name: string
  /** Accent for the scene (a plain colour, never the app's logo). */
  accent: string
}

const ACCENT: Record<SceneKind, string> = {
  cinema: '#e5484d',
  code: '#7aa2f7',
  terminal: '#9ece6a',
  chat: '#4cc38a',
  music: '#f3b968',
  design: '#c58af9',
  game: '#7dd3fc',
  office: '#5b9bd5',
  ai: '#f0c27b',
}

type Entry = [SceneKind, string, string?]

const BY_EXE: Record<string, Entry> = {
  // Streaming and video players
  'netflix.exe': ['cinema', 'Netflix', '#e50914'],
  'primevideo.exe': ['cinema', 'Prime Video', '#00a8e1'],
  'disneyplus.exe': ['cinema', 'Disney+', '#1f80e0'],
  'vlc.exe': ['cinema', 'VLC', '#ff8800'],
  'potplayer64.exe': ['cinema', 'PotPlayer'],
  'mpc-hc64.exe': ['cinema', 'MPC-HC'],
  'microsoft.media.player.exe': ['cinema', 'Media Player'],
  // Code
  'code.exe': ['code', 'VS Code'],
  'code - insiders.exe': ['code', 'VS Code Insiders'],
  'cursor.exe': ['code', 'Cursor'],
  'windsurf.exe': ['code', 'Windsurf'],
  'antigravity.exe': ['code', 'Antigravity'],
  'zed.exe': ['code', 'Zed'],
  'devenv.exe': ['code', 'Visual Studio'],
  'pycharm64.exe': ['code', 'PyCharm'],
  'idea64.exe': ['code', 'IntelliJ IDEA'],
  'webstorm64.exe': ['code', 'WebStorm'],
  'rider64.exe': ['code', 'Rider'],
  'sublime_text.exe': ['code', 'Sublime Text'],
  'notepad++.exe': ['code', 'Notepad++'],
  'studio64.exe': ['code', 'Android Studio'],
  // Terminal
  'windowsterminal.exe': ['terminal', 'Terminal'],
  'wt.exe': ['terminal', 'Terminal'],
  'powershell.exe': ['terminal', 'PowerShell'],
  'pwsh.exe': ['terminal', 'PowerShell'],
  'cmd.exe': ['terminal', 'Command Prompt'],
  'wezterm-gui.exe': ['terminal', 'WezTerm'],
  'alacritty.exe': ['terminal', 'Alacritty'],
  // Chat
  'whatsapp.exe': ['chat', 'WhatsApp', '#25d366'],
  'whatsapp.root.exe': ['chat', 'WhatsApp', '#25d366'],
  'discord.exe': ['chat', 'Discord', '#5865f2'],
  'slack.exe': ['chat', 'Slack', '#e01e5a'],
  'telegram.exe': ['chat', 'Telegram', '#27a7e7'],
  'ms-teams.exe': ['chat', 'Teams', '#6264a7'],
  'msteams.exe': ['chat', 'Teams', '#6264a7'],
  'signal.exe': ['chat', 'Signal', '#3a76f0'],
  'zoom.exe': ['chat', 'Zoom', '#2d8cff'],
  // Music
  'spotify.exe': ['music', 'Spotify', '#1ed760'],
  'applemusic.exe': ['music', 'Apple Music', '#fa586a'],
  'amazon music.exe': ['music', 'Amazon Music'],
  'itunes.exe': ['music', 'iTunes'],
  // Design
  'figma.exe': ['design', 'Figma'],
  'photoshop.exe': ['design', 'Photoshop'],
  'illustrator.exe': ['design', 'Illustrator'],
  'blender.exe': ['design', 'Blender', '#f5792a'],
  'resolve.exe': ['design', 'DaVinci Resolve'],
  'afterfx.exe': ['design', 'After Effects'],
  'adobe premiere pro.exe': ['design', 'Premiere Pro'],
  'canva.exe': ['design', 'Canva'],
  // Games and launchers
  'steam.exe': ['game', 'Steam'],
  'steamwebhelper.exe': ['game', 'Steam'],
  'epicgameslauncher.exe': ['game', 'Epic Games'],
  'riotclientux.exe': ['game', 'Riot Client'],
  'battle.net.exe': ['game', 'Battle.net'],
  'xboxpcapp.exe': ['game', 'Xbox'],
  // Office and notes
  'winword.exe': ['office', 'Word'],
  'excel.exe': ['office', 'Excel', '#21a366'],
  'powerpnt.exe': ['office', 'PowerPoint', '#d35230'],
  'onenote.exe': ['office', 'OneNote'],
  'notion.exe': ['office', 'Notion'],
  'obsidian.exe': ['office', 'Obsidian', '#8b6cef'],
  'acrobat.exe': ['office', 'Acrobat'],
  // AI apps
  'claude.exe': ['ai', 'Claude', '#d97757'],
  'chatgpt.exe': ['ai', 'ChatGPT', '#10a37f'],
  'perplexity.exe': ['ai', 'Perplexity'],
}

/** Store apps run inside ApplicationFrameHost.exe; their window title is the app's name. */
const BY_STORE_TITLE: Array<[RegExp, Entry]> = [
  [/^netflix$/i, ['cinema', 'Netflix', '#e50914']],
  [/^prime video/i, ['cinema', 'Prime Video', '#00a8e1']],
  [/^disney\+/i, ['cinema', 'Disney+', '#1f80e0']],
  [/^(media player|movies & tv|films & tv)/i, ['cinema', 'Media Player']],
  [/^apple music$/i, ['music', 'Apple Music', '#fa586a']],
  [/^apple tv$/i, ['cinema', 'Apple TV']],
  [/^whatsapp$/i, ['chat', 'WhatsApp', '#25d366']],
  [/^spotify/i, ['music', 'Spotify', '#1ed760']],
  [/^xbox$/i, ['game', 'Xbox']],
]

/** Streaming sites seen in a browser tab title ("... - Netflix - Microsoft Edge"). */
const BY_SITE: Array<[RegExp, Entry]> = [
  [/\bnetflix\b/i, ['cinema', 'Netflix', '#e50914']],
  [/\bprime video\b/i, ['cinema', 'Prime Video', '#00a8e1']],
  [/\b(disney\+|hotstar|jiohotstar)\b/i, ['cinema', 'Hotstar', '#1f80e0']],
  [/\bsonyliv\b/i, ['cinema', 'SonyLIV']],
  [/\bcrunchyroll\b/i, ['cinema', 'Crunchyroll', '#f47521']],
  [/\bmax\b.*\bwatch\b|\bhbo max\b/i, ['cinema', 'Max']],
  [/\byoutube music\b/i, ['music', 'YouTube Music', '#ff0033']],
  [/\bopen\.spotify\b|\bspotify\b - web player/i, ['music', 'Spotify', '#1ed760']],
  [/\bgithub\.dev\b|\bvscode\.dev\b|\bcodespaces?\b/i, ['code', 'Codespaces']],
  [/\bchatgpt\b/i, ['ai', 'ChatGPT', '#10a37f']],
  [/\bclaude\b/i, ['ai', 'Claude', '#d97757']],
  [/\bwhatsapp\b/i, ['chat', 'WhatsApp', '#25d366']],
]

const BROWSERS = new Set(['msedge.exe', 'chrome.exe', 'firefox.exe', 'brave.exe', 'opera.exe', 'vivaldi.exe', 'arc.exe'])

function make([kind, name, accent]: Entry): AppScene {
  return { kind, name, accent: accent || ACCENT[kind] }
}

export function sceneFor(exePath: string, title: string): AppScene | null {
  const exe = (exePath.split(/[\\/]/).pop() || '').toLowerCase()
  const t = (title || '').trim()
  if (!exe || exe === 'kalki.exe' || exe === 'electron.exe') return null
  if (exe === 'applicationframehost.exe') {
    for (const [re, entry] of BY_STORE_TITLE) if (re.test(t)) return make(entry)
    return null
  }
  if (BROWSERS.has(exe)) {
    for (const [re, entry] of BY_SITE) if (re.test(t)) return make(entry)
    return null
  }
  const entry = BY_EXE[exe]
  return entry ? make(entry) : null
}

/** Don't replay the same app's intro when you alt-tab back to it within this long. */
export const SCENE_REPLAY_MS = 3 * 60_000

export function shouldPlay(scene: AppScene, last: Map<string, number>, now: number): boolean {
  const key = `${scene.kind}:${scene.name}`
  const at = last.get(key)
  if (at !== undefined && now - at < SCENE_REPLAY_MS) return false
  last.set(key, now)
  return true
}
