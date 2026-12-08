import { useState } from 'react'
import { ComponentInteractionSchema } from '../../../editor/ComponentInteractionSchema'
import type {
  ComponentDefinition,
  ComponentPropertyDefinition,
  ComponentPropertyKind,
  ComponentPropertyOption,
  VisualAnchorDefinition,
  VisualAnchorRole,
} from '../../../component-system/definition'
import {
  Button,
  Checkbox,
  Input,
  NumberInput,
  Select,
  Textarea,
} from '../../../ui'
import { ColorPickerInput } from '../../../editor/ColorPickerInput'
import {
  addFourSideAnchors,
  createDefaultVisualAnchor,
  updateAnchorAtIndex,
} from '../canvas/component-anchors'
import type { ContractKeyRename } from '../inspector/component-property-references'

export type ComponentContractTab = 'properties' | 'actions' | 'events' | 'anchors'

type ComponentContractEditorProps = {
  definition: ComponentDefinition
  readOnly: boolean
  portableUser: boolean
  tab: ComponentContractTab
  onChange: (definition: ComponentDefinition, rename?: ContractKeyRename) => void
}

const PROPERTY_KIND_LABELS: Array<[ComponentPropertyKind, string]> = [
  ['string', '文本'],
  ['number', '数字'],
  ['boolean', '布尔'],
  ['color', '颜色'],
  ['select', '枚举'],
]

const PROPERTY_KIND_OPTIONS = PROPERTY_KIND_LABELS.map(([value, label]) => ({ value, label }))

const ANCHOR_ROLE_LABELS: Array<[VisualAnchorRole, string]> = [
  ['neutral', '中性'],
  ['source', '仅起点'],
  ['target', '仅终点'],
  ['both', '双向'],
]

const ANCHOR_ROLE_OPTIONS = ANCHOR_ROLE_LABELS.map(([value, label]) => ({ value, label }))

const TAB_META: Record<ComponentContractTab, { eyebrow: string; title: string; description: string }> = {
  properties: {
    eyebrow: 'PUBLIC CONTRACT / PROPERTIES',
    title: '公开属性',
    description: '定义组态用户可配置或可绑定的数据入口。组件内部图层状态不应直接暴露到这里。',
  },
  actions: {
    eyebrow: 'PUBLIC CONTRACT / ACTIONS',
    title: '公开操作',
    description: 'Action 是组件声明的类型化操作请求，参数契约只读；声明不代表已有可执行实现。',
  },
  events: {
    eyebrow: 'PUBLIC CONTRACT / EVENTS',
    title: '公开事件',
    description: 'Event 描述组件发生的事件及载荷，契约只读；响应在独立交互中配置，不属于事件定义。',
  },
  anchors: {
    eyebrow: 'PUBLIC CONTRACT / ANCHORS',
    title: '视觉锚点',
    description: '定义画布连线的视觉附着点。Anchor 只表示几何连接，不承担运行时数据语义。',
  },
}

function nextUniqueKey(prefix: string, keys: readonly string[]) {
  const keySet = new Set(keys)
  let index = 1

  while (keySet.has(`${prefix}${index}`)) index += 1
  return `${prefix}${index}`
}

function defaultValueForKind(kind: ComponentPropertyKind) {
  if (kind === 'number') return 0
  if (kind === 'boolean') return false
  if (kind === 'color') return '#2563eb'
  if (kind === 'select') return 'value1'
  return ''
}

function createProperty(kind: ComponentPropertyKind = 'string'): ComponentPropertyDefinition {
  return {
    title: '新属性',
    kind,
    defaultValue: defaultValueForKind(kind),
    bindable: false,
    options: kind === 'select' ? [{ label: '选项 1', value: 'value1' }] : undefined,
  }
}

function convertPropertyKind(
  property: ComponentPropertyDefinition,
  kind: ComponentPropertyKind,
): ComponentPropertyDefinition {
  if (property.kind === kind) return property

  return {
    title: property.title,
    description: property.description,
    bindable: property.bindable,
    kind,
    defaultValue: defaultValueForKind(kind),
    options: kind === 'select' ? [{ label: '选项 1', value: 'value1' }] : undefined,
  }
}

function formatOptions(options: readonly ComponentPropertyOption[] | undefined) {
  return (options ?? []).map((option) => `${option.label}=${String(option.value)}`).join('\n')
}

function parseOptionValue(value: string): string | number {
  const trimmed = value.trim()

  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    const numeric = Number(trimmed)
    if (Number.isFinite(numeric)) return numeric
  }

  return trimmed
}

function parseOptions(value: string): ComponentPropertyOption[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf('=')
      const label = separator >= 0 ? line.slice(0, separator).trim() : line
      const rawValue = separator >= 0 ? line.slice(separator + 1) : line

      return {
        label: label || rawValue.trim(),
        value: parseOptionValue(rawValue),
      }
    })
}

function replaceRecordKey<T>(
  record: Readonly<Record<string, T>>,
  oldKey: string,
  nextKey: string,
) {
  const normalized = nextKey.trim()

  if (!normalized || (normalized !== oldKey && record[normalized])) return record

  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key === oldKey ? normalized : key, value]),
  ) as Record<string, T>
}

function ContractKeyInput({
  value,
  disabled,
  ariaLabel,
  onCommit,
}: {
  value: string
  disabled: boolean
  ariaLabel?: string
  onCommit: (value: string) => boolean | void
}) {
  return (
    <Input
      key={value}
      defaultValue={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onBlur={(event) => {
        if (onCommit(event.target.value) === false) {
          event.currentTarget.value = value
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}

function PropertyDefaultEditor({
  property,
  disabled,
  onChange,
}: {
  property: ComponentPropertyDefinition
  disabled: boolean
  onChange: (value: ComponentPropertyDefinition['defaultValue']) => void
}) {
  if (property.kind === 'boolean') {
    return (
      <Checkbox
        className="contract-checkbox"
        checked={Boolean(property.defaultValue)}
        disabled={disabled}
        label="默认开启"
        onCheckedChange={onChange}
      />
    )
  }

  if (property.kind === 'number') {
    return (
      <NumberInput
        value={typeof property.defaultValue === 'number' ? property.defaultValue : 0}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    )
  }

  if (property.kind === 'color') {
    return (
      <ColorPickerInput
        value={typeof property.defaultValue === 'string' ? property.defaultValue : '#2563eb'}
        disabled={disabled}
        ariaLabel="Property 默认颜色值"
        placeholder="transparent"
        clearValue="transparent"
        onChange={(val) => onChange(val)}
      />
    )
  }

  if (property.kind === 'select') {
    return (
      <Select
        value={String(property.defaultValue ?? '')}
        disabled={disabled}
        ariaLabel="Property 默认枚举值"
        options={(property.options ?? []).map((option) => ({
          value: String(option.value),
          label: option.label,
        }))}
        onValueChange={(value) => {
          const option = property.options?.find(
            (candidate) => String(candidate.value) === value,
          )
          onChange(option?.value ?? value)
        }}
      />
    )
  }

  return (
    <Input
      value={typeof property.defaultValue === 'string' ? property.defaultValue : ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function InteractionContractView({
  kind,
  emptyLabel,
  definition,
  readOnly,
  portableUser,
  onRemove,
}: {
  kind: 'action' | 'event'
  emptyLabel: string
  definition: ComponentDefinition
  readOnly: boolean
  portableUser: boolean
  onRemove: (key: string) => void
}) {
  const items = kind === 'action' ? definition.actions : definition.events
  const label = kind === 'action' ? '操作（Action）' : '事件（Event）'

  return (
    <div className="contract-list">
      {portableUser && (
        <div className="component-methods-status-banner" role="status">
          当前可移植用户组件仅支持 Attribute / Property 驱动的声明式视觉规则与动画，
          不提供公开{label}的新增、编辑或执行能力。旧声明仅供只读查看或删除；
          需清理全部 Action/Event 声明后才符合激活、导出与发布的能力边界。
        </div>
      )}
      {Object.entries(items).map(([key, item]) => (
        <article className="contract-item" key={key}>
          <div className="contract-item-head">
            <strong>{item.title || key}</strong>
            {portableUser && !readOnly && (
              <Button variant="ghost" size="small" onClick={() => onRemove(key)}>
                删除
              </Button>
            )}
          </div>
          <div className="contract-method-action-row">
            <code className="contract-method-signature">{key}</code>
            <span className="component-methods-count-hint">
              {portableUser ? '旧声明 · 不可激活' : '可信内置契约 · 只读'}
            </span>
          </div>
          {item.description && (
            <p className="contract-method-description">{item.description}</p>
          )}
          {kind === 'action' ? (
            <ComponentInteractionSchema kind="action" definition={definition.actions[key]} />
          ) : (
            <ComponentInteractionSchema kind="event" definition={definition.events[key]} />
          )}
        </article>
      ))}
      {Object.keys(items).length === 0 && <div className="contract-empty">{emptyLabel}</div>}
    </div>
  )
}

export function ComponentContractEditor({
  definition,
  readOnly,
  portableUser,
  tab,
  onChange,
}: ComponentContractEditorProps) {
  const meta = TAB_META[tab]
  const [anchorError, setAnchorError] = useState('')

  function updateProperty(key: string, property: ComponentPropertyDefinition) {
    onChange({
      ...definition,
      properties: { ...definition.properties, [key]: property },
    })
  }

  function removeProperty(key: string) {
    const next = { ...definition.properties }
    delete next[key]
    onChange({ ...definition, properties: next })
  }

  function renameProperty(oldKey: string, nextKey: string) {
    const properties = replaceRecordKey(definition.properties, oldKey, nextKey)
    const normalized = nextKey.trim()
    if (properties === definition.properties || normalized === oldKey) return
    onChange({
      ...definition,
      properties,
    }, { previousKey: oldKey, nextKey: normalized })
  }

  function addProperty() {
    const key = nextUniqueKey('property', Object.keys(definition.properties))
    onChange({
      ...definition,
      properties: { ...definition.properties, [key]: createProperty() },
    })
  }

  function removeAction(key: string) {
    const next = { ...definition.actions }
    delete next[key]
    onChange({ ...definition, actions: next })
  }

  function removeEvent(key: string) {
    const next = { ...definition.events }
    delete next[key]
    onChange({ ...definition, events: next })
  }

  function updateAnchor(index: number, patch: Partial<VisualAnchorDefinition>): boolean {
    const result = updateAnchorAtIndex(definition.anchors, index, patch)
    if (!result.ok) {
      setAnchorError(result.reason)
      return false
    }
    setAnchorError('')
    if (result.changed) {
      onChange({
        ...definition,
        anchors: result.anchors,
      })
    }
    return true
  }

  function removeAnchor(index: number) {
    setAnchorError('')
    onChange({
      ...definition,
      anchors: definition.anchors.filter((_, candidateIndex) => candidateIndex !== index),
    })
  }

  function addAnchor() {
    setAnchorError('')
    onChange({
      ...definition,
      anchors: [
        ...definition.anchors,
        createDefaultVisualAnchor(definition.anchors),
      ],
    })
  }

  function addStandardFourAnchors() {
    setAnchorError('')
    const nextAnchors = addFourSideAnchors(definition.anchors)
    if (nextAnchors.length === definition.anchors.length) return
    onChange({
      ...definition,
      anchors: nextAnchors,
    })
  }

  return (
    <section className="component-workspace-card component-contract-card">
      <div className="component-form-heading">
        <span>{meta.eyebrow}</span>
        <h1>{meta.title}</h1>
        <p>{meta.description}</p>
      </div>

      {tab === 'properties' && (
        <div className="contract-list">
          {Object.entries(definition.properties).map(([key, property]) => (
            <article className="contract-item" key={key}>
              <div className="contract-item-head">
                <strong>{property.title || key}</strong>
                {!readOnly && (
                  <Button variant="ghost" size="small" onClick={() => removeProperty(key)}>
                    删除
                  </Button>
                )}
              </div>
              <div className="contract-grid">
                <label>
                  <span>Key</span>
                  <ContractKeyInput
                    value={key}
                    disabled={readOnly}
                    onCommit={(nextKey) => renameProperty(key, nextKey)}
                  />
                </label>
                <label>
                  <span>标题</span>
                  <Input
                    value={property.title}
                    disabled={readOnly}
                    onChange={(event) => updateProperty(key, { ...property, title: event.target.value })}
                  />
                </label>
                <label>
                  <span>类型</span>
                  <Select
                    value={property.kind}
                    disabled={readOnly}
                    ariaLabel={`${property.title || key} Property 类型`}
                    options={PROPERTY_KIND_OPTIONS}
                    onValueChange={(value) => updateProperty(
                      key,
                      convertPropertyKind(property, value as ComponentPropertyKind),
                    )}
                  />
                </label>
                <label>
                  <span>默认值</span>
                  <PropertyDefaultEditor
                    property={property}
                    disabled={readOnly}
                    onChange={(defaultValue) => updateProperty(key, { ...property, defaultValue })}
                  />
                </label>
              </div>

              {property.kind === 'select' && (
                <label className="contract-block-field">
                  <span>枚举选项（每行 `标题=值`，纯数字值会保存为 number）</span>
                  <Textarea
                    rows={4}
                    value={formatOptions(property.options)}
                    disabled={readOnly}
                    onChange={(event) => {
                      const options = parseOptions(event.target.value)
                      const currentDefaultValid = options.some(
                        (option) => option.value === property.defaultValue,
                      )
                      updateProperty(key, {
                        ...property,
                        options,
                        defaultValue: currentDefaultValid
                          ? property.defaultValue
                          : options[0]?.value ?? '',
                      })
                    }}
                  />
                </label>
              )}

              <div className="contract-inline-row">
                <Checkbox
                  className="contract-checkbox"
                  checked={Boolean(property.bindable)}
                  disabled={readOnly}
                  label="允许 SCADA 数据绑定"
                  onCheckedChange={(checked) => updateProperty(key, {
                    ...property,
                    bindable: checked,
                  })}
                />
              </div>

              <label className="contract-block-field">
                <span>说明</span>
                <Textarea
                  rows={2}
                  value={property.description ?? ''}
                  disabled={readOnly}
                  onChange={(event) => updateProperty(key, {
                    ...property,
                    description: event.target.value,
                  })}
                />
              </label>
            </article>
          ))}
          {Object.keys(definition.properties).length === 0 && (
            <div className="contract-empty">尚未定义公开 Property。</div>
          )}
          {!readOnly && (
            <Button variant="soft" size="small" className="contract-add-button" onClick={addProperty}>
              + 添加属性
            </Button>
          )}
        </div>
      )}

      {tab === 'actions' && (
        <InteractionContractView
          kind="action"
          emptyLabel="未声明公开操作（Action）。"
          definition={definition}
          readOnly={readOnly}
          portableUser={portableUser}
          onRemove={removeAction}
        />
      )}

      {tab === 'events' && (
        <InteractionContractView
          kind="event"
          emptyLabel="未声明公开事件（Event）。"
          definition={definition}
          readOnly={readOnly}
          portableUser={portableUser}
          onRemove={removeEvent}
        />
      )}

      {tab === 'anchors' && (
        <div className="contract-list">
          {anchorError && (
            <div className="contract-anchor-error" role="alert">
              {anchorError}
            </div>
          )}
          {definition.anchors.map((anchor, index) => (
            <article className="contract-item" key={`${anchor.id}:${index}`}>
              <div className="contract-item-head">
                <strong>{anchor.title || anchor.id}</strong>
                {!readOnly && (
                  <Button variant="ghost" size="small" onClick={() => removeAnchor(index)}>
                    删除
                  </Button>
                )}
              </div>
              <div className="contract-grid contract-grid-three">
                <label>
                  <span>ID</span>
                  <ContractKeyInput
                    value={anchor.id}
                    disabled={readOnly}
                    ariaLabel={`${anchor.id} 锚点 ID`}
                    onCommit={(nextId) => updateAnchor(index, { id: nextId })}
                  />
                </label>
                <label>
                  <span>标题</span>
                  <Input
                    value={anchor.title}
                    disabled={readOnly}
                    aria-label={`${anchor.id} 锚点标题`}
                    onChange={(event) => updateAnchor(index, { title: event.target.value })}
                  />
                </label>
                <label>
                  <span>角色</span>
                  <Select
                    value={anchor.role ?? 'neutral'}
                    disabled={readOnly}
                    ariaLabel={`${anchor.title || anchor.id} 锚点角色`}
                    options={ANCHOR_ROLE_OPTIONS}
                    onValueChange={(value) => updateAnchor(index, {
                      role: value as VisualAnchorRole,
                    })}
                  />
                </label>
                <label>
                  <span>位置 X (0..1)</span>
                  <NumberInput
                    min="0"
                    max="1"
                    step="0.05"
                    aria-label={`${anchor.id} 位置 X`}
                    value={anchor.position.x}
                    disabled={readOnly}
                    onChange={(event) => {
                      const nextX = Number(event.target.value)
                      if (event.target.value !== '' && Number.isFinite(nextX)) {
                        updateAnchor(index, {
                          position: { ...anchor.position, x: nextX },
                        })
                      }
                    }}
                  />
                </label>
                <label>
                  <span>位置 Y (0..1)</span>
                  <NumberInput
                    min="0"
                    max="1"
                    step="0.05"
                    aria-label={`${anchor.id} 位置 Y`}
                    value={anchor.position.y}
                    disabled={readOnly}
                    onChange={(event) => {
                      const nextY = Number(event.target.value)
                      if (event.target.value !== '' && Number.isFinite(nextY)) {
                        updateAnchor(index, {
                          position: { ...anchor.position, y: nextY },
                        })
                      }
                    }}
                  />
                </label>
                <label>
                  <span>吸附半径</span>
                  <NumberInput
                    min="1"
                    aria-label={`${anchor.id} 吸附半径`}
                    value={anchor.snapRadius ?? 24}
                    disabled={readOnly}
                    onChange={(event) => {
                      const nextRadius = Number(event.target.value)
                      if (Number.isFinite(nextRadius) && nextRadius > 0) {
                        updateAnchor(index, { snapRadius: nextRadius })
                      }
                    }}
                  />
                </label>
                <label>
                  <span>方向 X</span>
                  <NumberInput
                    step="0.1"
                    aria-label={`${anchor.id} 方向 X`}
                    value={anchor.outward.x}
                    disabled={readOnly}
                    onChange={(event) => {
                      const nextX = Number(event.target.value)
                      if (event.target.value !== '' && Number.isFinite(nextX)) {
                        updateAnchor(index, {
                          outward: { ...anchor.outward, x: nextX },
                        })
                      }
                    }}
                  />
                </label>
                <label>
                  <span>方向 Y</span>
                  <NumberInput
                    step="0.1"
                    aria-label={`${anchor.id} 方向 Y`}
                    value={anchor.outward.y}
                    disabled={readOnly}
                    onChange={(event) => {
                      const nextY = Number(event.target.value)
                      if (event.target.value !== '' && Number.isFinite(nextY)) {
                        updateAnchor(index, {
                          outward: { ...anchor.outward, y: nextY },
                        })
                      }
                    }}
                  />
                </label>
                <label>
                  <span>连接类别（逗号分隔）</span>
                  <Input
                    aria-label={`${anchor.id} 连接类别`}
                    value={(anchor.kinds ?? []).join(', ')}
                    disabled={readOnly}
                    onChange={(event) => updateAnchor(index, {
                      kinds: event.target.value
                        .split(',')
                        .map((kind) => kind.trim())
                        .filter(Boolean),
                    })}
                  />
                </label>
              </div>
            </article>
          ))}
          {definition.anchors.length === 0 && (
            <div className="contract-empty">尚未定义连接点（Visual Anchor）。添加后可在“图形化设计”画布上直接拖拽定位，并在 SCADA 场景中进行连线。</div>
          )}
          {!readOnly && (
            <div className="contract-action-bar">
              <Button variant="soft" size="small" className="contract-add-button" onClick={addAnchor}>
                + 添加连接点
              </Button>
              <Button variant="secondary" size="small" className="contract-add-button" onClick={addStandardFourAnchors}>
                + 添加四向连接点
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
