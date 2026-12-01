import { useEffect, useId, useMemo, useRef, useState, type WheelEvent } from 'react'
import { createPortal } from 'react-dom'
import MarkdownBody from './MarkdownBody'
import { extractMdOutline } from './md-outline'
import { scrollChildIntoContainer } from './scroll-into-container'
import { displayFileName } from './workspace-path'

export type MarkdownViewerFile = {
  path: string
  name: string
  content: string
  bytes: number
}

type Mode = 'preview' | 'source'

export default function MarkdownViewer({
  file,
  loading,
  error,
  onClose,
  onWorkspaceLink,
  onCopy,
  onDownload,
}: {
  file: MarkdownViewerFile | null
  loading?: boolean
  error?: string | null
  onClose: () => void
  onWorkspaceLink?: (href: string) => void
  onCopy: (text: string) => void
  onDownload: (name: string, body: string) => void
}) {
  const [maximized, setMaximized] = useState(false)
  const [mode, setMode] = useState<Mode>('preview')
  const [activeId, setActiveId] = useState<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const isMd = !!file && /\.(?:md|markdown)$/i.test(file.name)
  const outline = useMemo(
    () => (file && isMd && mode === 'preview' ? extractMdOutline(file.content) : []),
    [file, isMd, mode],
  )

  useEffect(() => {
    setMode('preview')
    setActiveId(null)
    setMaximized(false)
  }, [file?.path])

  useEffect(() => {
    if (!maximized) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMaximized(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [maximized])

  useEffect(() => {
    const root = bodyRef.current
    if (!root || outline.length === 0 || typeof IntersectionObserver === 'undefined') return
    const nodes = outline
      .map((h) => root.querySelector<HTMLElement>(`#${CSS.escape(h.id)}`))
      .filter((el): el is HTMLElement => !!el)
    if (nodes.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        const id = visible[0]?.target.id
        if (id) setActiveId(id)
      },
      { root, rootMargin: '0px 0px -65% 0px', threshold: 0 },
    )
    for (const node of nodes) observer.observe(node)
    return () => observer.disconnect()
  }, [outline, file?.content, maximized, mode])

  function jumpTo(id: string) {
    const root = bodyRef.current
    if (!root) return
    const el = root.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
    if (!el) return
    setActiveId(id)
    scrollChildIntoContainer(root, el)
  }

  function onScrollWheel(e: WheelEvent<HTMLDivElement>) {
    // Keep wheel deltas inside the document pane; never chain into chat-rail / transcript.
    e.stopPropagation()
  }

  if (!loading && !file && !error) return null

  const title = file ? displayFileName(file.path) : '工作区文件'
  const panel = (
    <section
      className={'md-viewer' + (maximized ? ' md-viewer--max' : '')}
      aria-label="工作区文件"
      aria-labelledby={titleId}
      role={maximized ? 'dialog' : undefined}
      aria-modal={maximized || undefined}
    >
      <header className="md-viewer-toolbar">
        <div className="md-viewer-title-block">
          <h5 id={titleId}>{title}</h5>
          {file ? <p className="md-viewer-meta">{file.path} · {file.bytes} B</p> : null}
        </div>
        <div className="md-viewer-actions">
          {isMd ? (
            <div className="md-viewer-mode" role="group" aria-label="视图">
              <button
                type="button"
                className={'ghost small' + (mode === 'preview' ? ' is-on' : '')}
                aria-pressed={mode === 'preview'}
                onClick={() => setMode('preview')}
              >
                预览
              </button>
              <button
                type="button"
                className={'ghost small' + (mode === 'source' ? ' is-on' : '')}
                aria-pressed={mode === 'source'}
                onClick={() => setMode('source')}
              >
                源码
              </button>
            </div>
          ) : null}
          {file ? (
            <>
              <button type="button" className="ghost small" onClick={() => onCopy(file.content)}>复制</button>
              <button type="button" className="ghost small" onClick={() => onDownload(file.name, file.content)}>下载</button>
            </>
          ) : null}
          <button
            type="button"
            className="ghost small"
            aria-pressed={maximized}
            onClick={() => setMaximized((v) => !v)}
          >
            {maximized ? '还原' : '最大化'}
          </button>
          <button
            type="button"
            className="ghost small"
            onClick={() => {
              setMaximized(false)
              onClose()
            }}
          >
            关闭
          </button>
        </div>
      </header>

      {loading ? <p className="md-viewer-status">正在读取…</p> : null}
      {error ? <p className="chat-file-error">{error}</p> : null}

      {file ? (
        <div className={'md-viewer-stage' + (outline.length > 0 && mode === 'preview' ? ' md-viewer-stage--toc' : '')}>
          {outline.length > 0 && mode === 'preview' ? (
            <nav className="md-viewer-toc" aria-label="文档目录">
              <div className="md-viewer-toc-label">目录</div>
              <ol>
                {outline.map((h) => (
                  <li key={h.id} data-level={h.level}>
                    <button
                      type="button"
                      className={activeId === h.id ? 'is-active' : undefined}
                      onClick={() => jumpTo(h.id)}
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          <div
            className="md-viewer-scroll"
            ref={bodyRef}
            onWheel={onScrollWheel}
          >
            {mode === 'source' || !isMd ? (
              <pre className="md-viewer-source">{file.content}</pre>
            ) : (
              <MarkdownBody
                className="md-viewer-doc"
                text={file.content}
                onWorkspaceLink={onWorkspaceLink}
                scrollRootRef={bodyRef}
              />
            )}
          </div>
        </div>
      ) : null}
    </section>
  )

  // Keep a rail placeholder while maximized so the chat grid does not reflow.
  const railSlot = maximized ? (
    <div className="md-viewer-rail-slot" aria-hidden="true">
      <p>文档已最大化</p>
      <button type="button" className="ghost small" onClick={() => setMaximized(false)}>还原</button>
    </div>
  ) : panel

  return (
    <>
      {railSlot}
      {maximized
        ? createPortal(
          <div className="md-viewer-backdrop" role="presentation">
            <div className="md-viewer-max-shell">
              {panel}
            </div>
          </div>,
          document.body,
        )
        : null}
    </>
  )
}
