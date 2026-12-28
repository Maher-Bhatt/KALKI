/** Window roles are resolved from the main process BrowserWindow registry, never from a URL. */
type Role = 'main' | 'notch' | 'pet' | 'pointer' | 'auth' | 'glitch'
const words = (values: string): Set<string> => new Set(values.trim().split(/\s+/))
const channels = {
  auth: words('kalki:prefs kalki:account kalki:account:signIn kalki:account:cancel kalki:auth:close kalki:auth:minimize kalki:founders:stats'),
  pointer: words('kalki:prefs kalki:guide:getState kalki:guide:numbersState overlay:rects'),
  glitch: words('kalki:prefs overlay:rects pet:rageStatus pet:rageCancel'),
  pet: words(`kalki:account kalki:prefs kalki:request pet:moveTo pet:position pet:savePosition pet:foregroundRect
    pet:menu pet:startDrag pet:rageTap pet:dock pet:undock pet:onboarded pet:setHideTemp
    overlay:rects overlay:lock voice:report voice:toggle kalki:voice:speak kalki:guide:getState`),
  notch: words(`kalki:prefs kalki:prefs:set kalki:request kalki:sidecar kalki:sidecar:restart
    kalki:account kalki:account:refresh kalki:showMain kalki:themes:list kalki:openExternal
    kalki:voice:ask kalki:voice:stop kalki:voice:speak kalki:voice:diag voice:toggle voice:report
    kalki:thread:getActive kalki:sync:now kalki:live:getState kalki:live:stop kalki:live:bargeIn kalki:live:text
    kalki:guide:getState kalki:guide:clickStep kalki:guide:resume kalki:guide:autoRun kalki:guide:next kalki:guide:stop
    kalki:clipHistory:list kalki:clipHistory:copy kalki:clipHistory:clear kalki:clipboard:read kalki:clipboard:write
    kalki:shelf:list kalki:shelf:add kalki:shelf:remove kalki:shelf:clear kalki:shelf:reveal kalki:shelf:drag
    overlay:focus overlay:rects overlay:lock notch:resize pet:pullOut`),
}

export function permitsChannel(role: Role | null, channel: string): boolean {
  return role === 'main' || (!!role && channels[role].has(channel))
}

// Only routes used by renderer features. Privileged operations have dedicated IPC handlers.
const mainRoutes = words(`
  actions/history activity/list activity/undo alerts/ack alerts/ack_all alerts/clear alerts/dismiss
  alerts/list analytics antivirus/clipboard antivirus/defender/update antivirus/quarantine
  antivirus/scan/file antivirus/scan/processes antivirus/scan/quick antivirus/scan/url
  antivirus/settings antivirus/shields/sweep antivirus/status antivirus/threats/resolve
  approvals/decide approvals/list backup/create backup/restore briefing/get calendar/connect
  calendar/create calendar/ical calendar/status calendar/today chat cyber/crack cyber/cve
  cyber/decode cyber/dns cyber/dns-summary cyber/dorks cyber/encode cyber/hash cyber/headers
  cyber/identify cyber/portscan cyber/subdomains cyber/surface designs/delete designs/export
  designs/generate designs/list diagnostics/export discord/channels discord/guilds discord/send
  email/inbox email/test focus/extend focus/history focus/pause focus/resume focus/start focus/stop
  gmail/inbox gmail/send greeting/startup history integrations/disconnect integrations/status
  integrations/test integrations/toggle listener/pause listener/resume media/app_volume media/lyrics
  media/next media/now_json media/pause media/play media/prev media/seek meeting/start meeting/stop
  memory/add memory/delete memory/list memory/search memory/update music/feedback music/import_image
  music/import_url music/library music/packs music/packs/download music/play music/playlists
  music/queue music/recommendations music/search music/stations music/stream music/volume notes/add
  notes/delete notes/export notes/list notes/restore notes/search notes/tags notes/update
  oversight/status oversight/watchdog/add oversight/watchdog/check oversight/watchdog/remove
  personality/preview pet/react plan/status planner/parse_ai planner/suggest reminders/add
  reminders/delete reminders/list reminders/snooze routines/duplicate routines/runs
  routines/schedules/add routines/schedules/delete routines/schedules/run routines/schedules/toggle
  screentime screentime/clear screentime/forget screentime/pause screentime/resume search/all
  security/check_link settings/clear_cache settings/export settings/get settings/reset settings/save
  settings/test settings/test_google settings/test_spotify skills/list skills/toggle status stop
  system/bluetooth system/brightness system/capabilities system/power system/process/kill
  system/processes system/telemetry system/volume tasks/add tasks/delete tasks/list tasks/update
  telegram/send threads/delete threads/list threads/save tts/language_voice tts/voices undo
  vault/delete vault/get vault/list vault/save vision/image voice/speak voice/transcribe
  whatsapp/send wifi/audit wifi/autoconnect wifi/forget wifi/nearby wifi/overview wifi/reveal
  workflow workflow/custom workflow/custom/delete workflow/list ytdl
`)
const notchRead = words('media/now_json media/lyrics system/capabilities alerts/list status plan/status')
const notchWrite = words(`approvals/decide approvals/list alerts/ack alerts/ack_all alerts/clear alerts/dismiss
  listener/pause listener/resume media/app_volume media/next media/pause media/play media/prev media/seek
  music/play system/bluetooth system/brightness system/volume tasks/list undo workflow voice/transcribe
  voice/speak stop focus/extend focus/pause focus/resume focus/start focus/stop`)

export function permitsRoute(role: Role | null, method: string, path: string): boolean {
  if (!path.startsWith('/api/') || (method !== 'GET' && method !== 'POST')) return false
  const route = path.slice(5)
  if (role === 'main') return mainRoutes.has(route)
  if (role === 'notch') return (method === 'GET' ? notchRead : notchWrite).has(route)
  if (role === 'pet') return method === 'GET' ? ['media/now_json', 'plan/status'].includes(route) : ['pet/react', 'voice/speak'].includes(route)
  return false
}
