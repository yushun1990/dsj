import type {
  ComponentDefinition,
  ComponentPropertyDefinition,
  ComponentScalarValue,
} from '../../../component-system/definition'
import type { ComponentVisualDefinition } from '../../../component-system/visual'
import type {
  VisualRule,
  VisualRuleOperator,
  VisualRuleTargetField,
} from '../../../component-system/visualRules'
import { Button, Checkbox, Input, NumberInput, Select } from '../../../ui'
import { ColorPickerInput } from '../../../editor/ColorPickerInput'
import {
  listManagedSvgRuleTargets,
  managedSvgRuleTargetLabel,
  selectedManagedSvgRuleTagId,
} from './component-managed-svg-rule-target'
import {
  setComponentManagedSvgSelection,
  useComponentManagedSvgSelection,
} from '../svg-editor/component-managed-svg-selection'
import {
  VISUAL_RULE_OPERATOR_LABELS,
  VISUAL_RULE_TARGET_LABELS,
  appendVisualRule,
  compatibleRuleValueSources,
  moveVisualRuleInLayer,
  removeVisualRuleFromVisual,
  ruleOperatorOptionsForProperty,
  setVisualRuleValueSourceMode,
  updateVisualRuleInVisual,
  visualRuleTargetOptions,
  type VisualRuleValueSourceMode,
} from './component-visual-rules-authoring'

type ComponentVisualRuleEditorProps = {
  definition: ComponentDefinition
  visual: ComponentVisualDefinition
  layerId: string
  readOnly: boolean
  onChange: (visual: ComponentVisualDefinition) => void
  onNavigateToProperties?: () => void
}

const FONT_STYLE_OPTIONS = [
  { value: 'normal', label: '常规' },
  { value: 'bold', label: '粗体' },
  { value: 'italic', label: '斜体' },
  { value: 'bold italic', label: '粗斜体' },
]

const ALIGN_OPTIONS = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中' },
  { value: 'right', label: '右对齐' },
]

const VERTICAL_ALIGN_OPTIONS = [
  { value: 'top', label: '顶部' },
  { value: 'middle', label: '居中' },
  { value: 'bottom', label: '底部' },
]

const ASSET_FIT_OPTIONS = [
  { value: 'stretch', label: '拉伸' },
  { value: 'contain', label: '适应' },
  { value: 'cover', label: '裁切填充' },
]

const SVG_THEME_STATE_OPTIONS = [
  { value: 'running', label: '运行态 (绿)' },
  { value: 'alarm', label: '报警态 (红)' },
  { value: 'warning', label: '预警态 (黄)' },
  { value: 'standby', label: '待机态 (蓝)' },
  { value: 'offline', label: '离线态 (灰)' },
  { value: 'default', label: '默认原色' },
]

const COLOR_TARGETS = new Set<VisualRuleTargetField>([
  'style.fill',
  'style.stroke',
  'style.backgroundColor',
  'style.borderColor',
])

const NUMERIC_TARGETS = new Set<VisualRuleTargetField>([
  'opacity',
  'transform.x',
  'transform.y',
  'transform.width',
  'transform.height',
  'transform.rotation',
  'transform.scaleX',
  'transform.scaleY',
  'style.strokeWidth',
  'style.borderWidth',
  'style.fontSize',
  'style.lineHeight',
])

function PropertyCompareEditor({
  property,
  value,
  disabled,
  ariaLabel,
  onChange,
}: {
  property: ComponentPropertyDefinition
  value: ComponentScalarValue
  disabled: boolean
  ariaLabel: string
  onChange: (value: ComponentScalarValue) => void
}) {
  if (property.kind === 'boolean') {
    return (
      <Checkbox
        checked={Boolean(value)}
        disabled={disabled}
        label={value ? 'true' : 'false'}
        onCheckedChange={onChange}
      />
    )
  }

  if (property.kind === 'number') {
    return (
      <NumberInput
        value={typeof value === 'number' ? value : 0}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (event.target.value !== '' && Number.isFinite(next)) {
            onChange(next)
          }
        }}
      />
    )
  }

  if (property.kind === 'select') {
    return (
      <Select
        value={String(value ?? '')}
        disabled={disabled}
        ariaLabel={ariaLabel}
        options={(property.options ?? []).map((option) => ({
          value: String(option.value),
          label: option.label,
        }))}
        onValueChange={(next) => {
          const option = property.options?.find((candidate) => String(candidate.value) === next)
          onChange(option?.value ?? next)
        }}
      />
    )
  }

  if (property.kind === 'color') {
    return (
      <ColorPickerInput
        value={typeof value === 'string' ? value : '#10b981'}
        disabled={disabled}
        ariaLabel={ariaLabel}
        onChange={onChange}
      />
    )
  }

  return (
    <Input
      value={typeof value === 'string' ? value : ''}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function RuleTargetLiteralEditor({
  ruleId,
  target,
  value,
  disabled,
  onChange,
}: {
  ruleId: string
  target: VisualRuleTargetField
  value: ComponentScalarValue
  disabled: boolean
  onChange: (value: ComponentScalarValue) => void
}) {
  const ariaLabel = `${ruleId} 目标值`

  if (target === 'visible' || target === 'style.borderVisible') {
    return (
      <Checkbox
        checked={Boolean(value)}
        disabled={disabled}
        label={value ? '显示' : '隐藏'}
        onCheckedChange={onChange}
      />
    )
  }

  if (target === 'style.fontStyle') {
    return (
      <Select
        value={String(value)}
        disabled={disabled}
        ariaLabel={ariaLabel}
        options={FONT_STYLE_OPTIONS}
        onValueChange={onChange}
      />
    )
  }

  if (target === 'style.align') {
    return (
      <Select
        value={String(value)}
        disabled={disabled}
        ariaLabel={ariaLabel}
        options={ALIGN_OPTIONS}
        onValueChange={onChange}
      />
    )
  }

  if (target === 'style.verticalAlign') {
    return (
      <Select
        value={String(value)}
        disabled={disabled}
        ariaLabel={ariaLabel}
        options={VERTICAL_ALIGN_OPTIONS}
        onValueChange={onChange}
      />
    )
  }

  if (target === 'style.fit') {
    return (
      <Select
        value={String(value)}
        disabled={disabled}
        ariaLabel={ariaLabel}
        options={ASSET_FIT_OPTIONS}
        onValueChange={onChange}
      />
    )
  }

  if (target === 'svg.themeState') {
    return (
      <Select
        value={String(value || 'running')}
        disabled={disabled}
        ariaLabel={ariaLabel}
        options={SVG_THEME_STATE_OPTIONS}
        onValueChange={onChange}
      />
    )
  }

  if (COLOR_TARGETS.has(target)) {
    return (
      <ColorPickerInput
        value={typeof value === 'string' ? value : '#10b981'}
        disabled={disabled}
        ariaLabel={ariaLabel}
        onChange={onChange}
      />
    )
  }

  if (NUMERIC_TARGETS.has(target)) {
    const step =
      target === 'opacity' || target.startsWith('transform.scale') || target === 'style.lineHeight'
        ? '0.05'
        : '1'

    return (
      <NumberInput
        value={typeof value === 'number' ? value : 0}
        disabled={disabled}
        aria-label={ariaLabel}
        min={target === 'opacity' || target === 'style.strokeWidth' || target === 'style.borderWidth' ? '0' : undefined}
        max={target === 'opacity' ? '1' : undefined}
        step={step}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (event.target.value !== '' && Number.isFinite(next)) {
            onChange(next)
          }
        }}
      />
    )
  }

  return (
    <Input
      value={typeof value === 'string' ? value : ''}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function summarizeRule(rule: VisualRule, svgTagLabel?: string): string {
  const op = VISUAL_RULE_OPERATOR_LABELS[rule.operator]
  const targetName = VISUAL_RULE_TARGET_LABELS[rule.target]
  const scopePrefix = svgTagLabel ? `${svgTagLabel} · ` : ''
  const rhs = rule.valueSource
    ? `${rule.valueSource.namespace === 'attribute' ? '静态配置' : '运行属性'}.${rule.valueSource.key}`
    : String(rule.value)
  return `当 ${rule.propertyKey} ${op} ${String(rule.compareValue)} → ${scopePrefix}${targetName} = ${rhs}`
}

export function ComponentVisualRuleEditor({
  definition,
  visual,
  layerId,
  readOnly,
  onChange,
  onNavigateToProperties,
}: ComponentVisualRuleEditorProps) {
  const managedSvgSelection = useComponentManagedSvgSelection()
  const layer = visual.layers.find((candidate) => candidate.id === layerId)
  if (!layer) return null

  const properties = Object.entries(definition.properties)
  const layerRules = (visual.rules ?? []).filter((rule) => rule.layerId === layerId)
  const svgTags = listManagedSvgRuleTargets(layer)
  const preferredSvgTagId = selectedManagedSvgRuleTagId(layer, managedSvgSelection)

  function handleAddRule() {
    const next = appendVisualRule(definition, visual, layerId, preferredSvgTagId)
    if (next !== visual) {
      onChange(next)
    }
  }

  return (
    <section className="component-rule-inspector" aria-label="图层视觉规则">
      <div className="component-declarative-section-head">
        <div>
          <strong>视觉规则</strong>
          <span>{layerRules.length} 条</span>
        </div>
        {!readOnly && properties.length > 0 && (
          <Button variant="soft" size="small" onClick={handleAddRule}>
            + 添加规则
          </Button>
        )}
      </div>

      <p className="component-inspector-help">
        根据组件的运行属性（Property）动态调整当前图层（或受管 SVG 部件）的外观；目标值可设为固定值，或读取组件的静态配置（Attribute）与运行属性（Property）。切换到“预览”即可实时调试。
      </p>

      {properties.length === 0 && (
        <div className="component-declarative-empty">
          <strong>尚无运行属性</strong>
          <span>视觉规则由组件的运行属性（Property）触发，请先在“Coding 开发”中新增至少一个运行属性。</span>
          {!readOnly && onNavigateToProperties && (
            <Button variant="soft" size="small" onClick={onNavigateToProperties}>
              前往定义运行属性
            </Button>
          )}
        </div>
      )}

      {layerRules.map((rule, ruleIndex) => {
        const conditionProperty = definition.properties[rule.propertyKey]
        if (!conditionProperty) return null

        const targetOptions = visualRuleTargetOptions(layer, rule.svgTagId)
        const compatible = compatibleRuleValueSources(definition, layer, rule.target, rule.svgTagId)
        const sourceMode: VisualRuleValueSourceMode = rule.valueSource?.namespace ?? 'literal'
        const svgTagLabel = rule.svgTagId
          ? managedSvgRuleTargetLabel(layer, rule.svgTagId)
          : undefined

        const sourceModeOptions = [
          { value: 'literal', label: '固定值' },
          {
            value: 'attribute',
            label: compatible.attributes.length > 0
              ? `静态配置 Attribute (${compatible.attributes.length})`
              : '静态配置 Attribute（无兼容项）',
            disabled: compatible.attributes.length === 0,
          },
          {
            value: 'property',
            label: compatible.properties.length > 0
              ? `运行属性 Property (${compatible.properties.length})`
              : '运行属性 Property（无兼容项）',
            disabled: compatible.properties.length === 0,
          },
        ]

        return (
          <article className="component-declarative-card component-rule-card" key={rule.id} data-rule-id={rule.id}>
            <div className="component-declarative-card-head">
              <div className="component-declarative-card-title">
                <strong>{rule.id}</strong>
                <span>{summarizeRule(rule, svgTagLabel)}</span>
              </div>
              {!readOnly && (
                <div className="component-declarative-card-actions">
                  {layerRules.length > 1 && (
                    <>
                      <Button
                        variant="ghost"
                        size="small"
                        disabled={ruleIndex === 0}
                        aria-label={`上移规则 ${rule.id}`}
                        onClick={() => onChange(moveVisualRuleInLayer(visual, rule.id, 'up'))}
                      >
                        ↑
                      </Button>
                      <Button
                        variant="ghost"
                        size="small"
                        disabled={ruleIndex === layerRules.length - 1}
                        aria-label={`下移规则 ${rule.id}`}
                        onClick={() => onChange(moveVisualRuleInLayer(visual, rule.id, 'down'))}
                      >
                        ↓
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    size="small"
                    aria-label={`删除规则 ${rule.id}`}
                    onClick={() => onChange(removeVisualRuleFromVisual(visual, rule.id))}
                  >
                    删除
                  </Button>
                </div>
              )}
            </div>

            <Checkbox
              className="checkbox-field property-toggle"
              checked={rule.enabled}
              disabled={readOnly}
              label="启用规则"
              onCheckedChange={(enabled) =>
                onChange(updateVisualRuleInVisual(definition, visual, rule.id, { enabled }))
              }
            />

            <div className="property-grid component-declarative-grid">
              <label className="property-field compact">
                <span>条件属性</span>
                <Select
                  value={rule.propertyKey}
                  disabled={readOnly}
                  ariaLabel={`${rule.id} 条件属性`}
                  options={properties.map(([key, property]) => ({
                    value: key,
                    label: `${property.title || key} · ${key}`,
                  }))}
                  onValueChange={(propertyKey) =>
                    onChange(updateVisualRuleInVisual(definition, visual, rule.id, { propertyKey }))
                  }
                />
              </label>

              <label className="property-field compact">
                <span>条件</span>
                <Select
                  value={rule.operator}
                  disabled={readOnly}
                  ariaLabel={`${rule.id} 条件`}
                  options={ruleOperatorOptionsForProperty(conditionProperty)}
                  onValueChange={(operator) =>
                    onChange(
                      updateVisualRuleInVisual(definition, visual, rule.id, {
                        operator: operator as VisualRuleOperator,
                      }),
                    )
                  }
                />
              </label>

              <label className="property-field compact component-declarative-full-row">
                <span>比较值</span>
                <PropertyCompareEditor
                  property={conditionProperty}
                  value={rule.compareValue}
                  disabled={readOnly}
                  ariaLabel={`${rule.id} 比较值`}
                  onChange={(compareValue) =>
                    onChange(updateVisualRuleInVisual(definition, visual, rule.id, { compareValue }))
                  }
                />
              </label>

              {svgTags.length > 0 && (
                <label className="property-field compact component-declarative-full-row">
                  <span>作用对象</span>
                  <Select
                    value={rule.svgTagId ? `tag:${rule.svgTagId}` : 'layer'}
                    disabled={readOnly}
                    ariaLabel={`${rule.id} 作用对象`}
                    options={[
                      { value: 'layer', label: `整个图层 · ${layer.name}` },
                      ...svgTags.map((tag) => ({ value: `tag:${tag.tagId}`, label: tag.label })),
                    ]}
                    onValueChange={(scope) => {
                      if (scope === 'layer') {
                        onChange(
                          updateVisualRuleInVisual(definition, visual, rule.id, {
                            svgTagId: undefined,
                          }),
                        )
                        return
                      }
                      const svgTagId = scope.slice('tag:'.length)
                      setComponentManagedSvgSelection({ layerId: layer.id, tagId: svgTagId })
                      onChange(
                        updateVisualRuleInVisual(definition, visual, rule.id, { svgTagId }),
                      )
                    }}
                  />
                </label>
              )}

              <label className="property-field compact component-declarative-full-row">
                <span>视觉目标</span>
                <Select
                  value={rule.target}
                  disabled={readOnly}
                  ariaLabel={`${rule.id} 视觉目标`}
                  options={targetOptions}
                  onValueChange={(target) =>
                    onChange(
                      updateVisualRuleInVisual(definition, visual, rule.id, {
                        target: target as VisualRuleTargetField,
                      }),
                    )
                  }
                />
              </label>

              <label className="property-field compact component-declarative-full-row">
                <span>目标值来源</span>
                <Select
                  value={sourceMode}
                  disabled={readOnly}
                  ariaLabel={`${rule.id} 目标值来源`}
                  options={sourceModeOptions}
                  onValueChange={(mode) =>
                    onChange(
                      setVisualRuleValueSourceMode(
                        definition,
                        visual,
                        rule.id,
                        mode as VisualRuleValueSourceMode,
                      ),
                    )
                  }
                />
              </label>

              {sourceMode === 'literal' ? (
                <label className="property-field compact component-declarative-full-row">
                  <span>目标值</span>
                  <RuleTargetLiteralEditor
                    ruleId={rule.id}
                    target={rule.target}
                    value={rule.value}
                    disabled={readOnly}
                    onChange={(value) =>
                      onChange(updateVisualRuleInVisual(definition, visual, rule.id, { value }))
                    }
                  />
                </label>
              ) : (
                <label className="property-field compact component-declarative-full-row">
                  <span>{sourceMode === 'attribute' ? '静态配置来源' : '运行属性来源'}</span>
                  <Select
                    value={rule.valueSource?.key ?? ''}
                    disabled={readOnly}
                    ariaLabel={`${rule.id} ${sourceMode} 来源`}
                    options={(sourceMode === 'attribute' ? compatible.attributes : compatible.properties)
                      .map(([key, candidate]) => ({
                        value: key,
                        label: `${candidate.title || key} · ${key}`,
                      }))}
                    onValueChange={(key) =>
                      onChange(
                        updateVisualRuleInVisual(definition, visual, rule.id, {
                          valueSource: { namespace: sourceMode, key },
                        }),
                      )
                    }
                  />
                </label>
              )}
            </div>
          </article>
        )
      })}

      {layerRules.length === 0 && properties.length > 0 && (
        <div className="component-declarative-empty">
          <strong>暂无视觉规则</strong>
          <span>点击“+ 添加规则”为当前图层绑定运行属性驱动的颜色、显隐、变换或 SVG 部件样式。</span>
        </div>
      )}
    </section>
  )
}
