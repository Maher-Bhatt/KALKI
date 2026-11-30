/**
 * KALKI desktop: one main window, a tray, and a bridge to KALKI's local service.
 */
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, shell, Tray } from 'electron'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Sidecar, type SidecarState } from './sidecar'

const isWin = process.platform === 'win32'
const sidecar = new Sidecar()
let mainWindow: BrowserWindow | null = null
let classicWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
const chats = new Map<string, AbortController>()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => showMain())
  app.whenReady().then(boot)
}

function iconPath(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? '', 'kalki_icon.ico'),
    resolve(app.getAppPath(), '..', 'assets', 'kalki_icon.ico'),
  ]
  return candidates.find((p) => existsSync(p))
}

/** Windows 11 build 22000+ has the acrylic backdrop. Older Windows gets a solid window. */
function supportsAcrylic(): boolean {
  if (!isWin) return false
  const build = Number(process.getSystemVersion().split('.')[2] || 0)
  return build >= 22000
}

function createMainWindow(): BrowserWindow {
  const acrylic = supportsAcrylic()
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 960,
    minHeight: 680,
    show: false,
    title: 'KALKI',
    icon: iconPath(),
    backgroundColor: acrylic ? '#00000000' : '#0e0e0d',
    ...(acrylic ? { backgroundMaterial: 'acrylic' as const } : {}),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#c3bbaf', height: 36 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  })
  win.once('ready-to-show', () => win.show())
  lockDown(win)
  win.on('close', (event) => {
    // Closing the window keeps KALKI in the tray. Quit from the tray menu.
    if (!quitting && tray) {
      event.preventDefault()
      win.hide()
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
  return win
}

/** No popups, no navigating away, and only http(s) links open, in the user's browser. */
function lockDown(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    const allowed = process.env.ELECTRON_RENDERER_URL && url.startsWith(process.env.ELECTRON_RENDERER_URL)
    if (!allowed) event.preventDefault()
  })
}

function showMain(): void {
  if (!mainWindow) mainWindow = createMainWindow()
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

/** The current KALKI interface, for everything the new one doesn't have yet. */
function openClassic(route = ''): void {
  if (sidecar.state.phase !== 'ready') return
  if (classicWindow && !classicWindow.isDestroyed()) {
    classicWindow.show()
    classicWindow.focus()
    return
  }
  classicWindow = new BrowserWindow({
    width: 1240, height: 800, minWidth: 960, minHeight: 680, title: 'KALKI (classic)', icon: iconPath(),
    backgroundColor: '#0e0e0d', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  classicWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  classicWindow.loadURL(`${sidecar.baseUrl}/${route ? `#/${route}` : ''}`)
  classicWindow.on('closed', () => { classicWindow = null })
}

function createTray(): void {
  const icon = iconPath()
  tray = new Tray(icon ? nativeImage.createFromPath(icon) : nativeImage.createEmpty())
  tray.setToolTip('KALKI')
  const menu = Menu.buildFromTemplate([
    { label: 'Open KALKI', click: showMain },
    { label: 'Open classic KALKI', click: () => openClassic() },
    { type: 'separator' },
    { label: 'Quit KALKI', click: () => { quitting = true; app.quit() } },
  ])
  tray.setContextMenu(menu)
  tray.on('click', showMain)
}

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

/** Only KALKI's own API, and only GET and POST. The renderer can't reach anything else. */
function safePath(path: unknown): string | null {
  if (typeof path !== 'string' || !/^\/api\/[A-Za-z0-9_\-/]+(\?[A-Za-z0-9_=&\-.]*)?$/.test(path)) return null
  return path
}

function registerIpc(): void {
  ipcMain.handle('kalki:sidecar', () => sidecar.state)
  ipcMain.handle('kalki:request', async (_event, method: unknown, path: unknown, body: unknown) => {
    const clean = safePath(path)
    if (!clean || (method !== 'GET' && method !== 'POST')) return { ok: false, status: 400, data: { error: 'bad request' } }
    return sidecar.request(method, clean, body)
  })

  ipcMain.handle('kalki:chat:start', (event, id: unknown, body: unknown) => {
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || chats.has(id)) return false
    const controller = new AbortController()
    chats.set(id, controller)
    const sender = event.sender
    sidecar.stream(body, (payload) => {
      if (!sender.isDestroyed()) sender.send('kalki:chat:frame', { id, payload })
    }, controller.signal)
      .then(() => { if (!sender.isDestroyed()) sender.send('kalki:chat:end', { id }) })
      .catch((error: Error) => {
        if (sender.isDestroyed()) return
        sender.send('kalki:chat:end', controller.signal.aborted ? { id, stopped: true } : { id, error: error.message })
      })
      .finally(() => chats.delete(id))
    return true
  })

  ipcMain.handle('kalki:chat:stop', async (_event, id: unknown) => {
    const controller = typeof id === 'string' ? chats.get(id) : undefined
    controller?.abort()
    // Stopping the words without stopping the voice would be wrong.
    await sidecar.request('POST', '/api/stop', {})
    return true
  })

  ipcMain.handle('kalki:openClassic', (_event, route: unknown) => {
    openClassic(typeof route === 'string' && /^[a-z-]{0,32}$/.test(route) ? route : '')
    return true
  })

  ipcMain.handle('kalki:theme', () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light'))
}

async function boot(): Promise<void> {
  app.setAppUserModelId('ai.kalki.desktop')
  registerIpc()
  sidecar.onChange((state: SidecarState) => {
    console.info(`[kalki] service ${state.phase} on port ${state.port}${state.owned ? ' (started by this app)' : ''}${state.detail ? `: ${state.detail}` : ''}`)
    broadcast('kalki:sidecar', state)
  })
  createTray()
  showMain()
  await sidecar.start()
}

app.on('before-quit', () => {
  quitting = true
  for (const controller of chats.values()) controller.abort()
  sidecar.stop()
})

app.on('window-all-closed', () => {
  // The tray keeps KALKI running; quitting is explicit.
  if (!tray) app.quit()
})
