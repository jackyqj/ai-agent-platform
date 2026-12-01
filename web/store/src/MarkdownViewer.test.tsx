import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MarkdownViewer from './MarkdownViewer'

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn(async () => ({ svg: '<svg data-testid="mermaid-svg"></svg>' })),
  },
}))

const file = {
  path: 'design.md',
  name: 'design.md',
  content: '# 总览\n\n正文\n\n## 架构\n\n$E=mc^2$\n\n```js\nconst x = 1\n```\n',
  bytes: 40,
}

describe('MarkdownViewer', () => {
  it('offers preview, outline navigation, and maximize', async () => {
    const user = userEvent.setup()
    render(
      <MarkdownViewer
        file={file}
        onClose={vi.fn()}
        onCopy={vi.fn()}
        onDownload={vi.fn()}
      />,
    )
    const panel = screen.getByLabelText('工作区文件')
    expect(panel).toHaveTextContent('总览')
    expect(screen.getByRole('navigation', { name: '文档目录' })).toHaveTextContent('架构')
    await user.click(screen.getByRole('button', { name: '源码' }))
    expect(panel).toHaveTextContent('$E=mc^2$')
    await user.click(screen.getByRole('button', { name: '预览' }))
    await user.click(screen.getByRole('button', { name: '最大化' }))
    expect(document.querySelector('.md-viewer-backdrop')).toBeTruthy()
    expect(document.querySelector('.md-viewer--max')).toBeTruthy()
    expect(screen.getByText('文档已最大化')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: '还原' }).length).toBeGreaterThan(0)
  })
})
