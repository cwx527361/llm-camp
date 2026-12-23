import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import { isValidElement, useMemo, type ReactNode } from 'react'
import 'katex/dist/katex.min.css'
import 'highlight.js/styles/github-dark-dimmed.css'

function headingText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(headingText).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return headingText(node.props.children)
  return ''
}

export function Markdown({
  children,
  className = '',
  onAskSection,
}: {
  children: string
  className?: string
  onAskSection?: (heading: string) => void
}) {
  const components = useMemo(
    () => ({
      a: ({ children: linkChildren, href }: { children?: ReactNode; href?: string }) => (
        <a href={href} target="_blank" rel="noreferrer">
          {linkChildren}
        </a>
      ),
      h2: ({ children: headingChildren }: { children?: ReactNode }) => {
        const text = headingText(headingChildren)
        if (onAskSection && text && text !== '来源') {
          return (
            <div className="markdown-section-heading">
              <h2 id={text}>{headingChildren}</h2>
              <button
                type="button"
                aria-label={`AI 讲解「${text}」`}
                onClick={() => onAskSection(text)}
                className="shrink-0 rounded-full border border-sky-300 px-2.5 py-0.5 text-xs font-medium text-sky-700 transition hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950"
              >
                AI 讲解
              </button>
            </div>
          )
        }
        return <h2 id={text || undefined}>{headingChildren}</h2>
      },
    }),
    [onAskSection],
  )

  return (
    <div className={`markdown-body ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
