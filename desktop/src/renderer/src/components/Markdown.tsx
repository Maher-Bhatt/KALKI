/**
 * A small Markdown renderer for answers: paragraphs, headings, lists, code blocks,
 * inline code, bold, italics and links. Builds React elements, never HTML strings.
 */
import { Fragment, useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { kalki } from '@/lib/bridge'

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false)

  const copyCode = async () => {
    try {
      const ok = await kalki().clipboard?.write(code)
      if (!ok) await navigator.clipboard?.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* Clipboard permission unavailable */
    }
  }

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-line bg-inset">
      <div className="flex items-center justify-between border-b border-ls bg-panel px-3 py-1.5">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">{lang || 'code'}</span>
        <button
          type="button"
          onClick={() => void copyCode()}
          aria-label="Copy code block"
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10.5px] text-mut transition hover:bg-raised hover:text-text"
        >
          {copied ? <><Check size={11} className="text-ok" /> Copied</> : <><Copy size={11} /> Copy</>}
        </button>
      </div>
      <pre className="scroll-quiet m-0 overflow-x-auto p-3 font-mono text-[12.5px] leading-5 text-t2">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g
  let last = 0
  let i = 0
  for (const match of text.matchAll(pattern)) {
    const token = match[0]
    const at = match.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const k = `${key}-${i++}`
    if (token.startsWith('`')) out.push(<code key={k} className="rounded bg-overlay px-1 py-px font-mono text-[12.5px] text-fil">{token.slice(1, -1)}</code>)
    else if (token.startsWith('**')) out.push(<strong key={k} className="font-semibold text-text">{token.slice(2, -2)}</strong>)
    else if (token.startsWith('*')) out.push(<em key={k}>{token.slice(1, -1)}</em>)
    else {
      const [, label, href] = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/) ?? []
      out.push(<a key={k} href={href} target="_blank" rel="noreferrer" className="text-fil underline decoration-lst underline-offset-2 hover:decoration-fil">{label}</a>)
    }
    last = at + token.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  let i = 0
  let n = 0
  while (i < lines.length) {
    const line = lines[i]
    const key = `b${n++}`
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim()
      const code: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++])
      i++
      blocks.push(<CodeBlock key={key} lang={lang} code={code.join('\n')} />)
      continue
    }
    const heading = line.match(/^(#{1,3})\s+(.*)$/)
    if (heading) {
      blocks.push(<p key={key} className="mt-4 mb-1 font-display text-[15px] font-semibold text-text">{inline(heading[2], key)}</p>)
      i++
      continue
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line)
      const items: ReactNode[] = []
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        items.push(<li key={`${key}-${items.length}`}>{inline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''), `${key}-${items.length}`)}</li>)
        i++
      }
      blocks.push(ordered
        ? <ol key={key} className="my-2 list-decimal space-y-1 pl-5">{items}</ol>
        : <ul key={key} className="my-2 list-disc space-y-1 pl-5 marker:text-lst">{items}</ul>)
      continue
    }
    if (!line.trim()) { i++; continue }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !lines[i].startsWith('```') && !/^(#{1,3})\s/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
      para.push(lines[i++])
    }
    blocks.push(<p key={key} className="my-2">{para.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{inline(p, `${key}-${j}`)}</Fragment>)}</p>)
  }
  return <>{blocks}</>
}
