/**
 * Clipboard history for the notch: the last 10 copied texts, in memory only, never saved.
 *
 * Windows has no clipboard-change event in Electron, so this reads the clipboard's sequence
 * number (one cheap Win32 call) once a second and reads the text only when it changed.
 * Copies a password manager marks as private are skipped, and the whole feature follows the
 * clipboardHistory pref.
 */
import { clipboard } from 'electron'
import { createRequire } from 'node:module'

import { pushClip, type ClipEntry } from './clipLogic'

export type { ClipEntry }

/** Formats password managers and Windows set to say "don't record this copy". */
const PRIVATE_FORMATS = ['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore', 'CanIncludeInClipboardHistory']

let entries: ClipEntry[] = []
let timer: NodeJS.Timeout | null = null
let lastSeq = -1
let lastText = ''
let seqFn: (() => number) | null | undefined

function sequenceNumber(): number | null {
  if (seqFn === undefined) {
    seqFn = null
    if (process.platform === 'win32') {
      try {
        const koffi = createRequire(__filename)('koffi')
        seqFn = koffi.load('user32.dll').func('uint32 __stdcall GetClipboardSequenceNumber()') as () => number
      } catch {
        seqFn = null
      }
    }
  }
  return seqFn ? seqFn() : null
}

async function isPrivateCopy(): Promise<boolean> {
  for (const fmt of PRIVATE_FORMATS) {
    try {
      if (await clipboard.has(fmt)) return true
    } catch { /* unknown format name: not set */ }
  }
  return false
}

async function readClipText(): Promise<string> {
  try { return String((await clipboard.readText()) ?? '') } catch { return '' }
}

let checking = false

async function check(onChange: () => void): Promise<void> {
  if (checking) return
  const seq = sequenceNumber()
  if (seq !== null) {
    if (seq === lastSeq) return
    lastSeq = seq
  }
  checking = true
  try {
    const text = await readClipText()
    if (text === lastText) return
    lastText = text
    if (!text.trim() || (await isPrivateCopy()) || !timer) return
    entries = pushClip(entries, text)
    onChange()
  } finally {
    checking = false
  }
}

export function startClipHistory(onChange: () => void): void {
  if (timer) return
  lastSeq = sequenceNumber() ?? -1
  // Whatever was already copied before KALKI started isn't recorded.
  void readClipText().then((t) => { lastText = t })
  // Without the sequence number every tick reads the text, so check less often.
  timer = setInterval(() => void check(onChange), sequenceNumber() === null ? 2000 : 1000)
}

export function stopClipHistory(): void {
  if (timer) clearInterval(timer)
  timer = null
  entries = []
}

export function clipHistory(): ClipEntry[] {
  return entries
}

export async function copyClip(id: unknown): Promise<boolean> {
  const hit = entries.find((e) => e.id === id)
  if (!hit) return false
  await clipboard.writeText(hit.text)
  lastText = hit.text // don't record our own write as a new copy
  entries = pushClip(entries, hit.text)
  return true
}

export function clearClipHistory(): void {
  entries = []
}
