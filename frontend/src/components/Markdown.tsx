import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import 'highlight.js/styles/github-dark-dimmed.css'

export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`markdown-body ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{
          a: ({ children: linkChildren, href }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {linkChildren}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
