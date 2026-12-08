import {
  type ManagedSvgDocument,
  type ManagedSvgElement,
  type ManagedSvgNode,
} from '../../../component-system/managedSvg'
import { parseManagedSvgSourceWithCompatibility } from '../../../component-system/managedSvgImportCompatibility'
import { hslToHex, parseCssColorToRgb, rgbToHsl } from '../../../component-system/managedSvgTheme'
import type { SvgVisualLayer } from '../../../component-system/visual'

function escapeAttr(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function escapeText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function formatManagedSvgDocument(document: ManagedSvgDocument, indent = '  '): string {
  function serializeNode(node: ManagedSvgNode, depth: number, isRoot: boolean): string {
    const spaces = indent.repeat(depth)
    if (node.kind === 'text') {
      const text = node.text.trim()
      return text ? `${spaces}${escapeText(text)}` : ''
    }

    const attrs: string[] = []
    if (isRoot) {
      attrs.push('xmlns="http://www.w3.org/2000/svg"')
    }
    for (const attr of node.attributes) {
      attrs.push(`${attr.name}="${escapeAttr(attr.value)}"`)
    }

    const attrStr = attrs.length > 0 ? ' ' + attrs.join(' ') : ''

    if (node.children.length === 0) {
      return `${spaces}<${node.tagName}${attrStr} />`
    }

    if (node.children.length === 1 && node.children[0].kind === 'text') {
      const text = escapeText(node.children[0].text.trim())
      return `${spaces}<${node.tagName}${attrStr}>${text}</${node.tagName}>`
    }

    const childLines = node.children
      .map((child) => serializeNode(child, depth + 1, false))
      .filter((line) => line.trim().length > 0)
      .join('\n')

    return `${spaces}<${node.tagName}${attrStr}>\n${childLines}\n${spaces}</${node.tagName}>`
  }

  return serializeNode(document.root, 0, true)
}

// Serialized SVG text cannot carry authorRef metadata (assetRef bytes must
// stay authorRef-free), so the editor tracks aliases by canonical tagId and
// merges them back into the parsed document on save.
export function extractAuthorRefByTagId(layer: SvgVisualLayer): Map<string, string> {
  const result = new Map<string, string>()
  const visit = (node: ManagedSvgNode) => {
    if (node.kind === 'text') return
    if (node.authorRef) result.set(node.tagId, node.authorRef)
    for (const child of node.children) visit(child)
  }
  if (layer.document) visit(layer.document.root)
  return result
}

export function applyAuthorRefsToDocument(
  document: ManagedSvgDocument,
  authorRefByTagId: ReadonlyMap<string, string>,
): ManagedSvgDocument {
  if (authorRefByTagId.size === 0) return document
  const visit = (node: ManagedSvgNode): ManagedSvgNode => {
    if (node.kind === 'text') return node
    const authorRef = authorRefByTagId.get(node.tagId)
    const tagged = authorRef ? { ...node, authorRef } : node
    if (node.children.length === 0) return tagged
    return { ...tagged, children: node.children.map(visit) }
  }
  return { ...document, root: visit(document.root) as ManagedSvgElement }
}

export function extractSvgCodeFromLayer(layer: SvgVisualLayer): string {
  if (layer.document) {
    try {
      return formatManagedSvgDocument(layer.document)
    } catch {
      // Fallback below
    }
  }

  if (layer.assetRef && layer.assetRef.startsWith('data:image/svg+xml')) {
    try {
      const commaIndex = layer.assetRef.indexOf(',')
      if (commaIndex !== -1) {
        const payload = layer.assetRef.slice(commaIndex + 1)
        const decoded = decodeURIComponent(payload)
        const parsed = parseManagedSvgSourceWithCompatibility(decoded)
        return formatManagedSvgDocument(parsed.document)
      }
    } catch {
      // Fallback below
    }
  }

  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n  <rect width="100" height="100" rx="8" fill="#1769aa" />\n</svg>'
}

export function countElements(node: ManagedSvgNode): number {
  if (node.kind === 'text') return 0
  let count = 1
  for (const child of node.children) {
    count += countElements(child)
  }
  return count
}

export type SvgTagInfo = {
  name: string
  type: 'id' | 'class'
  tagName: string
  count: number
  tagId?: string
  classes?: string[]
  description?: string
}

export function findNodeByTagId(node: ManagedSvgNode, tagId: string): ManagedSvgElement | null {
  if (node.kind === 'text') return null
  if (node.tagId === tagId) return node
  for (const child of node.children) {
    const found = findNodeByTagId(child, tagId)
    if (found) return found
  }
  return null
}

export function extractSvgTagsFromDocument(document: ManagedSvgDocument): SvgTagInfo[] {
  const idMap = new Map<
    string,
    { tagName: string; tagId: string; classes: string[]; description?: string }
  >()
  const classMap = new Map<
    string,
    { tagName: string; tagId: string; count: number; description?: string }
  >()

  function visit(node: ManagedSvgNode, isRoot: boolean) {
    if (node.kind === 'text') return

    const idAttr = node.attributes.find((a) => a.name === 'id')?.value || node.authorRef
    const classAttr = node.attributes.find((a) => a.name === 'class')?.value
    const descAttr =
      node.attributes.find((a) => a.name === 'description' || a.name === 'data-description')?.value ||
      undefined
    const classes = classAttr ? classAttr.trim().split(/\s+/).filter(Boolean) : []

    if (idAttr) {
      idMap.set(idAttr, {
        tagName: node.tagName,
        tagId: node.tagId,
        classes,
        description: descAttr,
      })
    }

    if (!isRoot && classAttr) {
      for (const cls of classes) {
        if (!classMap.has(cls)) {
          classMap.set(cls, {
            tagName: node.tagName,
            tagId: node.tagId,
            count: 1,
            description: descAttr,
          })
        } else {
          const entry = classMap.get(cls)!
          entry.count++
          if (!entry.description && descAttr) {
            entry.description = descAttr
          }
        }
      }
    }

    for (const child of node.children) {
      visit(child, false)
    }
  }

  visit(document.root, true)

  const tags: SvgTagInfo[] = []
  for (const [name, info] of idMap.entries()) {
    tags.push({
      name,
      type: 'id',
      tagName: info.tagName,
      count: 1,
      tagId: info.tagId,
      classes: info.classes,
      description: info.description,
    })
  }
  for (const [name, info] of classMap.entries()) {
    tags.push({
      name,
      type: 'class',
      tagName: info.tagName,
      count: info.count,
      tagId: info.tagId,
      description: info.description,
    })
  }

  return tags.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'id' ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

export type SvgCodeLocation = {
  tagId: string
  tagName: string
  startLine: number
  endLine: number
  startIndex: number
  endIndex: number
}

export function locateSvgElementInCode(
  code: string,
  targetTagId: string,
  document: ManagedSvgDocument,
): SvgCodeLocation | null {
  if (!code || !targetTagId || !document?.root) return null

  // 1. Flatten all elements from document in depth-first pre-order traversal
  const astElements: ManagedSvgElement[] = []
  function traverse(node: ManagedSvgNode) {
    if (node.kind === 'text') return
    astElements.push(node)
    for (const child of node.children) {
      traverse(child)
    }
  }
  traverse(document.root)

  const targetIndex = astElements.findIndex((el) => el.tagId === targetTagId)
  if (targetIndex === -1) return null
  const targetAstNode = astElements[targetIndex]

  // 2. Scan XML tags in `code` in depth-first pre-order
  const ranges: { elementIndex: number; tagName: string; startIndex: number; endIndex: number }[] = []
  let elementCounter = 0
  const stack: { elementIndex: number; tagName: string; startIndex: number }[] = []

  let i = 0
  while (i < code.length) {
    if (code.startsWith('<!--', i)) {
      const end = code.indexOf('-->', i + 4)
      i = end === -1 ? code.length : end + 3
      continue
    }
    if (code.startsWith('<![CDATA[', i)) {
      const end = code.indexOf(']]>', i + 9)
      i = end === -1 ? code.length : end + 3
      continue
    }
    if (code.startsWith('<?', i)) {
      const end = code.indexOf('?>', i + 2)
      i = end === -1 ? code.length : end + 2
      continue
    }
    if (code.startsWith('<!', i)) {
      const end = code.indexOf('>', i + 2)
      i = end === -1 ? code.length : end + 1
      continue
    }

    if (code.startsWith('</', i)) {
      const closeMatch = code.slice(i).match(/^<\/([a-zA-Z0-9:-]+)\s*>/)
      if (closeMatch) {
        const closingTagEnd = i + closeMatch[0].length
        const closingTagName = closeMatch[1].toLowerCase()
        let foundIdx = -1
        for (let s = stack.length - 1; s >= 0; s--) {
          if (stack[s].tagName.toLowerCase() === closingTagName) {
            foundIdx = s
            break
          }
        }
        if (foundIdx !== -1) {
          const openTag = stack[foundIdx]
          ranges.push({
            elementIndex: openTag.elementIndex,
            tagName: openTag.tagName,
            startIndex: openTag.startIndex,
            endIndex: closingTagEnd,
          })
          stack.splice(foundIdx, 1)
        }
        i = closingTagEnd
        continue
      }
    }

    if (code[i] === '<') {
      const openMatch = code.slice(i).match(/^<([a-zA-Z][a-zA-Z0-9:-]*)/)
      if (openMatch) {
        const tagName = openMatch[1]
        const tagStartIndex = i
        let j = i + openMatch[0].length
        let inQuote: '"' | "'" | null = null
        let isSelfClosing = false
        while (j < code.length) {
          const ch = code[j]
          if (inQuote) {
            if (ch === inQuote) {
              inQuote = null
            }
          } else {
            if (ch === '"' || ch === "'") {
              inQuote = ch
            } else if (code.startsWith('/>', j)) {
              isSelfClosing = true
              j += 2
              break
            } else if (ch === '>') {
              j += 1
              break
            }
          }
          j++
        }

        const currentElementIndex = elementCounter++
        if (isSelfClosing) {
          ranges.push({
            elementIndex: currentElementIndex,
            tagName,
            startIndex: tagStartIndex,
            endIndex: j,
          })
        } else {
          stack.push({
            elementIndex: currentElementIndex,
            tagName,
            startIndex: tagStartIndex,
          })
        }

        i = j
        continue
      }
    }

    i++
  }

  for (const openTag of stack) {
    ranges.push({
      elementIndex: openTag.elementIndex,
      tagName: openTag.tagName,
      startIndex: openTag.startIndex,
      endIndex: code.length,
    })
  }

  // 3. Match by AST pre-order index
  const matchedRange = ranges.find((r) => r.elementIndex === targetIndex)
  if (matchedRange) {
    const textBefore = code.slice(0, matchedRange.startIndex)
    const matchText = code.slice(0, matchedRange.endIndex)
    const startLine = textBefore.split('\n').length
    const endLine = matchText.split('\n').length
    return {
      tagId: targetTagId,
      tagName: matchedRange.tagName,
      startLine,
      endLine,
      startIndex: matchedRange.startIndex,
      endIndex: matchedRange.endIndex,
    }
  }

  // Fallback: search by id attribute if element order shifted
  const targetId = targetAstNode.attributes.find((a) => a.name === 'id')?.value
  if (targetId) {
    const pattern = new RegExp(`<${targetAstNode.tagName}[^>]*\\bid=["']${targetId}["'][^>]*>`, 'i')
    const match = pattern.exec(code)
    if (match) {
      const startIndex = match.index
      const endIndex = match.index + match[0].length
      const startLine = code.slice(0, startIndex).split('\n').length
      const endLine = code.slice(0, endIndex).split('\n').length
      return {
        tagId: targetTagId,
        tagName: targetAstNode.tagName,
        startLine,
        endLine,
        startIndex,
        endIndex,
      }
    }
  }

  return null
}

export type DetectedSvgClassColor = {
  name: string
  initialColor: string
  uniqueFills?: string[]
}

export function buildSvgClassOverrideCss(
  classStyleOverrides: Record<string, string>,
  detectedClasses: readonly DetectedSvgClassColor[],
): string {
  return Object.entries(classStyleOverrides)
    .map(([cls, color]) => {
      const clsInfo = detectedClasses.find((c) => c.name === cls)
      const baselineColor = clsInfo?.initialColor || color
      const baseRgb = parseCssColorToRgb(baselineColor)
      const baseHsl = baseRgb ? rgbToHsl(baseRgb.r, baseRgb.g, baseRgb.b) : null
      const targetRgb = parseCssColorToRgb(color)
      const targetHsl = targetRgb ? rgbToHsl(targetRgb.r, targetRgb.g, targetRgb.b) : null

      const rules: string[] = []
      if (clsInfo && clsInfo.uniqueFills && baseHsl && targetHsl) {
        for (const origFill of clsInfo.uniqueFills) {
          const fillRgb = parseCssColorToRgb(origFill)
          if (fillRgb) {
            const fillHsl = rgbToHsl(fillRgb.r, fillRgb.g, fillRgb.b)
            const deltaL = fillHsl.l - baseHsl.l
            const newL = Math.max(0.02, Math.min(0.98, targetHsl.l + deltaL))
            const satScale = baseHsl.s > 0.01 ? Math.min(1, fillHsl.s / baseHsl.s) : 1
            const newS = Math.max(0.02, Math.min(1, targetHsl.s * satScale))
            const derivedHex = hslToHex(targetHsl.h, newS, newL)
            rules.push(
              `.component-svg-preview-graphic .${cls}[fill="${origFill}"] { fill: ${derivedHex} !important; }`,
              `.component-svg-preview-graphic .${cls}[fill="${origFill.toUpperCase()}"] { fill: ${derivedHex} !important; }`,
            )
          }
        }
      }
      rules.push(`.component-svg-preview-graphic .${cls} { fill: ${color} !important; }`)
      return rules.join('\n')
    })
    .join('\n')
}
