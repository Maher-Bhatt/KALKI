/**
 * The only door between the page and the system. Everything here is typed, narrow and
 * goes through checks in the main process.
 */
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

type Listener<T> = (value: T) => void

function subscribe<T>(channel: string, fn: Listener<T>): () => void {
  const handler = (_event: IpcRendererEvent, value: T): void => fn(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const kalki = {
  sidecar: () => ipcRenderer.invoke('kalki:sidecar'),
  onSidecar: (fn: Listener<unknown>) => subscribe('kalki:sidecar', fn),
  get: (path: string) => ipcRenderer.invoke('kalki:request', 'GET', path),
  post: (path: string, body?: unknown) => ipcRenderer.invoke('kalki:request', 'POST', path, body),
  chat: {
    start: (id: string, body: unknown) => ipcRenderer.invoke('kalki:chat:start', id, body),
    stop: (id: string) => ipcRenderer.invoke('kalki:chat:stop', id),
    onFrame: (fn: Listener<unknown>) => subscribe('kalki:chat:frame', fn),
    onEnd: (fn: Listener<unknown>) => subscribe('kalki:chat:end', fn),
  },
  openClassic: (route?: string) => ipcRenderer.invoke('kalki:openClassic', route ?? ''),
  platform: process.platform,
}

contextBridge.exposeInMainWorld('kalki', kalki)

export type KalkiBridge = typeof kalki
