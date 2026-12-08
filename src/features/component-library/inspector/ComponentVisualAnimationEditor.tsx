import type {
  ComponentDefinition,
  ComponentPropertyDefinition,
  ComponentScalarValue,
} from '../../../component-system/definition'
import type {
  VisualAnimation,
  VisualAnimationDirection,
  VisualAnimationEasing,
} from '../../../component-system/animations'
import type { ComponentVisualDefinition } from '../../../component-system/visual'
import type { VisualRuleOperator } from '../../../component-system/visualRules'
import { Button, Checkbox, Input, NumberInput, Select } from '../../../ui'
import { ColorPickerInput } from '../../../editor/ColorPickerInput'
import {
  VISUAL_ANIMATION_DIRECTION_OPTIONS,
  VISUAL_ANIMATION_EASING_OPTIONS,
  appendVisualAnimation,
  removeVisualAnimationFromVisual,
  ruleOperatorOptionsForProperty,
  updateVisualAnimationActivationInVisual,
  updateVisualAnimationParamsInVisual,
  updateVisualAnimationTimingInVisual,
  type VisualAnimationKind,
} from './component-visual-rules-authoring'

type ComponentVisualAnimationEditorProps = {
  definition: ComponentDefinition
  visual: ComponentVisualDefinition
  layerId: string
  readOnly: boolean
  onChange: (visual: ComponentVisualDefinition) => void
  onNavigateToProperties?: () => void
}

const ANIMATION_KIND_BUTTONS: ReadonlyArray<{ kind: VisualAnimationKind; label: string }> = [
  { kind: 'spin', label: '+ 旋转 (Spin)' },
  { kind: 'move', label: '+ 位移 (Move)' },
  { kind: 'scale', label: '+ 缩放 (Scale)' },
  { kind: 'fade', label: '+ 淡入淡出 (Fade)' },
  { kind: 'blink', label: '+ 闪烁 (Blink)' },
]

function summarizeAnimation(animation: VisualAnimation): string {
  switch (animation.kind) {
    case 'spin':
      return `Spin · ${animation.degreesPerIteration}° / ${animation.timing.durationMs}ms`
    case 'move':
      return `Move · ΔX ${animation.deltaXPerIteration}, ΔY ${animation.deltaYPerIteration} / ${animation.timing.durationMs}ms`
    case 'scale':
      return `Scale · ×${animation.scaleXMultiplier}, ×${animation.scaleYMultiplier} / ${animation.timing.durationMs}ms`
    case 'fade':
      return `Fade · ×${animation.opacityMultiplier} / ${animation.timing.durationMs}ms`
    case 'blink':
      return `Blink · 显隐切换 / ${animation.timing.durationMs}ms`
  }
}

function ActivationCompareEditor({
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

export function ComponentVisualAnimationEditor({
  definition,
  visual,
  layerId,
  readOnly,
  onChange,
  onNavigateToProperties,
}: ComponentVisualAnimationEditorProps) {
  const layer = visual.layers.find((candidate) => candidate.id === layerId)
  if (!layer) return null

  const properties = Object.entries(definition.properties)
  const layerAnimations = visual.animations.filter((animation) => animation.layerId === layerId)

  return (
    <section className="component-animation-inspector" aria-label="图层视觉动画">
      <div className="component-declarative-section-head">
        <div>
          <strong>视觉动画</strong>
          <span>{layerAnimations.length} 个</span>
        </div>
      </div>

      <p className="component-inspector-help">
        动画在“设计”模式下保持静止；切换到“预览”或在组态运行时由纯评估器生成瞬时叠加，不会修改图层基础坐标与样式。
      </p>

      {layerAnimations.map((animation) => {
        const activationProperty = animation.activation.kind === 'property'
          ? definition.properties[animation.activation.propertyKey]
          : undefined

        return (
          <article
            className="component-declarative-card component-animation-card"
            key={animation.id}
            data-animation-id={animation.id}
          >
            <div className="component-declarative-card-head">
              <div className="component-declarative-card-title">
                <strong>{animation.id}</strong>
                <span>{summarizeAnimation(animation)}</span>
              </div>
              {!readOnly && (
                <Button
                  variant="ghost"
                  size="small"
                  aria-label={`删除动画 ${animation.id}`}
                  onClick={() => onChange(removeVisualAnimationFromVisual(visual, animation.id))}
                >
                  删除
                </Button>
              )}
            </div>

            <Checkbox
              className="checkbox-field property-toggle"
              checked={animation.enabled}
              disabled={readOnly}
              label="启用动画"
              onCheckedChange={(enabled) =>
                onChange(updateVisualAnimationParamsInVisual(visual, animation.id, { enabled }))
              }
            />

            <div className="property-grid component-declarative-grid">
              {animation.kind === 'spin' && (
                <label className="property-field compact component-declarative-full-row">
                  <span>每轮旋转 (°)</span>
                  <NumberInput
                    value={animation.degreesPerIteration}
                    disabled={readOnly}
                    step="15"
                    aria-label={`${animation.id} 每轮旋转角度`}
                    onChange={(event) => {
                      const degreesPerIteration = Number(event.target.value)
                      if (event.target.value !== '' && Number.isFinite(degreesPerIteration)) {
                        onChange(
                          updateVisualAnimationParamsInVisual(visual, animation.id, {
                            degreesPerIteration,
                          }),
                        )
                      }
                    }}
                  />
                </label>
              )}

              {animation.kind === 'move' && (
                <>
                  <label className="property-field compact">
                    <span>每轮 X 位移</span>
                    <NumberInput
                      value={animation.deltaXPerIteration}
                      disabled={readOnly}
                      step="5"
                      aria-label={`${animation.id} 每轮 X 位移`}
                      onChange={(event) => {
                        const deltaXPerIteration = Number(event.target.value)
                        if (event.target.value !== '' && Number.isFinite(deltaXPerIteration)) {
                          onChange(
                            updateVisualAnimationParamsInVisual(visual, animation.id, {
                              deltaXPerIteration,
                            }),
                          )
                        }
                      }}
                    />
                  </label>
                  <label className="property-field compact">
                    <span>每轮 Y 位移</span>
                    <NumberInput
                      value={animation.deltaYPerIteration}
                      disabled={readOnly}
                      step="5"
                      aria-label={`${animation.id} 每轮 Y 位移`}
                      onChange={(event) => {
                        const deltaYPerIteration = Number(event.target.value)
                        if (event.target.value !== '' && Number.isFinite(deltaYPerIteration)) {
                          onChange(
                            updateVisualAnimationParamsInVisual(visual, animation.id, {
                              deltaYPerIteration,
                            }),
                          )
                        }
                      }}
                    />
                  </label>
                </>
              )}

              {animation.kind === 'scale' && (
                <>
                  <label className="property-field compact">
                    <span>X 缩放倍率</span>
                    <NumberInput
                      value={animation.scaleXMultiplier}
                      disabled={readOnly}
                      min="0.01"
                      step="0.05"
                      aria-label={`${animation.id} X 缩放倍率`}
                      onChange={(event) => {
                        const scaleXMultiplier = Number(event.target.value)
                        if (event.target.value !== '' && Number.isFinite(scaleXMultiplier) && scaleXMultiplier > 0) {
                          onChange(
                            updateVisualAnimationParamsInVisual(visual, animation.id, {
                              scaleXMultiplier,
                            }),
                          )
                        }
                      }}
                    />
                  </label>
                  <label className="property-field compact">
                    <span>Y 缩放倍率</span>
                    <NumberInput
                      value={animation.scaleYMultiplier}
                      disabled={readOnly}
                      min="0.01"
                      step="0.05"
                      aria-label={`${animation.id} Y 缩放倍率`}
                      onChange={(event) => {
                        const scaleYMultiplier = Number(event.target.value)
                        if (event.target.value !== '' && Number.isFinite(scaleYMultiplier) && scaleYMultiplier > 0) {
                          onChange(
                            updateVisualAnimationParamsInVisual(visual, animation.id, {
                              scaleYMultiplier,
                            }),
                          )
                        }
                      }}
                    />
                  </label>
                </>
              )}

              {animation.kind === 'fade' && (
                <label className="property-field compact component-declarative-full-row">
                  <span>目标透明倍率 (0..1)</span>
                  <NumberInput
                    value={animation.opacityMultiplier}
                    disabled={readOnly}
                    min="0"
                    max="1"
                    step="0.05"
                    aria-label={`${animation.id} 透明倍率`}
                    onChange={(event) => {
                      const opacityMultiplier = Number(event.target.value)
                      if (
                        event.target.value !== '' &&
                        Number.isFinite(opacityMultiplier) &&
                        opacityMultiplier >= 0 &&
                        opacityMultiplier <= 1
                      ) {
                        onChange(
                          updateVisualAnimationParamsInVisual(visual, animation.id, {
                            opacityMultiplier,
                          }),
                        )
                      }
                    }}
                  />
                </label>
              )}

              {animation.kind === 'blink' && (
                <p className="component-inspector-help component-declarative-full-row">
                  周期前半可见、后半隐藏；使用离散相位切换显隐。
                </p>
              )}

              <label className="property-field compact">
                <span>周期 (ms)</span>
                <NumberInput
                  value={animation.timing.durationMs}
                  min="1"
                  step="50"
                  disabled={readOnly}
                  aria-label={`${animation.id} 周期`}
                  onChange={(event) => {
                    const durationMs = Number(event.target.value)
                    if (event.target.value !== '' && Number.isFinite(durationMs) && durationMs > 0) {
                      onChange(updateVisualAnimationTimingInVisual(visual, animation.id, { durationMs }))
                    }
                  }}
                />
              </label>

              <label className="property-field compact">
                <span>延迟 (ms)</span>
                <NumberInput
                  value={animation.timing.delayMs}
                  min="0"
                  step="50"
                  disabled={readOnly}
                  aria-label={`${animation.id} 延迟`}
                  onChange={(event) => {
                    const delayMs = Number(event.target.value)
                    if (event.target.value !== '' && Number.isFinite(delayMs) && delayMs >= 0) {
                      onChange(updateVisualAnimationTimingInVisual(visual, animation.id, { delayMs }))
                    }
                  }}
                />
              </label>

              <label className="property-field compact">
                <span>循环模式</span>
                <Select
                  value={animation.timing.iterations === 'infinite' ? 'infinite' : 'finite'}
                  disabled={readOnly}
                  ariaLabel={`${animation.id} 循环模式`}
                  options={[
                    { value: 'infinite', label: '无限循环' },
                    { value: 'finite', label: '指定次数' },
                  ]}
                  onValueChange={(value) =>
                    onChange(
                      updateVisualAnimationTimingInVisual(visual, animation.id, {
                        iterations: value === 'infinite' ? 'infinite' : 1,
                      }),
                    )
                  }
                />
              </label>

              {animation.timing.iterations !== 'infinite' ? (
                <label className="property-field compact">
                  <span>循环次数</span>
                  <NumberInput
                    value={animation.timing.iterations}
                    min="1"
                    step="1"
                    disabled={readOnly}
                    aria-label={`${animation.id} 循环次数`}
                    onChange={(event) => {
                      const iterations = Number(event.target.value)
                      if (Number.isInteger(iterations) && iterations > 0) {
                        onChange(updateVisualAnimationTimingInVisual(visual, animation.id, { iterations }))
                      }
                    }}
                  />
                </label>
              ) : (
                <label className="property-field compact">
                  <span>方向</span>
                  <Select
                    value={animation.timing.direction}
                    disabled={readOnly}
                    ariaLabel={`${animation.id} 方向`}
                    options={[...VISUAL_ANIMATION_DIRECTION_OPTIONS]}
                    onValueChange={(direction) =>
                      onChange(
                        updateVisualAnimationTimingInVisual(visual, animation.id, {
                          direction: direction as VisualAnimationDirection,
                        }),
                      )
                    }
                  />
                </label>
              )}

              {animation.timing.iterations !== 'infinite' && (
                <label className="property-field compact">
                  <span>方向</span>
                  <Select
                    value={animation.timing.direction}
                    disabled={readOnly}
                    ariaLabel={`${animation.id} 方向`}
                    options={[...VISUAL_ANIMATION_DIRECTION_OPTIONS]}
                    onValueChange={(direction) =>
                      onChange(
                        updateVisualAnimationTimingInVisual(visual, animation.id, {
                          direction: direction as VisualAnimationDirection,
                        }),
                      )
                    }
                  />
                </label>
              )}

              <label className="property-field compact">
                <span>缓动</span>
                <Select
                  value={animation.timing.easing}
                  disabled={readOnly}
                  ariaLabel={`${animation.id} 缓动`}
                  options={[...VISUAL_ANIMATION_EASING_OPTIONS]}
                  onValueChange={(easing) =>
                    onChange(
                      updateVisualAnimationTimingInVisual(visual, animation.id, {
                        easing: easing as VisualAnimationEasing,
                      }),
                    )
                  }
                />
              </label>

              <label className="property-field compact component-declarative-full-row">
                <span>触发条件</span>
                <Select
                  value={animation.activation.kind}
                  disabled={readOnly}
                  ariaLabel={`${animation.id} 触发模式`}
                  options={[
                    { value: 'always', label: '始终运行' },
                    {
                      value: 'property',
                      label: properties.length > 0
                        ? '按运行属性条件触发'
                        : '按运行属性条件触发（请先定义运行属性）',
                      disabled: properties.length === 0,
                    },
                  ]}
                  onValueChange={(kind) => {
                    if (kind === 'always') {
                      onChange(
                        updateVisualAnimationActivationInVisual(definition, visual, animation.id, {
                          kind: 'always',
                        }),
                      )
                      return
                    }
                    const [propertyKey, property] = properties[0] ?? []
                    if (!propertyKey || !property) return
                    onChange(
                      updateVisualAnimationActivationInVisual(definition, visual, animation.id, {
                        kind: 'property',
                        propertyKey,
                        operator: 'equals',
                        compareValue: property.kind === 'boolean'
                          ? !property.defaultValue
                          : property.defaultValue,
                      }),
                    )
                  }}
                />
              </label>

              {animation.activation.kind === 'property' && activationProperty && (
                <>
                  <label className="property-field compact">
                    <span>条件属性</span>
                    <Select
                      value={animation.activation.propertyKey}
                      disabled={readOnly}
                      ariaLabel={`${animation.id} 条件属性`}
                      options={properties.map(([key, property]) => ({
                        value: key,
                        label: `${property.title || key} · ${key}`,
                      }))}
                      onValueChange={(propertyKey) => {
                        const property = definition.properties[propertyKey]
                        if (!property) return
                        onChange(
                          updateVisualAnimationActivationInVisual(definition, visual, animation.id, {
                            kind: 'property',
                            propertyKey,
                            operator: 'equals',
                            compareValue: property.kind === 'boolean'
                              ? !property.defaultValue
                              : property.defaultValue,
                          }),
                        )
                      }}
                    />
                  </label>

                  <label className="property-field compact">
                    <span>条件</span>
                    <Select
                      value={animation.activation.operator}
                      disabled={readOnly}
                      ariaLabel={`${animation.id} 条件`}
                      options={ruleOperatorOptionsForProperty(activationProperty)}
                      onValueChange={(operator) => {
                        if (animation.activation.kind !== 'property') return
                        onChange(
                          updateVisualAnimationActivationInVisual(definition, visual, animation.id, {
                            ...animation.activation,
                            operator: operator as VisualRuleOperator,
                          }),
                        )
                      }}
                    />
                  </label>

                  <label className="property-field compact component-declarative-full-row">
                    <span>比较值</span>
                    <ActivationCompareEditor
                      property={activationProperty}
                      value={animation.activation.compareValue}
                      disabled={readOnly}
                      ariaLabel={`${animation.id} 比较值`}
                      onChange={(compareValue) => {
                        if (animation.activation.kind !== 'property') return
                        onChange(
                          updateVisualAnimationActivationInVisual(definition, visual, animation.id, {
                            ...animation.activation,
                            compareValue,
                          }),
                        )
                      }}
                    />
                  </label>
                </>
              )}
            </div>
          </article>
        )
      })}

      {layerAnimations.length === 0 && (
        <div className="component-declarative-empty">
          <strong>暂无视觉动画</strong>
          <span>选择下方动画类型即可为当前图层添加持续动效或运行属性条件动效。</span>
          {properties.length === 0 && !readOnly && onNavigateToProperties && (
            <Button variant="soft" size="small" onClick={onNavigateToProperties}>
              前往定义运行属性
            </Button>
          )}
        </div>
      )}

      {!readOnly && (
        <div className="component-animation-add-bar">
          {ANIMATION_KIND_BUTTONS.map(({ kind, label }) => (
            <Button
              key={kind}
              variant="secondary"
              size="small"
              onClick={() => onChange(appendVisualAnimation(visual, layerId, kind))}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
    </section>
  )
}
