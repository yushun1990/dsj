import type {
  ComponentAttributeDefinition,
  ComponentAttributeValues,
  ComponentDefinition,
  ComponentProps,
  ComponentPropertyDefinition,
  ComponentScalarValue,
} from '../../../component-system/definition'
import { Button, Checkbox, Input, NumberInput, Select } from '../../../ui'
import { ColorPickerInput } from '../../../editor/ColorPickerInput'

type PreviewFieldDefinition =
  | ComponentAttributeDefinition
  | ComponentPropertyDefinition

function PreviewValueEditor({
  field,
  value,
  ariaSuffix,
  onChange,
}: {
  field: PreviewFieldDefinition
  value: ComponentScalarValue
  ariaSuffix: string
  onChange: (value: ComponentScalarValue) => void
}) {
  if (field.kind === 'boolean') {
    return (
      <Checkbox
        checked={Boolean(value)}
        label={value ? 'true' : 'false'}
        onCheckedChange={onChange}
      />
    )
  }

  if (field.kind === 'number') {
    return (
      <NumberInput
        value={typeof value === 'number' ? value : 0}
        onChange={(event) => {
          const parsed = Number(event.target.value)
          if (Number.isFinite(parsed)) {
            onChange(parsed)
          }
        }}
      />
    )
  }

  if (field.kind === 'select') {
    return (
      <Select
        value={String(value ?? '')}
        ariaLabel={`${field.title} ${ariaSuffix}`}
        options={(field.options ?? []).map((option) => ({
          value: String(option.value),
          label: option.label,
        }))}
        onValueChange={(next) => {
          const option = field.options?.find((candidate) => String(candidate.value) === next)
          onChange(option?.value ?? next)
        }}
      />
    )
  }

  if (field.kind === 'color') {
    return (
      <ColorPickerInput
        value={typeof value === 'string' ? value : ''}
        ariaLabel={`${field.title} ${ariaSuffix}`}
        placeholder="transparent"
        clearValue="transparent"
        onChange={onChange}
      />
    )
  }

  return (
    <Input
      value={typeof value === 'string' ? value : ''}
      aria-label={`${field.title} ${ariaSuffix}`}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

export function ComponentPreviewValues({
  definition,
  values,
  onChange,
  attributeValues,
  onAttributeChange,
  hasOverrides = false,
  onReset,
}: {
  definition: ComponentDefinition
  values: ComponentProps
  onChange: (values: ComponentProps) => void
  attributeValues?: ComponentAttributeValues
  onAttributeChange?: (attributes: ComponentAttributeValues) => void
  hasOverrides?: boolean
  onReset?: () => void
}) {
  const properties = Object.entries(definition.properties)
  const attributes = attributeValues && onAttributeChange
    ? Object.entries(definition.attributes)
    : []

  if (properties.length === 0 && attributes.length === 0) {
    return <p className="component-inspector-help">尚未定义公开 Attribute 或 Property，当前没有可模拟的预览值。</p>
  }

  return (
    <div className="component-preview-debug-root">
      <div className="component-preview-debug-note-row">
        <p className="component-inspector-help">
          这些值只用于当前 Preview 会话，不修改组件默认值，也不会保存进 Component Package。
        </p>
        {hasOverrides && onReset && (
          <Button
            size="small"
            variant="ghost"
            className="component-preview-reset-button"
            onClick={onReset}
          >
            恢复默认
          </Button>
        )}
      </div>

      {properties.length > 0 && (
        <div className="component-preview-values" aria-label="运行属性预览值">
          {attributes.length > 0 && (
            <div className="component-preview-section-label">运行属性 · Properties</div>
          )}
          {properties.map(([key, property]) => (
            <label className="property-field" key={key}>
              <span>{property.title || key} <code>{key}</code></span>
              <PreviewValueEditor
                field={property}
                value={values[key] ?? property.defaultValue}
                ariaSuffix="预览值"
                onChange={(value) => onChange({ ...values, [key]: value })}
              />
            </label>
          ))}
        </div>
      )}

      {attributes.length > 0 && attributeValues && onAttributeChange && (
        <div className="component-preview-attributes" aria-label="静态配置预览值">
          <div className="component-preview-section-label">静态配置 · Attributes（实例配置模拟）</div>
          {attributes.map(([key, attribute]) => (
            <label className="property-field" key={key}>
              <span>{attribute.title || key} <code>{key}</code></span>
              <PreviewValueEditor
                field={attribute}
                value={attributeValues[key] ?? attribute.defaultValue}
                ariaSuffix="静态预览值"
                onChange={(value) => onAttributeChange({ ...attributeValues, [key]: value })}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
