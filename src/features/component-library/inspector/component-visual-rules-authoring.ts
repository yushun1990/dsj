import {
  isComponentAttributeValue,
  isComponentPropertyValue,
  type ComponentAttributeDefinition,
  type ComponentDefinition,
  type ComponentPropertyDefinition,
  type ComponentScalarValue,
} from '../../../component-system/definition'
import type {
  BlinkVisualAnimation,
  FadeVisualAnimation,
  MoveVisualAnimation,
  ScaleVisualAnimation,
  SpinVisualAnimation,
  VisualAnimation,
  VisualAnimationActivation,
  VisualAnimationDirection,
  VisualAnimationEasing,
  VisualAnimationTiming,
} from '../../../component-system/animations'
import {
  findManagedSvgElement,
  getManagedSvgElementAttribute,
  isManagedSvgPresentationEditableElement,
} from '../../../component-system/managedSvgAuthoring'
import {
  resolveVisualAssetStyle,
  resolveVisualTextStyle,
  resolveVisualVectorStyle,
  type ComponentVisualDefinition,
  type ComponentVisualLayer,
} from '../../../component-system/visual'
import {
  visualRuleTargetAcceptsValue,
  visualRuleTargetsForLayer,
  visualRuleTargetsForSvgTag,
  type VisualRule,
  type VisualRuleOperator,
  type VisualRuleTargetField,
  type VisualRuleValueSource,
} from '../../../component-system/visualRules'

export type VisualRuleValueSourceMode = 'literal' | 'attribute' | 'property'
export type VisualAnimationKind = VisualAnimation['kind']

export const VISUAL_RULE_OPERATOR_LABELS: Readonly<Record<VisualRuleOperator, string>> = {
  equals: '等于',
  notEquals: '不等于',
  greaterThan: '大于',
  greaterOrEqual: '大于等于',
  lessThan: '小于',
  lessOrEqual: '小于等于',
}

export const VISUAL_RULE_TARGET_LABELS: Readonly<Record<VisualRuleTargetField, string>> = {
  visible: '显示 / 隐藏',
  opacity: '透明度',
  'transform.x': '位置 X',
  'transform.y': '位置 Y',
  'transform.width': '宽度',
  'transform.height': '高度',
  'transform.rotation': '旋转角度',
  'transform.scaleX': '水平缩放 (scaleX)',
  'transform.scaleY': '垂直缩放 (scaleY)',
  'style.fill': '填充 / 文字颜色',
  'style.stroke': '描边颜色',
  'style.strokeWidth': '描边宽度',
  'style.fontFamily': '字体',
  'style.fontSize': '字号',
  'style.fontStyle': '字形',
  'style.align': '水平对齐',
  'style.verticalAlign': '垂直对齐',
  'style.lineHeight': '行高',
  'style.backgroundColor': '背景颜色',
  'style.borderColor': '边框颜色',
  'style.borderWidth': '边框宽度',
  'style.borderVisible': '边框显示 / 隐藏',
  'style.fit': '资源适配',
  'svg.themeState': 'SVG 主题状态',
}

export const VISUAL_ANIMATION_DIRECTION_OPTIONS: ReadonlyArray<{
  value: VisualAnimationDirection
  label: string
}> = [
  { value: 'normal', label: '正向' },
  { value: 'reverse', label: '反向' },
  { value: 'alternate', label: '交替' },
  { value: 'alternate-reverse', label: '反向交替' },
]

export const VISUAL_ANIMATION_EASING_OPTIONS: ReadonlyArray<{
  value: VisualAnimationEasing
  label: string
}> = [
  { value: 'linear', label: '线性' },
  { value: 'ease-in', label: '缓入' },
  { value: 'ease-out', label: '缓出' },
  { value: 'ease-in-out', label: '缓入缓出' },
]

const NUMERIC_OPERATORS = new Set<VisualRuleOperator>([
  'greaterThan',
  'greaterOrEqual',
  'lessThan',
  'lessOrEqual',
])

const VALID_DIRECTIONS = new Set<VisualAnimationDirection>([
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
])

const VALID_EASINGS = new Set<VisualAnimationEasing>([
  'linear',
  'ease-in',
  'ease-out',
  'ease-in-out',
])

export function ruleOperatorOptionsForProperty(
  property: ComponentPropertyDefinition,
): Array<{ value: VisualRuleOperator; label: string }> {
  const operators: VisualRuleOperator[] = property.kind === 'number'
    ? ['equals', 'notEquals', 'greaterThan', 'greaterOrEqual', 'lessThan', 'lessOrEqual']
    : ['equals', 'notEquals']

  return operators.map((value) => ({ value, label: VISUAL_RULE_OPERATOR_LABELS[value] }))
}

export function visualRuleTargetOptions(
  layer: ComponentVisualLayer,
  svgTagId?: string,
): Array<{ value: VisualRuleTargetField; label: string }> {
  const targets = svgTagId !== undefined
    ? visualRuleTargetsForSvgTag()
    : visualRuleTargetsForLayer(layer)

  return targets.map((value) => ({
    value,
    label: VISUAL_RULE_TARGET_LABELS[value],
  }))
}

export function defaultVisualRuleTargetValue(
  layer: ComponentVisualLayer,
  target: VisualRuleTargetField,
  svgTagId?: string,
): ComponentScalarValue {
  if (svgTagId !== undefined && layer.kind === 'svg' && layer.document) {
    const element = findManagedSvgElement(layer.document, svgTagId)
    if (element) {
      if (target === 'style.fill') return getManagedSvgElementAttribute(element, 'fill') ?? '#10b981'
      if (target === 'style.stroke') return getManagedSvgElementAttribute(element, 'stroke') ?? '#0f766e'
      if (target === 'style.strokeWidth') {
        const parsed = Number.parseFloat(getManagedSvgElementAttribute(element, 'stroke-width') ?? '2')
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 2
      }
      if (target === 'opacity') {
        const parsed = Number(getManagedSvgElementAttribute(element, 'opacity') ?? '1')
        return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : 1
      }
    }
  }

  if (target === 'visible') return layer.visible
  if (target === 'opacity') return layer.opacity

  if (target.startsWith('transform.')) {
    const field = target.slice('transform.'.length) as keyof ComponentVisualLayer['transform']
    return layer.transform[field]
  }

  if (layer.kind === 'vector') {
    const style = resolveVisualVectorStyle(layer)
    if (target === 'style.fill') return style.fill
    if (target === 'style.stroke') return style.stroke
    if (target === 'style.strokeWidth') return style.strokeWidth
  }

  if (layer.kind === 'text') {
    const style = resolveVisualTextStyle(layer)
    const field = target.slice('style.'.length) as keyof typeof style
    const value = style[field]
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return value
    }
    return target === 'style.borderVisible' ? false : target === 'style.borderWidth' ? 0 : ''
  }

  if (layer.kind === 'svg' && target === 'svg.themeState') {
    return 'running'
  }

  if (layer.kind === 'svg' || layer.kind === 'image') {
    return resolveVisualAssetStyle(layer).fit
  }

  return 0
}

export function compatibleRuleValueSources(
  definition: ComponentDefinition,
  layer: ComponentVisualLayer,
  target: VisualRuleTargetField,
  svgTagId?: string,
): {
  attributes: Array<[string, ComponentAttributeDefinition]>
  properties: Array<[string, ComponentPropertyDefinition]>
} {
  const attributes = Object.entries(definition.attributes).filter(([, attribute]) =>
    isComponentAttributeValue(attribute, attribute.defaultValue) &&
    visualRuleTargetAcceptsValue(layer, target, attribute.defaultValue, svgTagId),
  )
  const properties = Object.entries(definition.properties).filter(([, property]) =>
    isComponentPropertyValue(property, property.defaultValue) &&
    visualRuleTargetAcceptsValue(layer, target, property.defaultValue, svgTagId),
  )

  return { attributes, properties }
}

export function nextVisualRuleId(rules: readonly VisualRule[]): string {
  const ids = new Set(rules.map((rule) => rule.id))
  let index = 1
  while (ids.has(`rule${index}`)) index += 1
  return `rule${index}`
}

function defaultCompareValueForProperty(property: ComponentPropertyDefinition): ComponentScalarValue {
  if (property.kind === 'boolean') {
    return !property.defaultValue
  }
  return property.defaultValue
}

function preferredDefaultTarget(
  layer: ComponentVisualLayer,
  svgTagId?: string,
): VisualRuleTargetField {
  if (svgTagId !== undefined) {
    return visualRuleTargetsForSvgTag()[0] ?? 'style.fill'
  }
  const allowed = visualRuleTargetsForLayer(layer)
  if (layer.kind === 'vector') {
    if (layer.primitive === 'line' && allowed.includes('style.stroke')) return 'style.stroke'
    if (allowed.includes('style.fill')) return 'style.fill'
  }
  if (layer.kind === 'text' && allowed.includes('style.fill')) return 'style.fill'
  if (layer.kind === 'svg' && allowed.includes('svg.themeState')) return 'svg.themeState'
  return allowed[0] ?? 'visible'
}

export function createDefaultVisualRule(
  definition: ComponentDefinition,
  visual: ComponentVisualDefinition,
  layerId: string,
  preferredSvgTagId?: string | null,
): VisualRule | null {
  const layer = visual.layers.find((candidate) => candidate.id === layerId)
  const [propertyKey, property] = Object.entries(definition.properties)[0] ?? []
  if (!layer || !propertyKey || !property) return null

  const validSvgTagId =
    preferredSvgTagId &&
    layer.kind === 'svg' &&
    layer.document &&
    (() => {
      const element = findManagedSvgElement(layer.document, preferredSvgTagId)
      return Boolean(element && isManagedSvgPresentationEditableElement(element))
    })()
      ? preferredSvgTagId
      : undefined

  const target = preferredDefaultTarget(layer, validSvgTagId)
  return {
    id: nextVisualRuleId(visual.rules ?? []),
    enabled: true,
    propertyKey,
    operator: 'equals',
    compareValue: defaultCompareValueForProperty(property),
    layerId: layer.id,
    ...(validSvgTagId ? { svgTagId: validSvgTagId } : {}),
    target,
    value: defaultVisualRuleTargetValue(layer, target, validSvgTagId),
  }
}

export function appendVisualRule(
  definition: ComponentDefinition,
  visual: ComponentVisualDefinition,
  layerId: string,
  preferredSvgTagId?: string | null,
): ComponentVisualDefinition {
  const created = createDefaultVisualRule(definition, visual, layerId, preferredSvgTagId)
  if (!created) return visual
  return {
    ...visual,
    rules: [...(visual.rules ?? []), created],
  }
}

export type VisualRulePatch = Partial<Omit<VisualRule, 'id' | 'layerId'>> & {
  /** Explicit null clears svgTagId back to whole-layer scope. */
  svgTagId?: string | undefined
  /** Explicit null clears valueSource back to literal mode. */
  valueSource?: VisualRuleValueSource | undefined
}

export function updateVisualRuleInVisual(
  definition: ComponentDefinition,
  visual: ComponentVisualDefinition,
  ruleId: string,
  patch: VisualRulePatch,
): ComponentVisualDefinition {
  const rules = visual.rules ?? []
  const existing = rules.find((rule) => rule.id === ruleId)
  if (!existing) return visual

  const layer = visual.layers.find((candidate) => candidate.id === existing.layerId)
  if (!layer) return visual

  const nextPropertyKey = patch.propertyKey ?? existing.propertyKey
  const property = definition.properties[nextPropertyKey]
  if (!property) return visual

  const propertyChanged = nextPropertyKey !== existing.propertyKey
  const rawOperator = patch.operator ?? (propertyChanged ? 'equals' : existing.operator)
  const nextOperator: VisualRuleOperator =
    NUMERIC_OPERATORS.has(rawOperator) && property.kind !== 'number'
      ? 'equals'
      : rawOperator

  const rawCompareValue =
    patch.compareValue !== undefined
      ? patch.compareValue
      : propertyChanged
        ? defaultCompareValueForProperty(property)
        : existing.compareValue
  const nextCompareValue = isComponentPropertyValue(property, rawCompareValue)
    ? rawCompareValue
    : property.defaultValue

  const nextSvgTagId =
    Object.hasOwn(patch, 'svgTagId') ? patch.svgTagId : existing.svgTagId
  if (nextSvgTagId !== undefined) {
    if (layer.kind !== 'svg' || !layer.document) return visual
    const element = findManagedSvgElement(layer.document, nextSvgTagId)
    if (!element || !isManagedSvgPresentationEditableElement(element)) return visual
  }

  const allowedTargets = nextSvgTagId !== undefined
    ? visualRuleTargetsForSvgTag()
    : visualRuleTargetsForLayer(layer)
  const rawTarget = patch.target ?? existing.target
  const nextTarget: VisualRuleTargetField = allowedTargets.includes(rawTarget)
    ? rawTarget
    : preferredDefaultTarget(layer, nextSvgTagId)

  const targetOrScopeChanged = nextTarget !== existing.target || nextSvgTagId !== existing.svgTagId
  const rawValue =
    patch.value !== undefined
      ? patch.value
      : targetOrScopeChanged
        ? defaultVisualRuleTargetValue(layer, nextTarget, nextSvgTagId)
        : existing.value
  const nextValue = visualRuleTargetAcceptsValue(layer, nextTarget, rawValue, nextSvgTagId)
    ? rawValue
    : defaultVisualRuleTargetValue(layer, nextTarget, nextSvgTagId)

  let nextValueSource: VisualRuleValueSource | undefined = Object.hasOwn(patch, 'valueSource')
    ? patch.valueSource
    : targetOrScopeChanged
      ? undefined
      : existing.valueSource

  if (nextValueSource !== undefined) {
    const compatible = compatibleRuleValueSources(definition, layer, nextTarget, nextSvgTagId)
    const valid = nextValueSource.namespace === 'attribute'
      ? compatible.attributes.some(([key]) => key === nextValueSource?.key)
      : compatible.properties.some(([key]) => key === nextValueSource?.key)
    if (!valid) {
      nextValueSource = undefined
    }
  }

  const nextRule: VisualRule = {
    id: existing.id,
    enabled: patch.enabled ?? existing.enabled,
    propertyKey: nextPropertyKey,
    operator: nextOperator,
    compareValue: nextCompareValue,
    layerId: existing.layerId,
    ...(nextSvgTagId !== undefined ? { svgTagId: nextSvgTagId } : {}),
    target: nextTarget,
    value: nextValue,
    ...(nextValueSource !== undefined ? { valueSource: nextValueSource } : {}),
  }

  return {
    ...visual,
    rules: rules.map((candidate) => (candidate.id === ruleId ? nextRule : candidate)),
  }
}

export function setVisualRuleValueSourceMode(
  definition: ComponentDefinition,
  visual: ComponentVisualDefinition,
  ruleId: string,
  mode: VisualRuleValueSourceMode,
): ComponentVisualDefinition {
  const existing = (visual.rules ?? []).find((rule) => rule.id === ruleId)
  if (!existing) return visual

  if (mode === 'literal') {
    return updateVisualRuleInVisual(definition, visual, ruleId, { valueSource: undefined })
  }

  const layer = visual.layers.find((candidate) => candidate.id === existing.layerId)
  if (!layer) return visual

  const compatible = compatibleRuleValueSources(definition, layer, existing.target, existing.svgTagId)
  const firstKey = mode === 'attribute'
    ? compatible.attributes[0]?.[0]
    : compatible.properties[0]?.[0]
  if (!firstKey) return visual

  return updateVisualRuleInVisual(definition, visual, ruleId, {
    valueSource: { namespace: mode, key: firstKey },
  })
}

export function removeVisualRuleFromVisual(
  visual: ComponentVisualDefinition,
  ruleId: string,
): ComponentVisualDefinition {
  const rules = visual.rules ?? []
  if (!rules.some((rule) => rule.id === ruleId)) return visual
  return {
    ...visual,
    rules: rules.filter((rule) => rule.id !== ruleId),
  }
}

export function moveVisualRuleInLayer(
  visual: ComponentVisualDefinition,
  ruleId: string,
  direction: 'up' | 'down',
): ComponentVisualDefinition {
  const rules = visual.rules ?? []
  const currentIndex = rules.findIndex((rule) => rule.id === ruleId)
  if (currentIndex < 0) return visual

  const layerId = rules[currentIndex]!.layerId
  const layerIndices = rules
    .map((rule, index) => (rule.layerId === layerId ? index : -1))
    .filter((index) => index >= 0)
  const posInLayer = layerIndices.indexOf(currentIndex)
  const targetPos = direction === 'up' ? posInLayer - 1 : posInLayer + 1
  if (targetPos < 0 || targetPos >= layerIndices.length) return visual

  const swapIndex = layerIndices[targetPos]!
  const nextRules = [...rules]
  const temp = nextRules[currentIndex]!
  nextRules[currentIndex] = nextRules[swapIndex]!
  nextRules[swapIndex] = temp

  return {
    ...visual,
    rules: nextRules,
  }
}

export function nextVisualAnimationId(animations: readonly VisualAnimation[]): string {
  const ids = new Set(animations.map((animation) => animation.id))
  let index = 1
  while (ids.has(`animation${index}`)) index += 1
  return `animation${index}`
}

export function createDefaultVisualAnimationTiming(durationMs = 1000): VisualAnimationTiming {
  return {
    durationMs,
    delayMs: 0,
    iterations: 'infinite',
    direction: 'normal',
    easing: 'linear',
  }
}

export function createDefaultVisualAnimation(
  visual: ComponentVisualDefinition,
  layerId: string,
  kind: VisualAnimationKind,
): VisualAnimation | null {
  if (!visual.layers.some((layer) => layer.id === layerId)) return null
  const id = nextVisualAnimationId(visual.animations)
  const activation: VisualAnimationActivation = { kind: 'always' }

  if (kind === 'spin') {
    const animation: SpinVisualAnimation = {
      id,
      kind: 'spin',
      enabled: true,
      layerId,
      degreesPerIteration: 360,
      timing: createDefaultVisualAnimationTiming(1000),
      activation,
    }
    return animation
  }

  if (kind === 'move') {
    const animation: MoveVisualAnimation = {
      id,
      kind: 'move',
      enabled: true,
      layerId,
      deltaXPerIteration: 40,
      deltaYPerIteration: 0,
      timing: createDefaultVisualAnimationTiming(1000),
      activation,
    }
    return animation
  }

  if (kind === 'scale') {
    const animation: ScaleVisualAnimation = {
      id,
      kind: 'scale',
      enabled: true,
      layerId,
      scaleXMultiplier: 1.2,
      scaleYMultiplier: 1.2,
      timing: createDefaultVisualAnimationTiming(1000),
      activation,
    }
    return animation
  }

  if (kind === 'fade') {
    const animation: FadeVisualAnimation = {
      id,
      kind: 'fade',
      enabled: true,
      layerId,
      opacityMultiplier: 0,
      timing: createDefaultVisualAnimationTiming(1000),
      activation,
    }
    return animation
  }

  const animation: BlinkVisualAnimation = {
    id,
    kind: 'blink',
    enabled: true,
    layerId,
    timing: createDefaultVisualAnimationTiming(600),
    activation,
  }
  return animation
}

export function appendVisualAnimation(
  visual: ComponentVisualDefinition,
  layerId: string,
  kind: VisualAnimationKind,
): ComponentVisualDefinition {
  const created = createDefaultVisualAnimation(visual, layerId, kind)
  if (!created) return visual
  return {
    ...visual,
    animations: [...visual.animations, created],
  }
}

export function updateVisualAnimationTimingInVisual(
  visual: ComponentVisualDefinition,
  animationId: string,
  patch: Partial<VisualAnimationTiming>,
): ComponentVisualDefinition {
  const current = visual.animations.find((animation) => animation.id === animationId)
  if (!current) return visual

  const nextDurationMs =
    patch.durationMs !== undefined && Number.isFinite(patch.durationMs) && patch.durationMs > 0
      ? patch.durationMs
      : current.timing.durationMs
  const nextDelayMs =
    patch.delayMs !== undefined && Number.isFinite(patch.delayMs) && patch.delayMs >= 0
      ? patch.delayMs
      : current.timing.delayMs
  const nextIterations =
    patch.iterations !== undefined
      ? patch.iterations === 'infinite'
        ? 'infinite'
        : Number.isInteger(patch.iterations) && patch.iterations > 0
          ? patch.iterations
          : current.timing.iterations
      : current.timing.iterations
  const nextDirection =
    patch.direction !== undefined && VALID_DIRECTIONS.has(patch.direction)
      ? patch.direction
      : current.timing.direction
  const nextEasing =
    patch.easing !== undefined && VALID_EASINGS.has(patch.easing)
      ? patch.easing
      : current.timing.easing

  return {
    ...visual,
    animations: visual.animations.map((animation) =>
      animation.id === animationId
        ? {
            ...animation,
            timing: {
              durationMs: nextDurationMs,
              delayMs: nextDelayMs,
              iterations: nextIterations,
              direction: nextDirection,
              easing: nextEasing,
            },
          }
        : animation,
    ),
  }
}

export function updateVisualAnimationActivationInVisual(
  definition: ComponentDefinition,
  visual: ComponentVisualDefinition,
  animationId: string,
  nextActivation: VisualAnimationActivation,
): ComponentVisualDefinition {
  const current = visual.animations.find((animation) => animation.id === animationId)
  if (!current) return visual

  let sanitized: VisualAnimationActivation = nextActivation
  if (nextActivation.kind === 'property') {
    const property = definition.properties[nextActivation.propertyKey]
    if (!property) return visual
    const operator: VisualRuleOperator =
      NUMERIC_OPERATORS.has(nextActivation.operator) && property.kind !== 'number'
        ? 'equals'
        : nextActivation.operator
    const compareValue = isComponentPropertyValue(property, nextActivation.compareValue)
      ? nextActivation.compareValue
      : defaultCompareValueForProperty(property)
    sanitized = {
      kind: 'property',
      propertyKey: nextActivation.propertyKey,
      operator,
      compareValue,
    }
  }

  return {
    ...visual,
    animations: visual.animations.map((animation) =>
      animation.id === animationId ? { ...animation, activation: sanitized } : animation,
    ),
  }
}

export function updateVisualAnimationParamsInVisual(
  visual: ComponentVisualDefinition,
  animationId: string,
  patch: Partial<{
    enabled: boolean
    degreesPerIteration: number
    deltaXPerIteration: number
    deltaYPerIteration: number
    scaleXMultiplier: number
    scaleYMultiplier: number
    opacityMultiplier: number
  }>,
): ComponentVisualDefinition {
  return {
    ...visual,
    animations: visual.animations.map((animation) => {
      if (animation.id !== animationId) return animation
      const enabled = patch.enabled ?? animation.enabled
      if (animation.kind === 'spin') {
        const degreesPerIteration =
          patch.degreesPerIteration !== undefined && Number.isFinite(patch.degreesPerIteration)
            ? patch.degreesPerIteration
            : animation.degreesPerIteration
        return { ...animation, enabled, degreesPerIteration }
      }
      if (animation.kind === 'move') {
        const deltaXPerIteration =
          patch.deltaXPerIteration !== undefined && Number.isFinite(patch.deltaXPerIteration)
            ? patch.deltaXPerIteration
            : animation.deltaXPerIteration
        const deltaYPerIteration =
          patch.deltaYPerIteration !== undefined && Number.isFinite(patch.deltaYPerIteration)
            ? patch.deltaYPerIteration
            : animation.deltaYPerIteration
        return { ...animation, enabled, deltaXPerIteration, deltaYPerIteration }
      }
      if (animation.kind === 'scale') {
        const scaleXMultiplier =
          patch.scaleXMultiplier !== undefined &&
          Number.isFinite(patch.scaleXMultiplier) &&
          patch.scaleXMultiplier > 0
            ? patch.scaleXMultiplier
            : animation.scaleXMultiplier
        const scaleYMultiplier =
          patch.scaleYMultiplier !== undefined &&
          Number.isFinite(patch.scaleYMultiplier) &&
          patch.scaleYMultiplier > 0
            ? patch.scaleYMultiplier
            : animation.scaleYMultiplier
        return { ...animation, enabled, scaleXMultiplier, scaleYMultiplier }
      }
      if (animation.kind === 'fade') {
        const opacityMultiplier =
          patch.opacityMultiplier !== undefined &&
          Number.isFinite(patch.opacityMultiplier) &&
          patch.opacityMultiplier >= 0 &&
          patch.opacityMultiplier <= 1
            ? patch.opacityMultiplier
            : animation.opacityMultiplier
        return { ...animation, enabled, opacityMultiplier }
      }
      return { ...animation, enabled }
    }),
  }
}

export function removeVisualAnimationFromVisual(
  visual: ComponentVisualDefinition,
  animationId: string,
): ComponentVisualDefinition {
  if (!visual.animations.some((animation) => animation.id === animationId)) return visual
  return {
    ...visual,
    animations: visual.animations.filter((animation) => animation.id !== animationId),
  }
}
