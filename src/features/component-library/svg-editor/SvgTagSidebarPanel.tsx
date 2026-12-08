import { Button, Input } from '../../../ui'
import type { SvgTagInfo } from './svg-source-tools'

type SvgTagSidebarPanelProps = {
  layerName: string
  taggedElements: readonly SvgTagInfo[]
  filteredTags: readonly SvgTagInfo[]
  tagSearchQuery: string
  isSearchOpen: boolean
  copiedTag: string | null
  message: string | null
  onOpenModal: () => void
  onToggleSearch: () => void
  onSearchQueryChange: (value: string) => void
  onOpenTagInEditor: (tag: SvgTagInfo) => void
  onCopyCode: (accessCode: string, tagName: string) => void
}

export function SvgTagSidebarPanel({
  layerName,
  taggedElements,
  filteredTags,
  tagSearchQuery,
  isSearchOpen,
  copiedTag,
  message,
  onOpenModal,
  onToggleSearch,
  onSearchQueryChange,
  onOpenTagInEditor,
  onCopyCode,
}: SvgTagSidebarPanelProps) {
  return (
    <div className="component-svg-source-editor">
      {taggedElements.length > 0 ? (
        <div className="component-svg-tag-list">
          <div className="component-svg-tag-list-header">
            <div className="component-svg-tag-list-header-left">
              <span className="component-svg-tag-list-title">识别到的 ID / Class</span>
              <span className="component-svg-tag-list-count">
                {filteredTags.length}
                {tagSearchQuery && `/${taggedElements.length}`} 个
              </span>
            </div>
            <Button
              size="small"
              variant="ghost"
              className={`component-svg-tag-search-btn${
                isSearchOpen || tagSearchQuery ? ' is-active' : ''
              }`}
              onClick={onToggleSearch}
              title={isSearchOpen ? '收起搜索' : '搜索标签'}
              aria-label="搜索标签"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </Button>
          </div>

          {(isSearchOpen || tagSearchQuery) && (
            <div className="component-svg-tag-search-bar">
              <Input
                className="component-svg-tag-search-input"
                value={tagSearchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="搜索 ID / Class / 说明..."
                autoFocus
              />
              {tagSearchQuery && (
                <Button
                  size="small"
                  variant="ghost"
                  className="component-svg-tag-search-clear"
                  onClick={() => onSearchQueryChange('')}
                  title="清空搜索"
                >
                  ✕
                </Button>
              )}
            </div>
          )}

          <div className="component-svg-tag-items">
            {filteredTags.map((tag) => {
              const accessCode = `$self.${layerName}.${tag.name}`
              const isCopied = copiedTag === tag.name
              return (
                <div
                  key={`${tag.type}-${tag.name}`}
                  className="component-svg-tag-card is-interactive"
                  onClick={() => onOpenTagInEditor(tag)}
                  title="点击在编辑器中查看并高亮对应代码"
                >
                  <div className="component-svg-tag-main">
                    <span className={`component-svg-type-pill is-${tag.type}`}>
                      {tag.type === 'id' ? '# ID' : '. Class'}
                    </span>
                    <strong className="component-svg-tag-name">{tag.name}</strong>
                    {tag.classes && tag.classes.length > 0 && (
                      <span className="component-svg-tag-associated-classes">
                        {tag.classes.map((c) => `.${c}`).join(' ')}
                      </span>
                    )}
                  </div>
                  {tag.description && (
                    <div className="component-svg-tag-description" title={tag.description}>
                      <span className="component-svg-tag-desc-icon">📝</span>
                      <span className="component-svg-tag-desc-text">{tag.description}</span>
                    </div>
                  )}
                  <div className="component-svg-tag-action-row">
                    <code className="component-svg-tag-signature">{accessCode}</code>
                    <Button
                      size="small"
                      variant="ghost"
                      className="component-svg-tag-copy-action"
                      onClick={(e) => {
                        e.stopPropagation()
                        onCopyCode(accessCode, tag.name)
                      }}
                      title="点击复制调用代码"
                    >
                      {isCopied ? '已复制 ✓' : '复制'}
                    </Button>
                  </div>
                </div>
              )
            })}
            {filteredTags.length === 0 && tagSearchQuery && (
              <div className="component-svg-tag-search-empty">
                <span>未找到匹配 "{tagSearchQuery}" 的标签</span>
                <Button
                  size="small"
                  variant="ghost"
                  onClick={() => onSearchQueryChange('')}
                >
                  清空搜索条件
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="component-svg-empty-tags-box">
          <div className="component-svg-empty-icon-wrap">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
              <line x1="7" y1="7" x2="7.01" y2="7" />
            </svg>
          </div>
          <p className="component-svg-empty-tags-text">
            暂无标记零件。点击右上角 <strong>&lt;&gt;</strong> 图标打开编辑器，在右侧预览图中点击零件即可直接命名标记。
          </p>
          <Button
            size="small"
            variant="secondary"
            className="component-svg-empty-tags-btn"
            onClick={onOpenModal}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ marginRight: 5 }}
            >
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
            </svg>
            打开编辑器标记零件
          </Button>
        </div>
      )}

      {message && <div className="component-svg-source-message">{message}</div>}
    </div>
  )
}
