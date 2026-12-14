/**
 * Custom hooks managing clipboard history, drag-and-drop file shelf,
 * quick system controls, and per-app media scroll volume for NotchWindow.
 */
import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { kalki, type ClipEntry, type ShelfItem } from '@/lib/bridge'
import type { NowPlaying, QuickSys } from './NotchPrimitives'

export function useNotchClipsAndShelf(open: boolean, setOpen: (open: boolean) => void) {
  const [clipText, setClipText] = useState('')
  const [clips, setClips] = useState<ClipEntry[]>([])
  const [copiedId, setCopiedId] = useState('')
  const [shelf, setShelf] = useState<ShelfItem[]>([])
  const [fileDrag, setFileDrag] = useState(false)

  useEffect(() => {
    const api = kalki().clipHistory
    if (!api) return
    void api.list().then(setClips).catch(() => undefined)
    return api.onChange(setClips)
  }, [])

  useEffect(() => {
    if (!open) return
    void kalki().clipboard?.read().then((txt) => setClipText(String(txt || '').trim())).catch(() => undefined)
  }, [open])

  const copyClip = (id: string) => {
    void kalki().clipHistory?.copy(id).then((ok) => {
      if (!ok) return
      setCopiedId(id)
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? '' : cur)), 1200)
    })
  }

  useEffect(() => {
    void kalki().shelf?.list().then(setShelf).catch(() => undefined)
  }, [open])

  useEffect(() => {
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
    let depth = 0
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setFileDrag(true)
      setOpen(true)
    }
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) setFileDrag(false)
    }
    const onOver = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault() }
    const onDrop = (e: DragEvent) => { e.preventDefault(); depth = 0; setFileDrag(false) }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('dragover', onOver)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('drop', onDrop)
    }
  }, [setOpen])

  const dropOnShelf = (e: React.DragEvent) => {
    e.preventDefault()
    setFileDrag(false)
    const files = Array.from(e.dataTransfer.files ?? [])
    if (files.length) void kalki().shelf?.add(files).then(setShelf).catch(() => undefined)
  }

  return { clipText, clips, copiedId, copyClip, shelf, setShelf, fileDrag, dropOnShelf }
}

export function useNotchQuickSystem(isMusicPlaying: boolean, media: NowPlaying | null) {
  const [sys, setSys] = useState<QuickSys | null>(null)
  const [sysBusy, setSysBusy] = useState('')
  const [appVol, setAppVol] = useState<{ text: string; until: number } | null>(null)
  const wheelSteps = useRef(0)
  const wheelTimer = useRef<number | null>(null)

  const loadSys = () => {
    void kalki().get<QuickSys>('/api/system/capabilities').then((r) => { if (r.ok && r.data) setSys(r.data) }).catch(() => undefined)
  }

  const sysAction = async (key: string, path: string, body: Record<string, unknown>) => {
    if (sysBusy) return
    setSysBusy(key)
    try { await kalki().post(path, body) } catch { /* the reload shows the real state */ }
    setSysBusy('')
    loadSys()
  }

  const onMusicWheel = (e: React.WheelEvent) => {
    if (!isMusicPlaying || e.deltaY === 0) return
    wheelSteps.current += e.deltaY < 0 ? 4 : -4
    if (wheelTimer.current) return
    wheelTimer.current = window.setTimeout(() => {
      const step = Math.max(-40, Math.min(40, wheelSteps.current))
      wheelSteps.current = 0
      wheelTimer.current = null
      void kalki().post<{ ok?: boolean; app?: string; volume?: number; error?: string }>('/api/media/app_volume', { step }).then((r) => {
        const d = r.data
        const text = r.ok && d?.ok ? `${media?.source || d.app || 'Volume'} · ${d.volume}%` : (d?.error || "Couldn't change the volume")
        setAppVol({ text, until: Date.now() + 1400 })
      })
    }, 120)
  }

  useEffect(() => () => { if (wheelTimer.current) window.clearTimeout(wheelTimer.current) }, [])
  useEffect(() => {
    if (!appVol) return
    const t = window.setTimeout(() => setAppVol(null), Math.max(0, appVol.until - Date.now()))
    return () => window.clearTimeout(t)
  }, [appVol])

  return { sys, sysBusy, loadSys, sysAction, appVol, onMusicWheel }
}
