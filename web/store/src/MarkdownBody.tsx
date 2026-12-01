import { Children, isValidElement, type ReactNode, type RefObject } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
import rehypeSlug from 'rehype-slug'
import MermaidBlock from './MermaidBlock'
import { isMermaidSource, mermaidLangOf } from './mermaid-fence'
import { isWorkspaceHref } from './workspace-path'
import { scrollChildIntoContainer } from './scroll-into-container'
import 'katex/dist/katex.min.css'
import 'highlight.js/styles/github.css'

function nodeText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') return String(child)
      if (isValidElement<{ children?: ReactNode }>(child)) return nodeText(child.props.children)
      return ''
    })
    .join('')
    .replace(/\n$/, '')
}

function mermaidFromPre(children: ReactNode): string | undefined {
  const code = Children.toArray(children).find(
    (child) => isValidElement<{ className?: string; children?: ReactNode }>(child) && child.type === 'code',
  )
  if (!isValidElement<{ className?: string; children?: ReactNode }>(code)) return undefined
  const body = nodeText(code.props.children)
  const lang = mermaidLangOf(code.props.className)
  return isMermaidSource(lang, body) ? body : undefined
}

export type MarkdownBodyProps = {
  text: string
  /** Open a session workspace file instead of navigating the SPA origin. */
  onWorkspaceLink?: (href: string) => void
  /** Extra class on the root (e.g. document reader density). */
  className?: string
  /** When set, in-doc hash links scroll only inside this container. */
  scrollRootRef?: RefObject<HTMLElement | null>
}

/** Render markdown with GFM, Mermaid, KaTeX math, code highlight, and heading ids. */
export default function MarkdownBody({
  text,
  onWorkspaceLink,
  className,
  scrollRootRef,
}: MarkdownBodyProps) {
  return (
    <div className={['md-body', className].filter(Boolean).join(' ')}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeSlug, rehypeKatex, rehypeHighlight]}
        components={{
          pre({ children }) {
            const chart = mermaidFromPre(children)
            if (chart) return <MermaidBlock chart={chart} />
            return <pre>{children}</pre>
          },
          a({ href, children }) {
            if (href?.startsWith('#')) {
              return (
                <a
                  href={href}
                  onClick={(e) => {
                    const id = href.slice(1)
                    const root = scrollRootRef?.current
                    const target = root
                      ? root.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
                      : document.getElementById(id)
                    if (!target) return
                    e.preventDefault()
                    if (root) scrollChildIntoContainer(root, target)
                    else target.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                  }}
                >
                  {children}
                </a>
              )
            }
            if (onWorkspaceLink && isWorkspaceHref(href)) {
              return (
                <button
                  type="button"
                  className="md-file-link"
                  onClick={() => onWorkspaceLink(href!)}
                >
                  {children}
                </button>
              )
            }
            const external = !!href && /^https?:\/\//i.test(href)
            return (
              <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                {children}
              </a>
            )
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}
