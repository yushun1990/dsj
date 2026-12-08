import {
  isComponentAttributeValue,
  isComponentPropertyValue,
  type ComponentDefinition,
} from '../../../component-system/definition'
import type { ComponentVisualDefinition } from '../../../component-system/visual'
import {
  visualRuleTargetAcceptsValue,
  type VisualRuleOperator,
} from '../../../component-system/visualRules'

/** Explicit editor intent; never persisted into the public contract or package. */
export type ContractKeyRename = Readonly<{
  previousKey: string
  nextKey: string
  namespace?: 'property' | 'attribute'
}>

const NUMERIC_RULE_OPERATORS = new Set<VisualRuleOperator>([
  'greaterThan',
  'greaterOrEqual',
  'lessThan',
  'lessOrEqual',
])

export function reconcileVisualPropertyReferences(
  previousDefinition: ComponentDefinition,
  nextDefinition: ComponentDefinition,
  visual: ComponentVisualDefinition,
  rename?: ContractKeyRename,
): ComponentVisualDefinition {
  const renameNamespace = rename?.namespace ?? 'property'

  if (rename && renameNamespace === 'property' && (
    !Object.hasOwn(previousDefinition.properties, rename.previousKey) ||
    Object.hasOwn(nextDefinition.properties, rename.previousKey) ||
    Object.hasOwn(previousDefinition.properties, rename.nextKey) ||
    !Object.hasOwn(nextDefinition.properties, rename.nextKey)
  )) {
    throw new Error('Invalid Component Property rename')
  }

  if (rename && renameNamespace === 'attribute' && (
    !Object.hasOwn(previousDefinition.attributes, rename.previousKey) ||
    Object.hasOwn(nextDefinition.attributes, rename.previousKey) ||
    Object.hasOwn(previousDefinition.attributes, rename.nextKey) ||
    !Object.hasOwn(nextDefinition.attributes, rename.nextKey)
  )) {
    throw new Error('Invalid Component Attribute rename')
  }

  function resolveProperty(propertyKey: string) {
    const nextKey =
      rename && renameNamespace === 'property' && rename.previousKey === propertyKey
        ? rename.nextKey
        : propertyKey
    const property = nextDefinition.properties[nextKey]
    return Object.hasOwn(nextDefinition.properties, nextKey)
      ? { propertyKey: nextKey, property }
      : null
  }

  function resolveAttribute(attributeKey: string) {
    const nextKey =
      rename && renameNamespace === 'attribute' && rename.previousKey === attributeKey
        ? rename.nextKey
        : attributeKey
    const attribute = nextDefinition.attributes[nextKey]
    return Object.hasOwn(nextDefinition.attributes, nextKey)
      ? { attributeKey: nextKey, attribute }
      : null
  }

  const layersById = new Map(visual.layers.map((layer) => [layer.id, layer]))
  const rules = (visual.rules ?? []).flatMap((rule) => {
    const resolved = resolveProperty(rule.propertyKey)
    if (!resolved) return []

    let valueSource = rule.valueSource
    if (valueSource?.namespace === 'property') {
      const source = resolveProperty(valueSource.key)
      if (!source) return []
      const layer = layersById.get(rule.layerId)
      // Keep the persistence validator's source/target contract after kind or
      // default edits. Remove incompatible reads in the same undoable edit;
      // retaining the old literal would silently change the rule's semantics.
      if (
        !layer ||
        !isComponentPropertyValue(source.property, source.property.defaultValue) ||
        !visualRuleTargetAcceptsValue(layer, rule.target, source.property.defaultValue, rule.svgTagId)
      ) return []
      valueSource = { ...valueSource, key: source.propertyKey }
    } else if (valueSource?.namespace === 'attribute') {
      const source = resolveAttribute(valueSource.key)
      if (!source) return []
      const layer = layersById.get(rule.layerId)
      if (
        !layer ||
        !isComponentAttributeValue(source.attribute, source.attribute.defaultValue) ||
        !visualRuleTargetAcceptsValue(layer, rule.target, source.attribute.defaultValue, rule.svgTagId)
      ) return []
      valueSource = { ...valueSource, key: source.attributeKey }
    }

    const compareValueValid = isComponentPropertyValue(resolved.property, rule.compareValue)
    const operatorValid =
      !NUMERIC_RULE_OPERATORS.has(rule.operator) || resolved.property.kind === 'number'

    return [{
      ...rule,
      ...(valueSource ? { valueSource } : {}),
      propertyKey: resolved.propertyKey,
      operator: operatorValid ? rule.operator : 'equals' as const,
      compareValue: compareValueValid && operatorValid
        ? rule.compareValue
        : resolved.property.defaultValue,
    }]
  })

  const animations = visual.animations.flatMap((animation) => {
    if (animation.activation.kind === 'always') return [animation]

    const resolved = resolveProperty(animation.activation.propertyKey)
    if (!resolved) return []

    const compareValueValid = isComponentPropertyValue(
      resolved.property,
      animation.activation.compareValue,
    )
    const operatorValid =
      !NUMERIC_RULE_OPERATORS.has(animation.activation.operator) ||
      resolved.property.kind === 'number'

    return [{
      ...animation,
      activation: {
        ...animation.activation,
        propertyKey: resolved.propertyKey,
        operator: operatorValid ? animation.activation.operator : 'equals' as const,
        compareValue: compareValueValid && operatorValid
          ? animation.activation.compareValue
          : resolved.property.defaultValue,
      },
    }]
  })

  return { ...visual, rules, animations }
}
