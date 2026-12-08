import {
  isComponentAttributeValue,
  isComponentPropertyValue,
  type ComponentAttributeValues,
  type ComponentDefinition,
  type ComponentProps,
} from '../../../component-system/definition'
import type { ComponentLibraryEntry, ComponentStatus } from '../../../packages/component-document'
import {
  inspectPortableUserComponentCapability,
  portableUserComponentCapabilityMessage,
} from '../../../packages/portable-user-component-capability'

const COMPONENT_TYPE_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/

export const COMPONENT_STATUS_OPTIONS: ReadonlyArray<{
  value: ComponentStatus
  label: string
}> = [
  { value: 'draft', label: '草稿' },
  { value: 'ready', label: '可用' },
]

export type ComponentStatusTransitionPlan =
  | Readonly<{
      ok: true
      status: ComponentStatus
      changed: boolean
    }>
  | Readonly<{
      ok: false
      reason: string
      focusTab: 'actions' | 'events' | null
    }>

export type ComponentCategoryValidation =
  | Readonly<{
      ok: true
      category: string
      changed: boolean
    }>
  | Readonly<{
      ok: false
      reason: string
    }>

export type ComponentTypeValidation =
  | Readonly<{
      ok: true
      type: string
      changed: boolean
    }>
  | Readonly<{
      ok: false
      reason: string
    }>

export function isValidComponentTypeKey(value: string): boolean {
  return COMPONENT_TYPE_PATTERN.test(value.trim())
}

/**
 * Normalize transient preview-session Attributes against the current component
 * definition without mutating or flattening into Properties.
 */
export function normalizeComponentPreviewAttributes(
  definition: Pick<ComponentDefinition, 'attributes'>,
  current: ComponentAttributeValues,
): ComponentAttributeValues {
  const next: ComponentAttributeValues = {}

  for (const [key, attribute] of Object.entries(definition.attributes)) {
    const currentValue = current[key]
    next[key] = isComponentAttributeValue(attribute, currentValue)
      ? currentValue
      : attribute.defaultValue
  }

  return next
}

/**
 * Normalize transient preview-session Properties against the current component
 * definition without mutating or flattening into Attributes.
 */
export function normalizeComponentPreviewProperties(
  definition: Pick<ComponentDefinition, 'properties'>,
  current: ComponentProps,
): ComponentProps {
  const next: ComponentProps = {}

  for (const [key, property] of Object.entries(definition.properties)) {
    const currentValue = current[key]
    next[key] = isComponentPropertyValue(property, currentValue)
      ? currentValue
      : property.defaultValue
  }

  return next
}

export function hasComponentPreviewOverrides(
  definition: Pick<ComponentDefinition, 'attributes' | 'properties'>,
  attributes: ComponentAttributeValues,
  properties: ComponentProps,
): boolean {
  for (const [key, attribute] of Object.entries(definition.attributes)) {
    const value = attributes[key]
    if (value !== undefined && value !== attribute.defaultValue) {
      return true
    }
  }

  for (const [key, property] of Object.entries(definition.properties)) {
    const value = properties[key]
    if (value !== undefined && value !== property.defaultValue) {
      return true
    }
  }

  return false
}

/**
 * Single production authority for local Component Workbench draft/ready status
 * transitions. Enforces the accepted portable capability gate so components
 * with unsupported Action/Event declarations cannot become ready.
 */
export function planComponentStatusTransition(
  entry: Pick<ComponentLibraryEntry, 'builtIn' | 'status' | 'definition'>,
  nextStatus: ComponentStatus,
): ComponentStatusTransitionPlan {
  if (entry.builtIn) {
    return {
      ok: false,
      reason: '内置组件状态为只读',
      focusTab: null,
    }
  }

  if (entry.status === nextStatus) {
    return {
      ok: true,
      status: nextStatus,
      changed: false,
    }
  }

  if (nextStatus === 'ready') {
    const capability = inspectPortableUserComponentCapability(entry.definition)
    if (!capability.activatable) {
      return {
        ok: false,
        reason: `无法设为可用：${portableUserComponentCapabilityMessage(capability)}`,
        focusTab: capability.actionKeys.length > 0 ? 'actions' : 'events',
      }
    }
  }

  return {
    ok: true,
    status: nextStatus,
    changed: true,
  }
}

export function validateComponentCategoryEdit(
  entry: Pick<ComponentLibraryEntry, 'builtIn' | 'definition'>,
  rawCategory: string,
): ComponentCategoryValidation {
  if (entry.builtIn) {
    return { ok: false, reason: '内置组件分类为只读' }
  }

  const trimmed = rawCategory.trim()
  if (!trimmed) {
    return { ok: false, reason: '组件分类不能为空' }
  }

  return {
    ok: true,
    category: trimmed,
    changed: trimmed !== entry.definition.category,
  }
}

export function validateComponentTypeEdit(
  entry: Pick<ComponentLibraryEntry, 'builtIn' | 'status' | 'definition'>,
  rawType: string,
): ComponentTypeValidation {
  if (entry.builtIn) {
    return { ok: false, reason: '内置组件类型为只读' }
  }

  if (entry.status === 'ready') {
    return {
      ok: false,
      reason: '组件已设为可用，请先退回草稿后再修改类型标识',
    }
  }

  const trimmed = rawType.trim()
  if (!trimmed) {
    return { ok: false, reason: '组件类型标识不能为空' }
  }

  if (!isValidComponentTypeKey(trimmed)) {
    return {
      ok: false,
      reason: '组件类型仅支持字母、数字、点、下划线和连字符，且须以字母或数字开头',
    }
  }

  return {
    ok: true,
    type: trimmed,
    changed: trimmed !== entry.definition.type,
  }
}
