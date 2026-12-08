import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CollapsibleInspectorGroup } from '../../../editor/CollapsibleInspectorGroup'
import type {
  ComponentAttributeValues,
  ComponentDefinition,
  ComponentProps,
} from '../../../component-system/definition'
import type {
  ComponentLibraryEntry,
  ComponentStatus,
} from '../../../persistence/component-library-storage'
import {
  Input,
  NumberInput,
  Select,
  Tabs,
  Textarea,
  type StudioTabItem,
} from '../../../ui'
import type { ContractKeyRename } from '../inspector/component-property-references'
import type { ComponentWorkbenchMode } from '../layers/ComponentVisualTreeEditor'
import {
  COMPONENT_STATUS_OPTIONS,
  validateComponentCategoryEdit,
  validateComponentTypeEdit,
} from './component-authoring-lifecycle'
import { ComponentAttributeContractEditor } from './ComponentAttributeContractEditor'
import { ComponentContractEditor } from './ComponentContractEditor'
import { ComponentPreviewValues } from './ComponentPreviewValues'
import { ComponentPropertyContractEditor } from './ComponentPropertyContractEditor'

export type ComponentInspectorTab = 'properties' | 'anchors' | 'actions' | 'events'

const TRUSTED_INSPECTOR_TABS: Array<StudioTabItem<ComponentInspectorTab>> = [
  { value: 'properties', label: '属性' },
  { value: 'anchors', label: '连接点' },
  { value: 'actions', label: '操作' },
  { value: 'events', label: '事件' },
]

const PORTABLE_INSPECTOR_TABS: Array<StudioTabItem<ComponentInspectorTab>> = [
  { value: 'properties', label: '属性' },
  { value: 'anchors', label: '连接点' },
  { value: 'actions', label: '操作（未开放）' },
  { value: 'events', label: '事件（未开放）' },
]

export type ComponentDefinitionPageProps = {
  component: ComponentLibraryEntry
  mode: ComponentWorkbenchMode
  workPage: 'canvas' | 'definition'
  builtInReadOnly: boolean
  editingDisabled: boolean
  portableActivatable: boolean
  inspectorTab: ComponentInspectorTab
  onInspectorTabChange: (tab: ComponentInspectorTab) => void
  previewAttributes: ComponentAttributeValues
  previewProps: ComponentProps
  previewHasOverrides: boolean
  onPreviewAttributesChange: (values: ComponentAttributeValues) => void
  onPreviewPropsChange: (values: ComponentProps) => void
  onResetPreviewValues: () => void
  onUpdateStatus: (nextStatus: ComponentStatus) => void
  onUpdateDefinition: (nextDefinition: ComponentDefinition, rename?: ContractKeyRename) => void
  onUpdateDefinitionField: <K extends keyof ComponentDefinition>(
    key: K,
    value: ComponentDefinition[K],
  ) => void
  onUpdateSize: (key: keyof ComponentDefinition['size'], value: number) => void
  onCommitTransaction: () => void
  onCancelTransaction: () => void
}

export function ComponentDefinitionPage({
  component,
  mode,
  workPage,
  builtInReadOnly,
  editingDisabled,
  portableActivatable,
  inspectorTab,
  onInspectorTabChange,
  previewAttributes,
  previewProps,
  previewHasOverrides,
  onPreviewAttributesChange,
  onPreviewPropsChange,
  onResetPreviewValues,
  onUpdateStatus,
  onUpdateDefinition,
  onUpdateDefinitionField,
  onUpdateSize,
  onCommitTransaction,
  onCancelTransaction,
}: ComponentDefinitionPageProps) {
  const { definition } = component
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(definition.title)
  const [isEditingDesc, setIsEditingDesc] = useState(false)
  const [descDraft, setDescDraft] = useState(definition.description ?? '')
  const [categoryDraft, setCategoryDraft] = useState(definition.category)
  const [typeDraft, setTypeDraft] = useState(definition.type)
  const [metaError, setMetaError] = useState('')
  const metaCancelRef = useRef<'category' | 'type' | null>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const descInputRef = useRef<HTMLTextAreaElement>(null)

  const statusOptions = useMemo(
    () =>
      COMPONENT_STATUS_OPTIONS.map((option) => ({
        ...option,
        disabled:
          option.value === 'ready' &&
          !builtInReadOnly &&
          !portableActivatable,
      })),
    [builtInReadOnly, portableActivatable],
  )

  useEffect(() => {
    setTitleDraft(definition.title)
  }, [definition.title])

  useEffect(() => {
    setDescDraft(definition.description ?? '')
  }, [definition.description])

  useEffect(() => {
    setCategoryDraft(definition.category)
    setMetaError('')
  }, [definition.category])

  useEffect(() => {
    setTypeDraft(definition.type)
    setMetaError('')
  }, [definition.type])

  useEffect(() => {
    setMetaError('')
  }, [component.status])

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus()
      titleInputRef.current.select()
    }
  }, [isEditingTitle])

  useEffect(() => {
    if (isEditingDesc && descInputRef.current) {
      descInputRef.current.focus()
      descInputRef.current.select()
    }
  }, [isEditingDesc])

  const commitTitle = useCallback(() => {
    const trimmed = titleDraft.trim()
    if (trimmed && trimmed !== definition.title) {
      onUpdateDefinitionField('title', trimmed)
    } else {
      setTitleDraft(definition.title)
    }
    onCommitTransaction()
    setIsEditingTitle(false)
  }, [definition.title, onCommitTransaction, onUpdateDefinitionField, titleDraft])

  const commitDesc = useCallback(() => {
    const trimmed = descDraft.trim()
    if (trimmed !== (definition.description ?? '')) {
      onUpdateDefinitionField('description', trimmed)
    } else {
      setDescDraft(definition.description ?? '')
    }
    onCommitTransaction()
    setIsEditingDesc(false)
  }, [descDraft, definition.description, onCommitTransaction, onUpdateDefinitionField])

  function commitCategory() {
    if (metaCancelRef.current === 'category') {
      metaCancelRef.current = null
      return
    }
    const validation = validateComponentCategoryEdit(component, categoryDraft)
    if (!validation.ok) {
      setCategoryDraft(definition.category)
      setMetaError(validation.reason)
      return
    }
    setMetaError('')
    setCategoryDraft(validation.category)
    if (validation.changed) {
      onUpdateDefinitionField('category', validation.category)
    }
  }

  function commitType() {
    if (metaCancelRef.current === 'type') {
      metaCancelRef.current = null
      return
    }
    const validation = validateComponentTypeEdit(component, typeDraft)
    if (!validation.ok) {
      setTypeDraft(definition.type)
      setMetaError(validation.reason)
      return
    }
    setMetaError('')
    setTypeDraft(validation.type)
    if (validation.changed) {
      onUpdateDefinitionField('type', validation.type)
    }
  }

  return (
    <section className="component-definition-page component-semantic-inspector" aria-label="组件定义工作页">
      <div className="component-root-inspector">
        <header className="component-definition-header">
          <div className="component-definition-header-title-row">
            {isEditingTitle ? (
              <div className="component-definition-title-edit-form">
                <Input
                  ref={titleInputRef}
                  autoFocus
                  value={titleDraft}
                  disabled={editingDisabled}
                  aria-label="组件名称"
                  placeholder="输入组件名称"
                  className="component-definition-title-input"
                  onChange={(event) => setTitleDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      commitTitle()
                    } else if (event.key === 'Escape') {
                      event.preventDefault()
                      setTitleDraft(definition.title)
                      onCancelTransaction()
                      setIsEditingTitle(false)
                    }
                  }}
                  onBlur={commitTitle}
                />
              </div>
            ) : (
              <div className="component-definition-title-display">
                <span
                  className="component-definition-title-text"
                  title={editingDisabled ? undefined : `${definition.title || '未命名组件'}（点击编辑名称）`}
                  onClick={() => {
                    if (!editingDisabled) {
                      setTitleDraft(definition.title)
                      setIsEditingTitle(true)
                    }
                  }}
                >
                  {definition.title || '未命名组件'}
                </span>
              </div>
            )}

            <div className="component-definition-status-wrapper">
              {builtInReadOnly ? (
                <span
                  className="component-status-badge status-ready"
                  title="内置只读组件"
                >
                  内置
                </span>
              ) : (
                <Select
                  value={component.status}
                  disabled={editingDisabled}
                  ariaLabel="组件状态"
                  className={`component-status-select status-${component.status}`}
                  options={statusOptions}
                  onValueChange={(nextValue) => onUpdateStatus(nextValue as ComponentStatus)}
                />
              )}
            </div>
          </div>

          <div className="component-definition-desc-row">
            {isEditingDesc ? (
              <div className="component-definition-desc-edit-form">
                <Textarea
                  ref={descInputRef}
                  autoFocus
                  rows={3}
                  value={descDraft}
                  disabled={editingDisabled}
                  aria-label="组件说明"
                  placeholder="输入组件说明"
                  className="component-definition-desc-textarea"
                  onChange={(event) => setDescDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                      event.preventDefault()
                      commitDesc()
                    } else if (event.key === 'Escape') {
                      event.preventDefault()
                      setDescDraft(definition.description ?? '')
                      onCancelTransaction()
                      setIsEditingDesc(false)
                    }
                  }}
                  onBlur={commitDesc}
                />
              </div>
            ) : (
              <div
                className="component-definition-desc-display"
                onClick={() => {
                  if (!editingDisabled) {
                    setDescDraft(definition.description ?? '')
                    setIsEditingDesc(true)
                  }
                }}
              >
                <p
                  className={`component-definition-desc-text ${!definition.description?.trim() ? 'is-empty' : ''}`}
                  title={editingDisabled ? undefined : definition.description?.trim() ? `${definition.description}（点击编辑说明）` : '点击编辑说明'}
                >
                  {definition.description?.trim() || '\u00A0'}
                </p>
              </div>
            )}
          </div>

          <div className="component-definition-meta-row" aria-label="组件标识与分类">
            <label className="component-definition-meta-field">
              <span>分类</span>
              {builtInReadOnly ? (
                <span className="component-definition-meta-readonly">{definition.category}</span>
              ) : (
                <Input
                  value={categoryDraft}
                  disabled={editingDisabled}
                  aria-label="组件分类"
                  placeholder="例如：阀门 / 泵 / 自定义"
                  className="component-definition-meta-input"
                  onChange={(event) => {
                    setCategoryDraft(event.target.value)
                    if (metaError) setMetaError('')
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      commitCategory()
                      event.currentTarget.blur()
                    } else if (event.key === 'Escape') {
                      event.preventDefault()
                      event.stopPropagation()
                      metaCancelRef.current = 'category'
                      setCategoryDraft(definition.category)
                      setMetaError('')
                      onCancelTransaction()
                      event.currentTarget.blur()
                    }
                  }}
                  onBlur={commitCategory}
                />
              )}
            </label>

            <label className="component-definition-meta-field component-definition-meta-field-type">
              <span>类型</span>
              {!editingDisabled && component.status === 'draft' ? (
                <Input
                  value={typeDraft}
                  aria-label="组件类型"
                  placeholder="custom.my-component"
                  className="component-definition-meta-input component-definition-meta-type-input"
                  onChange={(event) => {
                    setTypeDraft(event.target.value)
                    if (metaError) setMetaError('')
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      commitType()
                      event.currentTarget.blur()
                    } else if (event.key === 'Escape') {
                      event.preventDefault()
                      event.stopPropagation()
                      metaCancelRef.current = 'type'
                      setTypeDraft(definition.type)
                      setMetaError('')
                      onCancelTransaction()
                      event.currentTarget.blur()
                    }
                  }}
                  onBlur={commitType}
                />
              ) : (
                <code
                  className="component-definition-meta-code"
                  title={
                    builtInReadOnly
                      ? '内置组件类型标识为只读'
                      : component.status === 'ready'
                        ? '组件处于可用状态时锁定类型标识；如需修改请先退回草稿'
                        : definition.type
                  }
                >
                  {definition.type}
                </code>
              )}
            </label>
          </div>
          {metaError && (
            <p className="component-definition-meta-error" role="alert">
              {metaError}
            </p>
          )}

          {builtInReadOnly && (
            <div className="component-readonly-note">
              内置组件可查看配置与预览，不能在这里修改内部图形。
            </div>
          )}

          {!builtInReadOnly && !portableActivatable && (
            <p className="component-inspector-help" role="status">
              当前含有旧 Action/Event 声明，不能激活、导出或发布。请在“操作（未开放）”或“事件（未开放）”页删除这些声明。
            </p>
          )}
        </header>

        <div className="component-definition-page-tabs">
          <Tabs
            value={inspectorTab}
            items={builtInReadOnly ? TRUSTED_INSPECTOR_TABS : PORTABLE_INSPECTOR_TABS}
            onValueChange={onInspectorTabChange}
            ariaLabel="组件定义配置"
            className="component-inspector-tabs underline-tabs"
          />
        </div>

        {inspectorTab === 'properties' && (
          <div className="property-section-list component-root-inspector-body">
            {mode === 'preview' && workPage === 'definition' && component.visual.mode === 'composite' && (
              <CollapsibleInspectorGroup title="预览数据">
                <ComponentPreviewValues
                  definition={definition}
                  values={previewProps}
                  onChange={onPreviewPropsChange}
                  attributeValues={previewAttributes}
                  onAttributeChange={onPreviewAttributesChange}
                  hasOverrides={previewHasOverrides}
                  onReset={onResetPreviewValues}
                />
              </CollapsibleInspectorGroup>
            )}

            <CollapsibleInspectorGroup title="静态属性" className="component-root-public-attributes">
              <p className="component-inspector-help">
                放入组态画布后可配置的固定参数，例如运行色、报警色和显示精度。
              </p>
              <div className="component-static-size-block">
                <div className="property-grid component-definition-size-grid">
                  {([
                    ['defaultWidth', 'W', '默认宽 (Default Width)'],
                    ['defaultHeight', 'H', '默认高 (Default Height)'],
                    ['minWidth', 'Min W', '最小宽 (Min Width)'],
                    ['minHeight', 'Min H', '最小高 (Min Height)'],
                  ] as Array<[keyof ComponentDefinition['size'], string, string]>).map(([field, label, title]) => (
                    <label key={field} className="property-field compact" title={title}>
                      <span>{label}</span>
                      <NumberInput
                        min="1"
                        value={definition.size[field]}
                        disabled={editingDisabled}
                        onChange={(event) => onUpdateSize(field, Number(event.target.value))}
                      />
                    </label>
                  ))}
                </div>
              </div>

              <ComponentAttributeContractEditor
                definition={definition}
                readOnly={editingDisabled}
                onChange={onUpdateDefinition}
              />
            </CollapsibleInspectorGroup>

            <CollapsibleInspectorGroup title="运行属性" className="component-root-public-properties">
              <p className="component-inspector-help">
                可绑定设备数据的运行值，例如开关状态、温度和液位。未绑定时使用配置的默认值。
              </p>
              <ComponentPropertyContractEditor
                definition={definition}
                readOnly={editingDisabled}
                onChange={onUpdateDefinition}
              />
            </CollapsibleInspectorGroup>
          </div>
        )}

        {inspectorTab === 'anchors' && (
          <ComponentContractEditor
            definition={definition}
            readOnly={editingDisabled}
            portableUser={!builtInReadOnly}
            tab="anchors"
            onChange={onUpdateDefinition}
          />
        )}

        {inspectorTab === 'actions' && (
          <ComponentContractEditor
            definition={definition}
            readOnly={editingDisabled}
            portableUser={!builtInReadOnly}
            tab="actions"
            onChange={onUpdateDefinition}
          />
        )}

        {inspectorTab === 'events' && (
          <ComponentContractEditor
            definition={definition}
            readOnly={editingDisabled}
            portableUser={!builtInReadOnly}
            tab="events"
            onChange={onUpdateDefinition}
          />
        )}
      </div>
    </section>
  )
}
