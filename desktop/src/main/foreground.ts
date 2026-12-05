/**
 * The window in front: its process path and title, read with four cheap Win32 calls.
 * Used only to pick a notch scene (appScene.ts); nothing is stored or sent anywhere.
 */
import { createRequire } from 'node:module'

const _require = createRequire(import.meta.url)

interface Api {
  GetForegroundWindow(): unknown
  GetWindowThreadProcessId(hwnd: unknown, pid: number[]): number
  GetWindowTextW(hwnd: unknown, buf: Uint16Array, max: number): number
  OpenProcess(access: number, inherit: number, pid: number): unknown
  QueryFullProcessImageNameW(h: unknown, flags: number, buf: Uint16Array, size: number[]): number
  CloseHandle(h: unknown): number
}

let api: Api | null | undefined
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000

function load(): Api | null {
  if (api !== undefined) return api
  api = null
  if (process.platform !== 'win32') return api
  try {
    const koffi = _require('koffi')
    const user32 = koffi.load('user32.dll')
    const kernel32 = koffi.load('kernel32.dll')
    api = {
      GetForegroundWindow: user32.func('void * __stdcall GetForegroundWindow()'),
      GetWindowThreadProcessId: user32.func('uint32 __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32 *pid)'),
      GetWindowTextW: user32.func('int __stdcall GetWindowTextW(void *hwnd, _Out_ uint16 *buf, int max)'),
      OpenProcess: kernel32.func('void * __stdcall OpenProcess(uint32 access, int inherit, uint32 pid)'),
      QueryFullProcessImageNameW: kernel32.func('int __stdcall QueryFullProcessImageNameW(void *h, uint32 flags, _Out_ uint16 *buf, _Inout_ uint32 *size)'),
      CloseHandle: kernel32.func('int __stdcall CloseHandle(void *h)'),
    } as Api
  } catch (err) {
    console.warn('[kalki] foreground app detection unavailable:', err)
  }
  return api
}

const decode = (buf: Uint16Array, len: number): string => String.fromCharCode(...buf.subarray(0, Math.max(0, Math.min(len, buf.length))))

let lastPid = 0
let lastExe = ''

export interface Foreground { exe: string; title: string; pid: number }

export function foregroundApp(): Foreground | null {
  const a = load()
  if (!a) return null
  try {
    const hwnd = a.GetForegroundWindow()
    if (!hwnd) return null
    const pidOut = [0]
    a.GetWindowThreadProcessId(hwnd, pidOut)
    const pid = pidOut[0]
    if (!pid) return null
    const titleBuf = new Uint16Array(256)
    const title = decode(titleBuf, a.GetWindowTextW(hwnd, titleBuf, titleBuf.length))
    if (pid !== lastPid || !lastExe) {
      lastPid = pid
      lastExe = ''
      const h = a.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid)
      if (h) {
        try {
          const buf = new Uint16Array(520)
          const size = [buf.length]
          if (a.QueryFullProcessImageNameW(h, 0, buf, size)) lastExe = decode(buf, size[0])
        } finally {
          a.CloseHandle(h)
        }
      }
    }
    return lastExe ? { exe: lastExe, title, pid } : null
  } catch {
    return null
  }
}
