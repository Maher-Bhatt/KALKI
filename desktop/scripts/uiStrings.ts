import { parse } from '@babel/parser'
import { traverseFast, type Node } from '@babel/types'

// Only compile authored display literals. Values, identifiers, transcripts,
// account names and other runtime content never enter the translator.
const captions = new Set(['title', 'aria-label', 'placeholder', 'label', 'hint', 'alt', 'description', 'subtitle', 'emptyText', 'tooltip'])

export function uiStrings(code: string, id: string, collect?: (key: string) => void): string {
  const tree = parse(code, { sourceType: 'module', sourceFilename: id, plugins: ['typescript', 'jsx'] })
  const edits: [number, number, string][] = []
  function literal(node: Node, value: string, wrap: boolean) {
    const key = value.trim()
    if (!/[a-zA-Z]{2}/.test(key) || /https?:/.test(key)) return
    collect?.(key)
    const call = '__kalkiText(' + JSON.stringify(value) + ')'
    edits.push([node.start!, node.end!, wrap ? '{' + call + '}' : call])
  }
  function expression(node: Node) {
    if (node.type === 'StringLiteral') literal(node, node.value, false)
    else if (node.type === 'ConditionalExpression') {
      expression(node.consequent)
      expression(node.alternate)
    } else if (node.type === 'LogicalExpression') expression(node.right)
  }
  traverseFast(tree, (node) => {
    if (node.type === 'JSXText') {
      const lines = node.value.split(/\r?\n/)
      literal(node, lines.map((s,i) => (i ? s.trimStart() : s)).map((s,i) => i === lines.length - 1 ? s : s.trimEnd()).filter(Boolean).join(' '), true)
    } else if (node.type === 'JSXAttribute' && captions.has(String(node.name.name))) {
      if (node.value?.type === 'StringLiteral') literal(node.value, node.value.value, true)
      if (node.value?.type === 'JSXExpressionContainer') expression(node.value.expression)
    } else if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
      for (const child of node.children) if (child.type === 'JSXExpressionContainer') expression(child.expression)
    } else if (collect && node.type === 'ObjectProperty' && node.key.type === 'Identifier' && captions.has(node.key.name) && node.value.type === 'StringLiteral') {
      collect(node.value.value)
    }
  })
  if (!edits.length || collect) return code
  let end = code.length
  const parts: string[] = []
  for (const [start, stop, replacement] of edits.sort((a,b) => b[0] - a[0])) {
    parts.push(code.slice(stop, end), replacement)
    end = start
  }
  return "import { uiText as __kalkiText } from '@/lib/uiText'\n" + code.slice(0,end) + parts.reverse().join('')
}
