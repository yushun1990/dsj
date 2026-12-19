import {
  isComponentAttributeValue,
  isComponentPropertyValue,
  type ComponentAttributeValues,
  type ComponentDefinition,
  type ComponentPropertyFallbackValues,
} from '../component-system/definition'
import type { ComponentContract, ComponentRegistryView } from '../component-system/registry-view'
import {
  GROUP_NODE_TYPE,
  LEGACY_SCENE_VERSION,
  PREVIOUS_SCENE_VERSION,
  SCENE_VERSION,
  isGroupNode,
  type ComponentBehavior,
  type ComponentSceneNode,
  type ConnectionEndpoint,
  type ConnectionRouting,
  type DataBinding,
  type GroupSceneNode,
  type NodeTransform,
  type SceneConnection,
  type SceneDocument,
  type SceneNode,
} from './schema'
import {
  parsePersistedScadaSemantics,
  type PersistedScadaExpression,
  type PersistedScadaSemantics,
} from './scada-semantics-persistence'
import { isFiniteNumber, isRecord } from '../shared/guards'

const LEGACY_DEFAULT_BACKGROUND = '#0b1119'
const DEFAULT_EDITOR_BACKGROUND = '#edf1f5'

function parseTransform(value: unknown): NodeTransform | null {
  if (!isRecord(value)) return null

  if (
    !isFiniteNumber(value.x) ||
    !isFiniteNumber(value.y) ||
    !isFiniteNumber(value.width) ||
    !isFiniteNumber(value.height) ||
    !isFiniteNumber(value.rotation) ||
    value.width <= 0 ||
    value.height <= 0
  ) {
    return null
  }

  return {
    x: value.x,
    y: value.y,
    width: value.width,
    height: value.height,
    rotation: value.rotation,
  }
}

function isConnectionRouting(value: unknown): value is ConnectionRouting {
  return value === 'straight' || value === 'orthogonal'
}

function parseBaseNode(value: Record<string, unknown>, version: number) {
  const transform = parseTransform(value.transform)
  const parentId = version === 1
    ? null
    : value.parentId === null || typeof value.parentId === 'string'
      ? value.parentId
      : undefined

  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    parentId === undefined ||
    !transform ||
    !Array.isArray(value.bindings) ||
    !Array.isArray(value.behaviors) ||
    (value.visible !== undefined && typeof value.visible !== 'boolean') ||
    (value.locked !== undefined && typeof value.locked !== 'boolean')
  ) {
    return null
  }

  return {
    id: value.id,
    name: value.name,
    parentId,
    visible: value.visible ?? true,
    locked: value.locked ?? false,
    transform,
  }
}

function parseAttributeValues(
  definition: ComponentDefinition,
  value: Record<string, unknown>,
): ComponentAttributeValues | null {
  const attributes: ComponentAttributeValues = {}

  for (const [key, attribute] of Object.entries(definition.attributes)) {
    const candidate = key in value ? value[key] : attribute.defaultValue
    if (!isComponentAttributeValue(attribute, candidate)) return null
    attributes[key] = candidate
  }

  return attributes
}

function parsePropertyFallbackValues(
  definition: ComponentDefinition,
  value: Record<string, unknown>,
): ComponentPropertyFallbackValues | null {
  const propertyFallbacks: ComponentPropertyFallbackValues = {}

  for (const [key, property] of Object.entries(definition.properties)) {
    const candidate = key in value ? value[key] : property.defaultValue
    if (!isComponentPropertyValue(property, candidate)) return null
    propertyFallbacks[key] = candidate
  }

  return propertyFallbacks
}

function hasOnlyDeclaredKeys(
  value: Record<string, unknown>,
  definitions: Readonly<Record<string, unknown>>,
) {
  return Object.keys(value).every((key) => Object.hasOwn(definitions, key))
}

function pickDeclaredValues(
  value: Record<string, unknown>,
  definitions: Readonly<Record<string, unknown>>,
) {
  return Object.fromEntries(
    Object.keys(definitions)
      .filter((key) => Object.hasOwn(value, key))
      .map((key) => [key, value[key]]),
  )
}

function normalizeComponentAuthoredState(
  registration: ComponentContract,
  sceneVersion: number,
  attributesValue: Record<string, unknown>,
  propertyFallbacksValue: Record<string, unknown>,
): {
  attributes: ComponentAttributeValues
  propertyFallbacks: ComponentPropertyFallbackValues
} | null {
  const { definition } = registration

  let migratedAttributes: Record<string, unknown> = { ...attributesValue }
  let migratedPropertyFallbacks: Record<string, unknown> = {
    ...propertyFallbacksValue,
  }

  if (registration.migratePersistedAuthoredState) {
    try {
      const migrated = registration.migratePersistedAuthoredState({
        sceneVersion,
        attributes: migratedAttributes,
        propertyFallbacks: migratedPropertyFallbacks,
      })
      if (
        !isRecord(migrated.attributes) ||
        !isRecord(migrated.propertyFallbacks)
      ) {
        return null
      }
      migratedAttributes = { ...migrated.attributes }
      migratedPropertyFallbacks = { ...migrated.propertyFallbacks }
    } catch {
      return null
    }
  }

  if (
    !hasOnlyDeclaredKeys(migratedAttributes, definition.attributes) ||
    !hasOnlyDeclaredKeys(migratedPropertyFallbacks, definition.properties)
  ) {
    return null
  }

  const attributes = parseAttributeValues(definition, migratedAttributes)
  const propertyFallbacks = parsePropertyFallbackValues(
    definition,
    migratedPropertyFallbacks,
  )
  return attributes && propertyFallbacks
    ? { attributes, propertyFallbacks }
    : null
}

function parseComponentAuthoredState(
  registration: ComponentContract,
  value: Record<string, unknown>,
  version: number,
): {
  attributes: ComponentAttributeValues
  propertyFallbacks: ComponentPropertyFallbackValues
} | null {
  const { definition } = registration

  if (version >= SCENE_VERSION) {
    if (
      !isRecord(value.attributes) ||
      !isRecord(value.propertyFallbacks) ||
      Object.hasOwn(value, 'props') ||
      !hasOnlyDeclaredKeys(value.attributes, definition.attributes) ||
      !hasOnlyDeclaredKeys(value.propertyFallbacks, definition.properties)
    ) {
      return null
    }

    return normalizeComponentAuthoredState(
      registration,
      version,
      value.attributes,
      value.propertyFallbacks,
    )
  }

  if (!isRecord(value.props)) return null

  // Pre-v8 Scene nodes persisted one mixed `props` bag. First split only the
  // fields that still exist in the current public contract, then give the
  // component registration one explicit compatibility opportunity to translate
  // historical authored values before the current Attribute / Property schema
  // validates them. Extra legacy fields remain ignored as in the old parser.
  return normalizeComponentAuthoredState(
    registration,
    version,
    pickDeclaredValues(value.props, definition.attributes),
    pickDeclaredValues(value.props, definition.properties),
  )
}

function parseDataBindings(
  definition: ComponentDefinition,
  value: unknown[],
  version: number,
): DataBinding[] | null {
  if (version < 5) return []

  const bindings: DataBinding[] = []
  const ids = new Set<string>()
  const properties = new Set<string>()

  for (const candidate of value) {
    if (
      !isRecord(candidate) ||
      typeof candidate.id !== 'string' ||
      candidate.id.trim().length === 0 ||
      typeof candidate.property !== 'string' ||
      !isRecord(candidate.source) ||
      candidate.source.kind !== 'runtime-value' ||
      typeof candidate.source.key !== 'string' ||
      candidate.source.key.trim().length === 0
    ) {
      return null
    }

    const property = definition.properties[candidate.property]
    if (!property?.bindable) return null
    if (ids.has(candidate.id) || properties.has(candidate.property)) return null

    ids.add(candidate.id)
    properties.add(candidate.property)
    bindings.push({
      id: candidate.id,
      property: candidate.property,
      source: {
        kind: 'runtime-value',
        key: candidate.source.key,
      },
    })
  }

  return bindings
}

function parseComponentBehaviors(
  definition: ComponentDefinition,
  value: unknown[],
  version: number,
): ComponentBehavior[] | null {
  if (version < 6) return []

  const behaviors: ComponentBehavior[] = []
  const ids = new Set<string>()

  for (const candidate of value) {
    if (
      !isRecord(candidate) ||
      typeof candidate.id !== 'string' ||
      candidate.id.trim().length === 0 ||
      !isRecord(candidate.trigger) ||
      candidate.trigger.kind !== 'event' ||
      typeof candidate.trigger.event !== 'string' ||
      candidate.trigger.event.trim().length === 0 ||
      !isRecord(candidate.effect) ||
      candidate.effect.kind !== 'action' ||
      typeof candidate.effect.targetNodeId !== 'string' ||
      candidate.effect.targetNodeId.trim().length === 0 ||
      typeof candidate.effect.action !== 'string' ||
      candidate.effect.action.trim().length === 0 ||
      !definition.events[candidate.trigger.event] ||
      ids.has(candidate.id)
    ) {
      return null
    }

    ids.add(candidate.id)
    behaviors.push({
      id: candidate.id,
      trigger: {
        kind: 'event',
        event: candidate.trigger.event,
      },
      effect: {
        kind: 'action',
        targetNodeId: candidate.effect.targetNodeId,
        action: candidate.effect.action,
      },
    })
  }

  return behaviors
}

function validatePersistedExpressionComponentReferences(
  definition: ComponentDefinition,
  expression: PersistedScadaExpression,
): boolean {
  if (expression.kind === 'literal') return true

  if (expression.kind === 'reference') {
    return expression.reference.kind !== 'component-property'
      || Boolean(definition.properties[expression.reference.property])
  }

  if (expression.kind === 'unary') {
    return validatePersistedExpressionComponentReferences(
      definition,
      expression.operand,
    )
  }

  if (expression.kind === 'binary') {
    return (
      validatePersistedExpressionComponentReferences(definition, expression.left)
      && validatePersistedExpressionComponentReferences(definition, expression.right)
    )
  }

  return (
    validatePersistedExpressionComponentReferences(definition, expression.condition)
    && validatePersistedExpressionComponentReferences(definition, expression.consequent)
    && validatePersistedExpressionComponentReferences(definition, expression.alternate)
  )
}

function isComponentActionArityValid(
  definition: ComponentDefinition,
  actionName: string,
  argumentCount: number,
) {
  const action = definition.actions[actionName]
  if (!action) return false
  const parameters = action.parameters ?? []
  const required = parameters.filter((parameter) => !parameter.optional).length
  return argumentCount >= required && argumentCount <= parameters.length
}

function validatePersistedScadaComponentContract(
  definition: ComponentDefinition,
  semantics: PersistedScadaSemantics,
) {
  for (const binding of semantics.valueBindings) {
    if (
      !definition.properties[binding.targetProperty]
      || !validatePersistedExpressionComponentReferences(
        definition,
        binding.expression,
      )
    ) {
      return false
    }
  }

  for (const behavior of semantics.behaviors) {
    for (const branch of behavior.branches) {
      if (
        branch.condition
        && !validatePersistedExpressionComponentReferences(
          definition,
          branch.condition,
        )
      ) {
        return false
      }

      for (const action of branch.actions) {
        if (
          !isComponentActionArityValid(
            definition,
            action.action,
            action.arguments.length,
          )
          || action.arguments.some(
            (argument) =>
              !validatePersistedExpressionComponentReferences(
                definition,
                argument,
              ),
          )
        ) {
          return false
        }
      }
    }
  }

  for (const interaction of semantics.interactions) {
    if (
      !definition.events[interaction.event]
      || interaction.action.arguments.some(
        (argument) =>
          !validatePersistedExpressionComponentReferences(
            definition,
            argument,
          ),
      )
    ) {
      return false
    }
  }

  return true
}

function parseScadaSemantics(
  definition: ComponentDefinition,
  value: Record<string, unknown>,
  version: number,
): PersistedScadaSemantics | null | undefined {
  if (version < PREVIOUS_SCENE_VERSION) return null
  if (!Object.hasOwn(value, 'scadaSemantics')) return undefined
  if (value.scadaSemantics === null) return null

  try {
    const semantics = parsePersistedScadaSemantics(value.scadaSemantics)
    return validatePersistedScadaComponentContract(definition, semantics)
      ? semantics
      : undefined
  } catch {
    return undefined
  }
}

function parseSceneNode(
  value: unknown,
  version: number,
  registry: ComponentRegistryView,
): SceneNode | null {
  if (!isRecord(value)) return null

  // Never normalize an authored assignment or its expected members away.
  if (Object.hasOwn(value, 'source') || Object.hasOwn(value, 'members')) return null
  const base = parseBaseNode(value, version)
  if (
    !base ||
    !Array.isArray(value.bindings) ||
    !Array.isArray(value.behaviors)
  ) {
    return null
  }

  if (version >= 2 && value.type === GROUP_NODE_TYPE) {
    if (
      !isRecord(value.props) ||
      !isFiniteNumber(value.props.designWidth) ||
      !isFiniteNumber(value.props.designHeight) ||
      value.props.designWidth <= 0 ||
      value.props.designHeight <= 0 ||
      (version >= 5 && value.bindings.length > 0) ||
      (version >= 6 && value.behaviors.length > 0) ||
      (version >= PREVIOUS_SCENE_VERSION && Object.hasOwn(value, 'scadaSemantics'))
    ) {
      return null
    }

    return {
      ...base,
      type: GROUP_NODE_TYPE,
      props: {
        designWidth: value.props.designWidth,
        designHeight: value.props.designHeight,
      },
      bindings: [],
      behaviors: [],
    } satisfies GroupSceneNode
  }

  if (typeof value.type !== 'string') return null

  const registration = registry.get(value.type)
  if (!registration || registration.definition.type !== value.type) return null

  const authoredState = parseComponentAuthoredState(
    registration,
    value,
    version,
  )
  const bindings = parseDataBindings(
    registration.definition,
    value.bindings,
    version,
  )
  const behaviors = parseComponentBehaviors(
    registration.definition,
    value.behaviors,
    version,
  )
  const scadaSemantics = parseScadaSemantics(
    registration.definition,
    value,
    version,
  )

  if (!authoredState || !bindings || !behaviors || scadaSemantics === undefined) {
    return null
  }

  return {
    ...base,
    type: registration.definition.type,
    attributes: authoredState.attributes,
    propertyFallbacks: authoredState.propertyFallbacks,
    bindings,
    behaviors,
    scadaSemantics,
  } satisfies ComponentSceneNode
}

function migrateLegacyPortId(portId: string) {
  if (portId === 'inlet') return 'left-75'
  if (portId === 'outlet') return 'right-center'
  return portId
}

function parseEndpoint(value: unknown, version: number): ConnectionEndpoint | null {
  if (!isRecord(value) || typeof value.nodeId !== 'string') return null

  if (version >= 4 && typeof value.anchorId === 'string') {
    return {
      nodeId: value.nodeId,
      anchorId: value.anchorId,
    }
  }

  if (version === 3 && typeof value.portId === 'string') {
    return {
      nodeId: value.nodeId,
      anchorId: migrateLegacyPortId(value.portId),
    }
  }

  return null
}

function parseConnection(value: unknown, version: number): SceneConnection | null {
  if (!isRecord(value) || !isRecord(value.style)) return null

  const source = parseEndpoint(value.source, version)
  const target = parseEndpoint(value.target, version)

  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    !source ||
    !target ||
    !isConnectionRouting(value.routing) ||
    typeof value.style.stroke !== 'string' ||
    !isFiniteNumber(value.style.strokeWidth) ||
    value.style.strokeWidth <= 0 ||
    (value.style.dash !== 'solid' && value.style.dash !== 'dashed')
  ) {
    return null
  }

  return {
    id: value.id,
    name: value.name,
    source,
    target,
    routing: value.routing,
    style: {
      stroke: value.style.stroke,
      strokeWidth: value.style.strokeWidth,
      dash: value.style.dash,
    },
  }
}

function validateHierarchy(nodes: SceneNode[]) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  if (nodeMap.size !== nodes.length) {
    throw new Error('场景 JSON 包含重复节点 ID')
  }

  for (const node of nodes) {
    if (!node.parentId) continue

    const parent = nodeMap.get(node.parentId)
    if (!parent || !isGroupNode(parent)) {
      throw new Error('场景 JSON 包含无效分组引用')
    }

    const visited = new Set<string>([node.id])
    let currentParentId: string | null = node.parentId

    while (currentParentId) {
      if (visited.has(currentParentId)) {
        throw new Error('场景 JSON 包含循环分组关系')
      }
      visited.add(currentParentId)
      currentParentId = nodeMap.get(currentParentId)?.parentId ?? null
    }
  }
}

function validateBehaviors(
  nodes: SceneNode[],
  registry: ComponentRegistryView,
) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const behaviorIds = new Set<string>()

  for (const node of nodes) {
    if (isGroupNode(node)) continue

    for (const behavior of node.behaviors) {
      if (behaviorIds.has(behavior.id)) {
        throw new Error('场景 JSON 包含重复 Behavior ID')
      }

      behaviorIds.add(behavior.id)
      const targetNode = nodeMap.get(behavior.effect.targetNodeId)
      if (!targetNode || isGroupNode(targetNode)) {
        throw new Error('场景 JSON 包含失效 Behavior 目标组件')
      }

      const targetRegistration = registry.get(targetNode.type)
      if (!targetRegistration?.definition.actions[behavior.effect.action]) {
        throw new Error('场景 JSON 包含不存在的 Behavior 目标 Action')
      }
    }
  }
}

function hasAnchor(
  node: SceneNode,
  anchorId: string,
  registry: ComponentRegistryView,
) {
  if (isGroupNode(node)) return false
  const registration = registry.get(node.type)
  return Boolean(
    registration?.definition.anchors.some((anchor) => anchor.id === anchorId),
  )
}

function validateConnections(
  nodes: SceneNode[],
  connections: SceneConnection[],
  registry: ComponentRegistryView,
) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const connectionIds = new Set<string>()

  for (const connection of connections) {
    if (connectionIds.has(connection.id)) {
      throw new Error('场景 JSON 包含重复连线 ID')
    }

    connectionIds.add(connection.id)
    const sourceNode = nodeMap.get(connection.source.nodeId)
    const targetNode = nodeMap.get(connection.target.nodeId)
    if (!sourceNode || !targetNode) {
      throw new Error('场景 JSON 包含失效连线端点')
    }

    if (
      !hasAnchor(sourceNode, connection.source.anchorId, registry) ||
      !hasAnchor(targetNode, connection.target.anchorId, registry)
    ) {
      throw new Error('场景 JSON 包含不存在的视觉锚点')
    }
  }
}

function normalizeBackground(background: string) {
  return background.toLowerCase() === LEGACY_DEFAULT_BACKGROUND
    ? DEFAULT_EDITOR_BACKGROUND
    : background
}

/**
 * Pure Scene parser/migrator against an explicit read-only component registry.
 * This module does not import the product-wide Studio registry or renderer
 * assets, so candidate work dependencies can be preflighted without mutation.
 */
export function parseSceneDocumentWithRegistry(
  json: string,
  registry: ComponentRegistryView,
): SceneDocument {
  const value: unknown = JSON.parse(json)
  if (!isRecord(value)) {
    throw new Error('场景 JSON 格式无效或版本不受支持')
  }

  const sourceVersion = value.version
  const supportedVersion =
    sourceVersion === 1 ||
    sourceVersion === 2 ||
    sourceVersion === 3 ||
    sourceVersion === 4 ||
    sourceVersion === 5 ||
    sourceVersion === LEGACY_SCENE_VERSION ||
    sourceVersion === PREVIOUS_SCENE_VERSION ||
    sourceVersion === SCENE_VERSION

  if (
    !supportedVersion ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    !isFiniteNumber(value.width) ||
    !isFiniteNumber(value.height) ||
    value.width <= 0 ||
    value.height <= 0 ||
    typeof value.background !== 'string' ||
    !Array.isArray(value.nodes) ||
    (sourceVersion >= 3 && !Array.isArray(value.connections))
  ) {
    throw new Error('场景 JSON 格式无效或版本不受支持')
  }

  const nodes = value.nodes.map((node) =>
    parseSceneNode(node, sourceVersion, registry),
  )
  if (nodes.some((node) => node === null)) {
    throw new Error('场景 JSON 包含无效节点')
  }

  const parsedNodes = nodes as SceneNode[]
  const parsedConnections = sourceVersion >= 3
    ? (value.connections as unknown[]).map((connection) =>
        parseConnection(connection, sourceVersion),
      )
    : []
  if (parsedConnections.some((connection) => connection === null)) {
    throw new Error('场景 JSON 包含无效连线')
  }

  const connections = parsedConnections as SceneConnection[]
  validateHierarchy(parsedNodes)
  validateBehaviors(parsedNodes, registry)
  validateConnections(parsedNodes, connections, registry)

  return {
    version: SCENE_VERSION,
    id: value.id,
    name: value.name,
    width: value.width,
    height: value.height,
    background: normalizeBackground(value.background),
    nodes: parsedNodes,
    connections,
  }
}

export function serializeSceneDocumentWithRegistry(
  scene: SceneDocument,
  registry: ComponentRegistryView,
) {
  return JSON.stringify(
    parseSceneDocumentWithRegistry(JSON.stringify(scene), registry),
  )
}
