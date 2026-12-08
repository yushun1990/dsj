import { parseManagedSvgSourceWithCompatibility } from '../../../component-system/managedSvgImportCompatibility'
import { parseCssColorToRgb, rgbToHsl } from '../../../component-system/managedSvgTheme'
import { formatManagedSvgDocument } from './svg-source-tools'

function isGenericNoiseId(id: string): boolean {
  if (!id) return true
  const lower = id.trim().toLowerCase()
  return /^(?:svg|rect|path|g|shape|layer|cls|st|id)[-_]?[0-9]+$/i.test(lower)
}

export function refactorSvgCode(rawCode: string): { refactored: string; summary: string } {
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    throw new Error('当前环境不支持 SVG DOM 解析')
  }

  // Pre-process through compatibility parser to strip dangerous doctypes and inline stylesheet metadata safely
  const compatParsed = parseManagedSvgSourceWithCompatibility(rawCode)
  const cleanXml = formatManagedSvgDocument(compatParsed.document)

  const parser = new DOMParser()
  const doc = parser.parseFromString(cleanXml, 'image/svg+xml')
  const parserError = doc.querySelector('parsererror')
  if (parserError) {
    throw new Error('SVG XML 语法解析失败')
  }

  const svg = doc.querySelector('svg')
  if (!svg) {
    throw new Error('未找到根 <svg> 元素')
  }

  let strippedAttrsCount = 0
  let strippedIdsCount = 0
  let unnestedGroupsCount = 0

  // 1. Remove redundant root attributes
  const rootAttrsToRemove = ['x', 'y', 'version', 'xml:space', 'xmlns:xlink']
  for (const attr of rootAttrsToRemove) {
    if (svg.hasAttribute(attr)) {
      svg.removeAttribute(attr)
      strippedAttrsCount++
    }
  }

  // Strip enable-background from style
  const svgStyle = svg.getAttribute('style')
  if (svgStyle && /enable-background/i.test(svgStyle)) {
    const nextStyle = svgStyle.replace(/enable-background:\s*new\s*[^;]+;?/gi, '').trim()
    if (nextStyle) {
      svg.setAttribute('style', nextStyle)
    } else {
      svg.removeAttribute('style')
    }
    strippedAttrsCount++
  }

  const allElements = Array.from(svg.querySelectorAll('*'))

  // 2. Scheme-1 Detection: Identify elements with mask or clip-path and fill color (Dynamic Color Slots)
  const scheme1SlotElements = new Set<Element>()
  const candidateSlots: {
    el: Element
    fill: string
    lightness: number
    existingId: string | null
    existingDesc: string | null
  }[] = []

  for (const el of allElements) {
    const isInsideDefs = Boolean(el.closest('defs'))
    if (isInsideDefs) continue

    const maskAttr = el.getAttribute('mask') || el.getAttribute('clip-path')
    const fillAttr = el.getAttribute('fill')?.trim()
    const isMaskUrl = Boolean(maskAttr && /url\(#.+?\)/i.test(maskAttr))

    if (isMaskUrl && fillAttr && fillAttr !== 'none' && fillAttr !== 'transparent') {
      const rgb = parseCssColorToRgb(fillAttr)
      const lightness = rgb ? rgbToHsl(rgb.r, rgb.g, rgb.b).l : 0.5
      const existingId = el.getAttribute('id')
      const existingDesc = el.getAttribute('description') || el.getAttribute('data-description')
      candidateSlots.push({
        el,
        fill: fillAttr,
        lightness,
        existingId,
        existingDesc,
      })
      scheme1SlotElements.add(el)
    }
  }

  if (candidateSlots.length > 0) {
    // Sort candidate slots by lightness descending (lighter = primary/highlight slot, darker = shadow/secondary slot)
    candidateSlots.sort((a, b) => b.lightness - a.lightness)

    candidateSlots.forEach((slot, index) => {
      const { el, existingId, existingDesc } = slot
      // If element has no ID or has generic noisy machine ID, assign semantic colorSlot ID
      if (!existingId || isGenericNoiseId(existingId)) {
        const nextId = candidateSlots.length === 1
          ? 'colorSlot'
          : index === 0
            ? 'colorSlot1'
            : index === 1
              ? 'colorSlot2'
              : `colorSlot${index + 1}`
        el.setAttribute('id', nextId)
      }

      // If element doesn't have description, inject helpful default description
      if (!existingDesc) {
        const desc = candidateSlots.length === 1
          ? '动态色槽（基于蒙版）'
          : index === 0
            ? '动态主受光色槽（基于蒙版）'
            : index === 1
              ? '动态背光阴影色槽（基于蒙版）'
              : `动态色槽 ${index + 1}（基于蒙版）`
        el.setAttribute('description', desc)
      }
    })
  }

  // 3. ID Pruning:
  // - Protect <g>, root <svg>, and resource tags in <defs>
  // - Protect Scheme-1 dynamic color slots (MUST NOT be stripped!)
  // - Protect elements that already have explicit user descriptions
  // - Strip IDs from all other leaf shapes (paths, rects, text, etc.)
  const RESOURCE_TAGS = new Set([
    'lineargradient',
    'radialgradient',
    'clippath',
    'pattern',
    'mask',
    'filter',
    'marker',
    'symbol',
  ])

  for (const el of allElements) {
    const tagName = el.tagName.toLowerCase()
    const isInsideDefs = Boolean(el.closest('defs'))
    const isResource = RESOURCE_TAGS.has(tagName) || isInsideDefs
    const isScheme1Slot = scheme1SlotElements.has(el)
    const hasExplicitDesc = el.hasAttribute('description') || el.hasAttribute('data-description')

    if (tagName !== 'g' && !isResource && !isScheme1Slot && !hasExplicitDesc) {
      if (el.hasAttribute('id')) {
        el.removeAttribute('id')
        strippedIdsCount++
      }
    }

    const style = el.getAttribute('style')
    if (style && /enable-background/i.test(style)) {
      const nextStyle = style.replace(/enable-background:\s*new\s*[^;]+;?/gi, '').trim()
      if (nextStyle) {
        el.setAttribute('style', nextStyle)
      } else {
        el.removeAttribute('style')
      }
      strippedAttrsCount++
    }
  }

  // 4. Flatten/unwrap single-child empty <g> elements repeatedly
  let changed = true
  let passes = 0
  while (changed && passes < 10) {
    changed = false
    passes++
    const groups = Array.from(svg.querySelectorAll('g'))
    for (const g of groups) {
      const hasMeaningfulAttrs = Array.from(g.attributes).some(
        (a) => !a.name.startsWith('data-scada-')
      )
      if (!hasMeaningfulAttrs) {
        if (g.children.length === 0 && !g.textContent?.trim()) {
          g.remove()
          unnestedGroupsCount++
          changed = true
        } else if (g.children.length === 1 && !g.textContent?.trim()) {
          const child = g.children[0]
          g.replaceWith(child)
          unnestedGroupsCount++
          changed = true
        }
      }
    }
  }

  // 5. Multi-path HSL Color Clustering (for vector SVGs without masks)
  let clusteredClassesCount = 0
  if (candidateSlots.length === 0) {
    const chromaticShapes: { el: Element; fill: string; h: number; s: number; l: number }[] = []
    for (const el of allElements) {
      const tagName = el.tagName.toLowerCase()
      if (el.closest('defs')) continue
      if (!['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline'].includes(tagName)) continue

      const fill = el.getAttribute('fill')?.trim()
      if (
        fill &&
        fill !== 'none' &&
        fill !== 'transparent' &&
        fill !== 'inherit' &&
        fill !== 'currentColor' &&
        !fill.startsWith('url(')
      ) {
        const rgb = parseCssColorToRgb(fill)
        if (rgb) {
          const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)
          // Filter out neutral/achromatic (shadows/highlights: very low saturation or near-black/near-white)
          // Adaptive threshold cleanly isolates painted body and anti-aliased edge transitions:
          // Warm body tones (H <= 35 or H >= 340) use S >= 0.12 to capture feathered edge transitions without touching steel (S <= 0.05).
          const isWarm = hsl.h <= 35 || hsl.h >= 340
          const minS = isWarm ? 0.12 : 0.20
          if (hsl.s >= minS && hsl.l >= 0.05 && hsl.l <= 0.95) {
            chromaticShapes.push({ el, fill, ...hsl })
          }
        }
      }
    }

    if (chromaticShapes.length >= 3) {
      // Find dominant hue bucket
      const hueBuckets = [0, 0, 0, 0, 0, 0, 0, 0]
      for (const item of chromaticShapes) {
        const bucket = Math.floor(item.h / 45) % 8
        hueBuckets[bucket]++
      }
      let dominantBucket = 0
      let maxBucketCount = 0
      for (let i = 0; i < 8; i++) {
        if (hueBuckets[i] > maxBucketCount) {
          maxBucketCount = hueBuckets[i]
          dominantBucket = i
        }
      }
      const centerHue = dominantBucket * 45 + 22.5

      const clusterMembers = chromaticShapes.filter((item) => {
        let diff = Math.abs(item.h - centerHue)
        if (diff > 180) diff = 360 - diff
        return diff <= 45
      })

      if (clusterMembers.length >= 3) {
        // Group cluster members by distinct fill colors to preserve the exact tonal ladder (shadow, midtone, highlight)
        const uniqueFills = Array.from(new Set(clusterMembers.map((item) => item.fill.toLowerCase())))
        const fillStats = uniqueFills
          .map((fill) => {
            const members = clusterMembers.filter((m) => m.fill.toLowerCase() === fill)
            const avgL = members.reduce((sum, m) => sum + m.l, 0) / members.length
            return { fill, avgL, count: members.length }
          })
          .sort((a, b) => a.avgL - b.avgL)

        // Determine class map by distinct tonal levels:
        const fillToClassMap = new Map<string, { className: string; description: string }>()
        if (fillStats.length === 1) {
          fillToClassMap.set(fillStats[0].fill, {
            className: 'scada-theme-base',
            description: '动态主体固有色槽',
          })
        } else if (fillStats.length === 2) {
          fillToClassMap.set(fillStats[0].fill, {
            className: 'scada-theme-dark',
            description: '动态背光阴影色槽',
          })
          fillToClassMap.set(fillStats[1].fill, {
            className: 'scada-theme-light',
            description: '动态主受光色槽',
          })
        } else if (fillStats.length === 3) {
          fillToClassMap.set(fillStats[0].fill, {
            className: 'scada-theme-dark',
            description: '动态背光阴影色槽 (暗部)',
          })
          fillToClassMap.set(fillStats[1].fill, {
            className: 'scada-theme-base',
            description: '动态主体固有色槽 (中间调)',
          })
          fillToClassMap.set(fillStats[2].fill, {
            className: 'scada-theme-light',
            description: '动态受光高光色槽 (亮部)',
          })
        } else {
          // >= 4 distinct tonal steps: 5-tier balanced tonal hierarchy
          for (const stat of fillStats) {
            let className = 'scada-theme-base'
            let description = '动态主体固有色槽 (基准面)'
            const l = stat.avgL
            if (l < 0.20) {
              className = 'scada-theme-deep'
              description = '动态深影色槽 (底面与深凹阴影)'
            } else if (l < 0.35) {
              className = 'scada-theme-dark'
              description = '动态暗部色槽 (肋片凹槽与阴影)'
            } else if (l < 0.46) {
              className = 'scada-theme-base'
              description = '动态主体固有色槽 (曲面主色)'
            } else if (l < 0.54) {
              className = 'scada-theme-light'
              description = '动态受光色槽 (受光过渡面)'
            } else {
              className = 'scada-theme-highlight'
              description = '动态高光色槽 (反光与凸出棱线)'
            }
            fillToClassMap.set(stat.fill, { className, description })
          }
        }

        for (const item of clusterMembers) {
          const mapping = fillToClassMap.get(item.fill.toLowerCase())
          if (!mapping) continue
          const currentClass = item.el.getAttribute('class') || ''
          const classes = currentClass
            .split(/\s+/)
            .filter((c) => Boolean(c) && !c.startsWith('scada-theme-'))
          classes.push(mapping.className)
          item.el.setAttribute('class', classes.join(' '))
          if (!item.el.hasAttribute('description')) {
            item.el.setAttribute('description', mapping.description)
          }
          clusteredClassesCount++
        }
      }
    }
  }

  // 6. Dominant Fill Hoisting (only when not Scheme-1 slot architecture)
  let hoistedCount = 0
  let dominantFill: string | null = null
  if (candidateSlots.length === 0) {
    const shapeElements = Array.from(
      svg.querySelectorAll('path, rect, circle, ellipse, polygon, polyline')
    )
    const fillCounts = new Map<string, number>()
    for (const shape of shapeElements) {
      const fill = shape.getAttribute('fill')?.trim()
      if (
        fill &&
        fill !== 'none' &&
        fill !== 'transparent' &&
        fill !== 'inherit' &&
        fill !== 'currentColor' &&
        !fill.startsWith('url(')
      ) {
        const normalized = fill.toLowerCase()
        fillCounts.set(normalized, (fillCounts.get(normalized) ?? 0) + 1)
      }
    }

    let maxCount = 0
    for (const [fill, count] of fillCounts.entries()) {
      if (count > maxCount) {
        maxCount = count
        dominantFill = fill
      }
    }

    if (dominantFill && (maxCount >= 2 || (shapeElements.length === 1 && maxCount === 1))) {
      svg.setAttribute('fill', dominantFill)
      for (const shape of shapeElements) {
        const fill = shape.getAttribute('fill')?.trim().toLowerCase()
        if (fill === dominantFill) {
          shape.removeAttribute('fill')
          hoistedCount++
        }
      }
    }
  }

  // 7. Serialize and format cleanly
  const serializer = new XMLSerializer()
  const serialized = serializer.serializeToString(svg)
  const finalParsed = parseManagedSvgSourceWithCompatibility(serialized)
  const formatted = formatManagedSvgDocument(finalParsed.document)

  const summaryParts: string[] = []
  if (candidateSlots.length > 0) {
    summaryParts.push(`已自动提炼与规范化 ${candidateSlots.length} 个方案一动态色槽（蒙版关联并注入说明）`)
  }
  if (clusteredClassesCount > 0) {
    summaryParts.push(
      `已按 HSL 色彩明度聚类 ${clusteredClassesCount} 处矢量路径并建立多阶光影色槽`,
    )
  }
  if (dominantFill && hoistedCount > 0) {
    summaryParts.push(`提取主色 ${dominantFill} 至根节点（优化 ${hoistedCount} 处填色继承）`)
  }
  if (strippedIdsCount > 0) {
    summaryParts.push(`擦除 ${strippedIdsCount} 个非分组冗余子零件 ID`)
  }
  if (strippedAttrsCount > 0) {
    summaryParts.push(`清除 ${strippedAttrsCount} 项冗余元数据与样式`)
  }
  if (unnestedGroupsCount > 0) {
    summaryParts.push(`扁平化 ${unnestedGroupsCount} 个冗余分组`)
  }
  const summary = summaryParts.length > 0 ? summaryParts.join('，') : '代码结构已规范排版'

  return {
    refactored: formatted,
    summary,
  }
}
