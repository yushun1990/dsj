import { Button, Input, SegmentedControl, type SegmentedControlItem } from '../../../ui'

const TAG_TYPE_ITEMS: Array<SegmentedControlItem<'id' | 'class'>> = [
  { value: 'id', label: '# ID (单例零件)' },
  { value: 'class', label: '. Class (集合分类)' },
]

export type SelectedElementTagInfo = {
  tagId: string
  tagName: string
  existingId: string
  existingClass: string
  existingDescription?: string
}

type SvgTagFloatingCardProps = {
  selectedElement: SelectedElementTagInfo
  tagType: 'id' | 'class'
  tagNameInput: string
  tagDescriptionInput: string
  tagError: string | null
  onTagTypeChange: (value: 'id' | 'class') => void
  onTagNameChange: (value: string) => void
  onTagDescriptionChange: (value: string) => void
  onSaveTag: () => void
  onRemoveTag: () => void
  onClose: () => void
}

export function SvgTagFloatingCard({
  selectedElement,
  tagType,
  tagNameInput,
  tagDescriptionInput,
  tagError,
  onTagTypeChange,
  onTagNameChange,
  onTagDescriptionChange,
  onSaveTag,
  onRemoveTag,
  onClose,
}: SvgTagFloatingCardProps) {
  return (
    <div
      className="component-svg-tag-floating-card"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="component-svg-tag-floating-header">
        <div className="component-svg-tag-floating-title">
          <span>标记零件</span>
          <code className="component-svg-tag-floating-tagname">
            &lt;{selectedElement.tagName}&gt;
          </code>
          {selectedElement.existingId && (
            <span className="component-svg-tag-existing-badge is-id">
              #{selectedElement.existingId}
            </span>
          )}
          {selectedElement.existingClass && (
            <span className="component-svg-tag-existing-badge is-class">
              .{selectedElement.existingClass}
            </span>
          )}
          {selectedElement.existingDescription && (
            <span
              className="component-svg-tag-existing-badge is-desc"
              title={`说明: ${selectedElement.existingDescription}`}
            >
              📝 {selectedElement.existingDescription}
            </span>
          )}
        </div>
        <Button
          size="small"
          variant="ghost"
          className="component-svg-tag-floating-close"
          onClick={onClose}
        >
          ✕
        </Button>
      </div>

      <div className="component-svg-tag-floating-body">
        <div className="component-svg-tag-field">
          <label className="component-svg-tag-label">标记类型</label>
          <SegmentedControl
            ariaLabel="选择标记类型"
            value={tagType}
            items={TAG_TYPE_ITEMS}
            onValueChange={onTagTypeChange}
          />
        </div>

        <div className="component-svg-tag-field">
          <label className="component-svg-tag-label">
            属性名称 ({tagType === 'id' ? '唯一变量名' : '类名'})
          </label>
          <Input
            value={tagNameInput}
            onChange={(e) => onTagNameChange(e.target.value)}
            placeholder={tagType === 'id' ? '如 fan, alarmLed' : '如 blade, indicator'}
            autoFocus
          />
          {tagError && (
            <span className="component-svg-tag-floating-error">{tagError}</span>
          )}
        </div>

        <div className="component-svg-tag-field">
          <label className="component-svg-tag-label">
            标签说明 (Description)
          </label>
          <Input
            value={tagDescriptionInput}
            onChange={(e) => onTagDescriptionChange(e.target.value)}
            placeholder="说明此零件的作用，如：主电机散热风扇"
          />
        </div>

        <div className="component-svg-tag-floating-actions">
          <Button size="small" variant="primary" onClick={onSaveTag}>
            确定标记
          </Button>
          {(selectedElement.existingId ||
            selectedElement.existingClass ||
            selectedElement.existingDescription) && (
            <Button size="small" variant="ghost" onClick={onRemoveTag}>
              清除标记
            </Button>
          )}
          <Button
            size="small"
            variant="secondary"
            onClick={onClose}
          >
            取消
          </Button>
        </div>
      </div>
    </div>
  )
}
