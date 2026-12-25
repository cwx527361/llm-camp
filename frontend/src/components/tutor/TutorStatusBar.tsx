import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../../api'
import type { TutorStatus } from '../../types'

/**
 * Right-hand "Properties" rail for the tutor workspace, modelled after
 * Multica's issue/agent detail panels: quiet key/value rows, hairline
 * dividers and a single compact status banner.
 */
export function TutorStatusBar() {
  const { data, isLoading, error, refetch, isFetching } = useQuery<TutorStatus>({
    queryKey: ['tutor-status'],
    queryFn: () => apiGet('/api/tutor/status'),
    retry: false,
    refetchInterval: 30_000,
  })

  if (isLoading) {
    return (
      <section className="tutor-props-section">
        <h2 className="tutor-props-heading">助教状态</h2>
        <p className="tutor-props-loading">正在检查 LM Studio 连接…</p>
      </section>
    )
  }

  if (error || !data) {
    return (
      <section className="tutor-props-section">
        <h2 className="tutor-props-heading">助教状态</h2>
        <div className="tutor-props-banner is-warning">
          <span>AI 助教状态不可用；学习、复习和测验仍可正常使用。</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="tutor-btn tutor-btn-secondary tutor-btn-sm mt-2"
          >
            {isFetching ? '重试中…' : '重试'}
          </button>
        </div>
      </section>
    )
  }

  const model = data.selected_model ?? data.model

  return (
    <section className="tutor-props-section">
      <h2 className="tutor-props-heading">助教状态</h2>
      {!data.is_local && (
        <div className="tutor-props-banner is-danger mb-3">
          当前 LLM 端点不是本机地址（{data.base_url}）。提问内容会发送到该外部端点，请确认这是你信任的服务。
        </div>
      )}
      <dl className="tutor-props-list">
        <div className="tutor-props-row">
          <dt>连接</dt>
          <dd>
            <span className={`tutor-dot mr-1.5${data.connected ? ' is-online' : ''}`} />
            {data.connected ? '在线' : '离线'}
          </dd>
        </div>
        <div className="tutor-props-row">
          <dt>模型</dt>
          <dd>{model}</dd>
        </div>
        <div className="tutor-props-row">
          <dt>端点</dt>
          <dd className="tutor-mono">{data.base_url}</dd>
        </div>
        <div className="tutor-props-row">
          <dt>本地 RAG</dt>
          <dd>{data.rag_chunks} 个片段</dd>
        </div>
      </dl>
      <div className={`tutor-props-banner mt-3 ${data.connected ? 'is-success' : 'is-warning'}`}>
        {data.connected ? (
          <>
            <strong>AI 助教已连接</strong>
            <span>
              模型 {model}
              {data.models.length > 0 && ` · 共 ${data.models.length} 个可用`}
            </span>
          </>
        ) : (
          <>
            <strong>LM Studio 未连接</strong>
            <span>
              {data.error ?? '端点不可达'}。学习、复习、测验仍可正常使用。
            </span>
          </>
        )}
      </div>
    </section>
  )
}
