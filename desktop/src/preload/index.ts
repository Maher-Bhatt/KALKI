/**
 * The only door between the pages and the system. Everything here is typed, narrow and
 * checked again in the main process.
 */
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'

type Listener<T> = (value: T) => void

function subscribe<T>(channel: string, fn: Listener<T>): () => void {
  const handler = (_event: IpcRendererEvent, value: T): void => fn(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const kalki = {
  platform: process.platform,
  sidecar: () => ipcRenderer.invoke('kalki:sidecar'),
  sidecarRestart: () => ipcRenderer.invoke('kalki:sidecar:restart'),
  onSidecar: (fn: Listener<unknown>) => subscribe('kalki:sidecar', fn),
  events: {
    on: (fn: Listener<unknown>) => subscribe('kalki:event', fn),
  },
  get: (path: string) => ipcRenderer.invoke('kalki:request', 'GET', path),
  post: (path: string, body?: unknown) => ipcRenderer.invoke('kalki:request', 'POST', path, body),
  chat: {
    start: (id: string, body: unknown) => ipcRenderer.invoke('kalki:chat:start', id, body),
    stop: (id: string) => ipcRenderer.invoke('kalki:chat:stop', id),
    onFrame: (fn: Listener<unknown>) => subscribe('kalki:chat:frame', fn),
    onEnd: (fn: Listener<unknown>) => subscribe('kalki:chat:end', fn),
  },
  openExternal: (url: string) => ipcRenderer.invoke('kalki:openExternal', url),
  openWindowsSettings: (page: string) => ipcRenderer.invoke('kalki:openWindowsSettings', page),
  onAppScene: (fn: Listener<{ kind: string; name: string; accent: string }>) => subscribe('kalki:appScene', fn),
  tour: {
    start: () => ipcRenderer.invoke('kalki:tour:start'),
    caption: (text: string) => ipcRenderer.invoke('kalki:tour:caption', String(text ?? '').slice(0, 160)),
    onStep: (fn: Listener<{ step: string; text: string }>) => subscribe('kalki:tour', fn),
  },
  showMain: (route?: string) => ipcRenderer.invoke('kalki:showMain', route ?? ''),
  onRoute: (fn: Listener<string>) => subscribe('kalki:route', fn),
  onAppOpened: (fn: Listener<{ reason: 'boot' | 'reopen'; hiddenDurationSec: number }>) => subscribe('kalki:appOpened', fn),

  prefs: {
    get: () => ipcRenderer.invoke('kalki:prefs'),
    set: (patch: unknown) => ipcRenderer.invoke('kalki:prefs:set', patch),
    onChange: (fn: Listener<unknown>) => subscribe('kalki:prefs', fn),
    captureKey: () => ipcRenderer.invoke('kalki:hotkey:capture'),
    cancelCapture: () => ipcRenderer.invoke('kalki:hotkey:cancel'),
  },
  onIdle: (fn: Listener<number>) => subscribe('kalki:idle', fn),

  account: {
    get: () => ipcRenderer.invoke('kalki:account'),
    onChange: (fn: Listener<unknown>) => subscribe('kalki:account', fn),
    signIn: (provider?: string) => ipcRenderer.invoke('kalki:account:signIn', provider),
    cancel: () => ipcRenderer.invoke('kalki:account:cancel'),
    signOut: () => ipcRenderer.invoke('kalki:account:signOut'),
    sync: () => ipcRenderer.invoke('kalki:account:sync'),
    refresh: () => ipcRenderer.invoke('kalki:account:refresh'),
  },
  founders: {
    stats: () => ipcRenderer.invoke('kalki:founders:stats'),
  },
  sync: {
    get: () => ipcRenderer.invoke('kalki:sync:get'),
    now: () => ipcRenderer.invoke('kalki:sync:now'),
    onChange: (fn: Listener<unknown>) => subscribe('kalki:sync', fn),
  },
  authWindow: {
    close: () => ipcRenderer.send('kalki:auth:close'),
    minimize: () => ipcRenderer.send('kalki:auth:minimize'),
  },

  notch: {
    preview: (payload: { open: boolean; tab?: 'grid' | 'chat' }) => ipcRenderer.send('notch:preview', payload),
    resize: (payload: { width: number; height: number; expanded: boolean; closing?: boolean; focusable?: boolean }) =>
      ipcRenderer.send('notch:resize', payload),
    onCursorInside: (fn: Listener<boolean>) => subscribe('notch:cursorInside', fn),
    onPreview: (fn: Listener<{ open: boolean; tab?: 'grid' | 'chat' }>) => subscribe('notch:preview', fn),
    onBlur: (fn: Listener<void>) => subscribe('notch:blur', fn),
  },
  overlay: {
    rects: (rects: unknown) => ipcRenderer.send('overlay:rects', rects),
    lock: (on: boolean) => ipcRenderer.send('overlay:lock', on),
    focus: (want: boolean) => ipcRenderer.send('overlay:focus', want),
  },
  pet: {
    moveTo: (x: number, y: number) => ipcRenderer.send('pet:moveTo', x, y),
    startDrag: (offX: number, offY: number) => ipcRenderer.send('pet:startDrag', offX, offY),
    setHideTemp: (hide: boolean) => ipcRenderer.send('pet:setHideTemp', hide),
    position: () => ipcRenderer.invoke('pet:position'),
    foregroundRect: () => ipcRenderer.invoke('pet:foregroundRect'),
    savePosition: () => ipcRenderer.send('pet:savePosition'),
    menu: () => ipcRenderer.send('pet:menu'),
    onboarded: () => ipcRenderer.send('pet:onboarded'),
    dock: () => ipcRenderer.send('pet:dock'),
    undock: () => ipcRenderer.send('pet:undock'),
    pullOut: () => ipcRenderer.send('pet:pullOut'),
    cue: (payload: { pose?: string; text?: string; targetDip?: unknown }) => ipcRenderer.send('pet:cue', payload),
    onCarry: (fn: Listener<{ carrying: boolean; vx: number }>) => subscribe('pet:carry', fn),
    onUndocked: (fn: Listener<void>) => subscribe('pet:undocked', fn),
    onCue: (fn: Listener<{ pose?: string; text?: string; targetDip?: unknown }>) => subscribe('pet:cue', fn),
    rageTap: () => ipcRenderer.invoke('pet:rageTap'),
    rageStartPreview: () => ipcRenderer.invoke('pet:ragePreview'),
    rageCancel: (reason?: string) => ipcRenderer.invoke('pet:rageCancel', reason),
    rageStatus: () => ipcRenderer.invoke('pet:rageStatus'),
    rageResetCooldown: () => ipcRenderer.invoke('pet:rageResetCooldown'),
    onRageState: (fn: Listener<unknown>) => subscribe('pet:rageState', fn),
  },
  voice: {
    report: (state: unknown) => ipcRenderer.send('voice:report', state),
    toggle: () => ipcRenderer.send('voice:toggle'),
    say: (text: string) => ipcRenderer.send('voice:say', text),
    ask: (id: string, body: unknown) => ipcRenderer.invoke('kalki:voice:ask', id, body),
    stop: (id?: string) => ipcRenderer.invoke('kalki:voice:stop', id),
    speak: (text: string) => ipcRenderer.invoke('kalki:voice:speak', text),
    diag: () => ipcRenderer.invoke('kalki:voice:diag'),
    onToken: (fn: Listener<{ id: string; token: string }>) => subscribe('kalki:voice:token', fn),
    onState: (fn: Listener<unknown>) => subscribe('voice:state', fn),
    onSay: (fn: Listener<string>) => subscribe('voice:say', fn),
    onPttDown: (fn: Listener<void>) => subscribe('ptt:down', fn),
    onPttUp: (fn: Listener<void>) => subscribe('ptt:up', fn),
    onToggle: (fn: Listener<void>) => subscribe('voice:toggle', fn),
  },
  activeThread: {
    get: () => ipcRenderer.invoke('kalki:thread:getActive'),
    set: (id: string) => ipcRenderer.send('kalki:thread:setActive', id),
    onChange: (fn: Listener<string>) => subscribe('kalki:activeThread', fn),
  },
  clipboard: {
    read: () => ipcRenderer.invoke('kalki:clipboard:read'),
    write: (text: string) => ipcRenderer.invoke('kalki:clipboard:write', text),
  },
  shelf: {
    list: () => ipcRenderer.invoke('kalki:shelf:list'),
    // Dropped File objects don't carry a path in the page any more; the preload can ask for it.
    add: (files: File[]) => ipcRenderer.invoke('kalki:shelf:add', files.map((f) => webUtils.getPathForFile(f)).filter(Boolean)),
    remove: (path: string) => ipcRenderer.invoke('kalki:shelf:remove', path),
    clear: () => ipcRenderer.invoke('kalki:shelf:clear'),
    reveal: (path: string) => ipcRenderer.invoke('kalki:shelf:reveal', path),
    drag: (path: string) => ipcRenderer.send('kalki:shelf:drag', path),
  },
  clipHistory: {
    list: () => ipcRenderer.invoke('kalki:clipHistory:list'),
    copy: (id: string) => ipcRenderer.invoke('kalki:clipHistory:copy', id),
    clear: () => ipcRenderer.invoke('kalki:clipHistory:clear'),
    onChange: (fn: Listener<Array<{ id: string; text: string; at: number }>>) => subscribe('kalki:clipHistory', fn),
  },
  updates: {
    get: () => ipcRenderer.invoke('kalki:updates:get'),
    check: () => ipcRenderer.invoke('kalki:updates:check'),
    install: () => ipcRenderer.invoke('kalki:updates:install'),
    dismissWhatsNew: () => ipcRenderer.invoke('kalki:updates:dismissWhatsNew'),
    onChange: (fn: Listener<unknown>) => subscribe('kalki:updates', fn),
  },
  diagnostics: {
    get: () => ipcRenderer.invoke('kalki:diagnostics:get'),
    openFolder: () => ipcRenderer.invoke('kalki:diagnostics:openFolder'),
    clear: () => ipcRenderer.invoke('kalki:diagnostics:clear'),
  },
  guide: {
    getState: () => ipcRenderer.invoke('kalki:guide:getState'),
    start: (goal: string) => ipcRenderer.invoke('kalki:guide:start', goal),
    next: () => ipcRenderer.invoke('kalki:guide:next'),
    clickStep: () => ipcRenderer.invoke('kalki:guide:clickStep'),
    resume: () => ipcRenderer.invoke('kalki:guide:resume'),
    setAutoRun: (enabled: boolean) => ipcRenderer.invoke('kalki:guide:autoRun', enabled),
    stop: () => ipcRenderer.invoke('kalki:guide:stop'),
    onState: (fn: Listener<unknown>) => subscribe('guide:state', fn),
    getNumbersState: () => ipcRenderer.invoke('kalki:guide:numbersState'),
    showNumbers: () => ipcRenderer.invoke('kalki:guide:showNumbers'),
    hideNumbers: () => ipcRenderer.invoke('kalki:guide:hideNumbers'),
    clickNumber: (n: number) => ipcRenderer.invoke('kalki:guide:clickNumber', n),
    onNumbers: (fn: Listener<unknown>) => subscribe('numbers:state', fn),
  },
  live: {
    getState: () => ipcRenderer.invoke('kalki:live:getState'),
    start: (opts?: { modality?: 'AUDIO' | 'TEXT'; screen?: boolean; mic?: boolean }) =>
      ipcRenderer.invoke('kalki:live:start', opts),
    stop: () => ipcRenderer.invoke('kalki:live:stop'),
    bargeIn: () => ipcRenderer.invoke('kalki:live:bargeIn'),
    sendText: (text: string) => ipcRenderer.invoke('kalki:live:text', text),
    sendAudio: (b64: string) => ipcRenderer.send('kalki:live:audio', b64),
    sendScreen: (b64: string) => ipcRenderer.send('kalki:live:screen', b64),
    onState: (fn: Listener<unknown>) => subscribe('live:state', fn),
    onAudio: (fn: Listener<{ type: string; data?: string; generation?: number }>) => subscribe('live:audio', fn),
    onClear: (fn: Listener<{ type: string; generation?: number }>) => subscribe('live:clear', fn),
  },
  themes: {
    list: () => ipcRenderer.invoke('kalki:themes:list'),
    installFromSite: (id: string) => ipcRenderer.invoke('kalki:themes:installFromSite', id),
    importFile: () => ipcRenderer.invoke('kalki:themes:importFile'),
    importWallpaper: () => ipcRenderer.invoke('kalki:themes:importWallpaper'),
    remove: (id: string) => ipcRenderer.invoke('kalki:themes:remove', id),
    onChanged: (fn: Listener<unknown[]>) => subscribe('kalki:themes:changed', fn),
  },
  marketplace: {
    welcomeGift: (id: string, action: string) => ipcRenderer.invoke('kalki:marketplace:welcomeGift', id, action),
    catalog: () => ipcRenderer.invoke('kalki:marketplace:catalog'),
    owned: () => ipcRenderer.invoke('kalki:marketplace:owned'),
    sync: () => ipcRenderer.invoke('kalki:marketplace:sync'),
    installFromSite: (packId: string) => ipcRenderer.invoke('kalki:marketplace:installFromSite', packId),
  },
  bugs: {
    summary: () => ipcRenderer.invoke('kalki:bugs:summary'),
    submit: (payload: unknown) => ipcRenderer.invoke('kalki:bugs:submit', payload),
    captureScreen: () => ipcRenderer.invoke('kalki:bugs:captureScreen'),
  },
  review: {
    status: () => ipcRenderer.invoke('kalki:review:status'),
    open: () => ipcRenderer.invoke('kalki:review:open'),
    dismiss: () => ipcRenderer.invoke('kalki:review:dismiss'),
  },
  dialog: {
    pickFile: () => ipcRenderer.invoke('kalki:dialog:pickFile'),
  },
}

// Expose only the appropriate bridge. The main process independently checks the sender.
function pick<T extends object, K extends keyof T>(value: T, ...keys: K[]): Pick<T, K> {
  return Object.fromEntries(keys.map(key => [key, value[key]])) as Pick<T, K>
}

function windowBridge(role: string | undefined) {
  const base = { platform: kalki.platform, prefs: pick(kalki.prefs, 'get', 'onChange') }
  const account = pick(kalki.account, 'get', 'onChange')
  const overlay = pick(kalki.overlay, 'rects', 'lock')
  const guide = pick(kalki.guide, 'getState', 'onState')
  const companion = { ...base, account, overlay, ...pick(kalki, 'events', 'get', 'post'), tour: pick(kalki.tour, 'onStep') }
  switch (role) {
    case 'main': return kalki
    case 'auth': return { ...base, ...pick(kalki, 'authWindow', 'founders'), account: { ...account, ...pick(kalki.account, 'signIn', 'cancel') } }
    case 'pointer': return { ...base, overlay: pick(overlay, 'rects'), guide: { ...guide, ...pick(kalki.guide, 'getNumbersState', 'onNumbers') } }
    case 'glitch': return { ...base, overlay: pick(overlay, 'rects'), pet: pick(kalki.pet, 'onRageState', 'rageStatus', 'rageCancel') }
    case 'pet': return {
      ...companion, guide, onIdle: kalki.onIdle, voice: pick(kalki.voice, 'report', 'toggle', 'onState', 'speak'),
      pet: pick(kalki.pet, 'dock', 'undock', 'moveTo', 'position', 'savePosition', 'startDrag', 'setHideTemp',
        'foregroundRect', 'onboarded', 'menu', 'onCarry', 'onUndocked', 'onCue', 'rageTap', 'onRageState'),
    }
    case 'notch': return {
      ...companion, ...pick(kalki, 'sidecar', 'sidecarRestart', 'onSidecar', 'openExternal', 'onAppScene',
        'showMain', 'shelf', 'clipHistory', 'overlay'),
      prefs: pick(kalki.prefs, 'get', 'onChange', 'set'), account: { ...account, refresh: kalki.account.refresh },
      clipboard: pick(kalki.clipboard, 'read'), activeThread: pick(kalki.activeThread, 'get', 'onChange'),
      themes: pick(kalki.themes, 'list', 'onChanged'), sync: pick(kalki.sync, 'now'),
      notch: pick(kalki.notch, 'resize', 'onCursorInside', 'onPreview', 'onBlur'), pet: pick(kalki.pet, 'pullOut'),
      guide: { ...guide, ...pick(kalki.guide, 'clickStep', 'resume', 'setAutoRun', 'next', 'stop') },
      live: pick(kalki.live, 'getState', 'onState', 'bargeIn', 'stop', 'sendText'),
      voice: pick(kalki.voice, 'report', 'toggle', 'ask', 'stop', 'speak', 'diag', 'onToken', 'onState', 'onSay',
        'onPttDown', 'onPttUp', 'onToggle'),
    }
    default: return {}
  }
}

const role = process.argv.find(arg => arg.startsWith('--kalki-window='))?.split('=')[1]
contextBridge.exposeInMainWorld('kalki', windowBridge(role))

export type KalkiBridge = typeof kalki
