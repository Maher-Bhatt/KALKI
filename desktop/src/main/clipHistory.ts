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

// Invalidate in-flight clipboard work on sign-out, disable and explicit Clear.
let revision = 0
let checking = false

async function check(onChange: () => void): Promise<void> {
  if (checking) return
  const seq = sequenceNumber()
  if (seq !== null) {
    if (seq === lastSeq) return
    lastSeq = seq
  }
  const id = revision
  checking = true
  try {
    const text = await readClipText()
    if (id !== revision || text === lastText) return
    lastText = text
    if (!text.trim() || (await isPrivateCopy()) || id !== revision || !timer) return
    entries = pushClip(entries, text)
    onChange()
  } finally {
    if (id === revision) checking = false
  }
}

export function startClipHistory(onChange: () => void): void {
  if (timer) return
  lastSeq = sequenceNumber() ?? -1
  // Whatever was already copied before KALKI started isn't recorded.
  const id = revision
  void readClipText().then((t) => { if (id === revision) lastText = t })
  // Without the sequence number every tick reads the text, so check less often.
  timer = setInterval(() => void check(onChange), sequenceNumber() === null ? 2000 : 1000)
}

export function stopClipHistory(): void {
  if (timer) clearInterval(timer)
  timer = null
  lastText = ''
  clearClipHistory()
}

export function clipHistory(): ClipEntry[] {
  return entries
}

export async function copyClip(id: unknown): Promise<boolean> {
  const hit = entries.find((e) => e.id === id)
  if (!hit) return false
  const beforeCopy = revision
  await clipboard.writeText(hit.text)
  if (beforeCopy !== revision) return false
  lastText = hit.text // don't record our own write as a new copy
  entries = pushClip(entries, hit.text)
  return true
}

export function clearClipHistory(): void {
  ++revision
  checking = false
  entries = []
}
