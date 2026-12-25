import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiDelete, apiGet, apiPost, formatDate } from '../api'
import { Icon } from '../components/Icon'
import type {
  AiInterviewPlan,
  AiInterviewState,
  ResumeDetail,
  ResumeDiagnoseResponse,
  ResumeListResponse,
} from '../types'

const CATEGORY_LABELS: Record<string, string> = {
  resume_project: '简历项目',
  technical: '技术原理',
  jd_requirements: 'JD 要求',
  system_design: '系统设计',
  behavioral: '行为与协作',
  company_motivation: '动机与文化',
  general: '综合',
}

const CATEGORY_STYLES: Record<string, string> = {
  resume_project: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  technical: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  jd_requirements: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  system_design: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  behavioral: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
  company_motivation: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  general: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsDataURL(file)
  })
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-500">
      {[1, 2, 3, 4, 5].map((index) => (
        <Icon key={index} name={index <= value ? 'star-filled' : 'star'} size={11} />
      ))}
    </span>
  )
}

export function AiInterviewPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [pasteTitle, setPasteTitle] = useState('我的简历')
  const [pasteText, setPasteText] = useState('')
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [jd, setJd] = useState('')
  const [questionCount, setQuestionCount] = useState('6')
  const [plan, setPlan] = useState<AiInterviewPlan | null>(null)
  const [planError, setPlanError] = useState<string | null>(null)
  const [diagnosisError, setDiagnosisError] = useState<string | null>(null)

  const resumesQuery = useQuery<ResumeListResponse>({
    queryKey: ['resumes'],
    queryFn: () => apiGet('/api/resumes'),
  })
  const detailQuery = useQuery<ResumeDetail>({
    queryKey: ['resume', selectedResumeId],
    queryFn: () => apiGet(`/api/resumes/${selectedResumeId}`),
    enabled: Boolean(selectedResumeId),
  })
  const detail = detailQuery.data ?? null

  useEffect(() => {
    if (!selectedResumeId && (resumesQuery.data?.items.length ?? 0) > 0) {
      setSelectedResumeId(resumesQuery.data?.items[0].id ?? null)
    }
  }, [resumesQuery.data, selectedResumeId])

  const uploadMutation = useMutation({
    mutationFn: (body: { filename: string; content_base64: string }) =>
      apiPost<ResumeDetail>('/api/resumes', body),
  })
  const pasteMutation = useMutation({
    mutationFn: (body: { title: string; text: string }) =>
      apiPost<ResumeDetail>('/api/resumes/text', body),
  })
  const deleteMutation = useMutation({
    mutationFn: (resumeId: string) => apiDelete(`/api/resumes/${resumeId}`),
  })
  const diagnoseMutation = useMutation({
    mutationFn: () =>
      apiPost<ResumeDiagnoseResponse>(
        `/api/resumes/${selectedResumeId ?? ''}/diagnose`,
        { company, role, jd },
      ),
    onSuccess: (result) => {
      queryClient.setQueryData(['resume', result.resume.id], result.resume)
      void queryClient.invalidateQueries({ queryKey: ['resumes'] })
    },
  })
  const planMutation = useMutation({
    mutationFn: () =>
      apiPost<AiInterviewPlan>('/api/ai-interviews/plan', {
        resume_id: selectedResumeId,
        company,
        role,
        jd,
        question_count: Number(questionCount),
        search_web: true,
      }),
  })
  const startMutation = useMutation({
    mutationFn: (planId: string) =>
      apiPost<AiInterviewState>('/api/ai-interviews', { plan_id: planId }),
    onSuccess: (run) => {
      navigate(`/interview/ai/${run.id}`)
    },
  })

  const selectResume = (resumeId: string) => {
    setSelectedResumeId(resumeId)
    setPlan(null)
    setPlanError(null)
    setDiagnosisError(null)
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setFileError(null)
    setPlan(null)
    if (file.size > 8 * 1024 * 1024) {
      setFileError('文件过大（最大 8 MB）')
      return
    }
    setUploading(true)
    try {
      const base64 = await fileToBase64(file)
      const created = await uploadMutation.mutateAsync({
        filename: file.name,
        content_base64: base64,
      })
      queryClient.setQueryData(['resume', created.id], created)
      await queryClient.invalidateQueries({ queryKey: ['resumes'] })
      setSelectedResumeId(created.id)
      setPlan(null)
    } catch (error) {
      setFileError(errorText(error, '简历上传失败'))
    } finally {
      setUploading(false)
    }
  }

  const handlePasteSave = async () => {
    setFileError(null)
    setPlan(null)
    try {
      const created = await pasteMutation.mutateAsync({ title: pasteTitle, text: pasteText })
      queryClient.setQueryData(['resume', created.id], created)
      await queryClient.invalidateQueries({ queryKey: ['resumes'] })
      setSelectedResumeId(created.id)
      setPasteText('')
    } catch (error) {
      setFileError(errorText(error, '保存简历失败'))
    }
  }

  const handleDeleteResume = async (resumeId: string) => {
    try {
      await deleteMutation.mutateAsync(resumeId)
      if (selectedResumeId === resumeId) {
        setSelectedResumeId(null)
        setPlan(null)
      }
      await queryClient.invalidateQueries({ queryKey: ['resumes'] })
    } catch (error) {
      setFileError(errorText(error, '删除简历失败'))
    }
  }

  const handleDiagnose = async () => {
    if (!selectedResumeId) return
    setDiagnosisError(null)
    try {
      await diagnoseMutation.mutateAsync()
    } catch (error) {
      setDiagnosisError(errorText(error, '简历诊断失败'))
    }
  }

  const handleGeneratePlan = async () => {
    if (!selectedResumeId || !role.trim()) return
    setPlanError(null)
    setPlan(null)
    try {
      const generated = await planMutation.mutateAsync()
      setPlan(generated)
    } catch (error) {
      setPlanError(errorText(error, '生成面试计划失败'))
    }
  }

  const handleStart = async () => {
    if (!plan) return
    setPlanError(null)
    try {
      await startMutation.mutateAsync(plan.id)
    } catch (error) {
      setPlanError(errorText(error, '开始 AI 面试失败'))
    }
  }

  const resumes = resumesQuery.data?.items ?? []
  const diagnosis = detail?.diagnosis ?? null
  const busy = diagnoseMutation.isPending || planMutation.isPending || startMutation.isPending

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link to="/interview" className="text-slate-500 hover:text-sky-600">
          ← 返回模拟面试
        </Link>
        <span className="text-[11px] text-slate-400">
          AI 功能需要可用的 LM Studio / OpenAI 兼容端点（当前端点在设置中配置）
        </span>
      </div>

      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-violet-50 via-white to-sky-50 p-6 sm:p-8 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/40">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-violet-300/20 blur-3xl dark:bg-violet-800/15" />
        <div className="relative flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-200/80 bg-white/70 px-3 py-1 text-xs font-medium text-violet-800 backdrop-blur dark:border-violet-900 dark:bg-slate-900/60 dark:text-violet-200">
              <Icon name="bot" size={14} />
              AI INTERVIEWER · 简历 × 公司 × JD
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              AI 面试官：按你的简历和目标岗位出题
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              上传简历，填写目标公司与岗位 JD：先做一份诚实的简历诊断，再联网搜索岗位相关面经线索，
              由大模型生成个性化题目与参考要点，并在「AI 面试官」中逐题追问、即时评分、生成复盘报告。
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
              隐私说明：简历与对话只保存在本机；生成/评分时发送到你当前配置的 LLM 端点。
              联网搜索只发送公司、岗位与技能关键词到 DuckDuckGo，不发送简历全文。
            </p>
          </div>
          <div className="hidden h-20 w-20 rotate-3 items-center justify-center rounded-2xl bg-white/80 text-violet-600 shadow-sm ring-1 ring-violet-100 sm:flex dark:bg-slate-900/70 dark:text-violet-300 dark:ring-slate-800">
            <Icon name="bot" size={36} />
          </div>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[0.92fr_1.08fr] xl:items-start">
        <div className="space-y-5">
          {/* Resume */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-xs font-bold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                1
              </span>
              <h2 className="text-lg font-bold">简历</h2>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                id="resume-file"
                aria-label="上传简历文件"
                type="file"
                accept=".pdf,.docx,.txt,.md,.markdown"
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-200 dark:hover:border-sky-800 dark:hover:bg-sky-950/30 dark:hover:text-sky-300"
              >
                <Icon name="upload" size={16} />
                {uploading ? '解析简历中…' : '上传简历文件'}
              </button>
              <span className="text-[11px] text-slate-400">支持 PDF / DOCX / TXT / Markdown，最大 8MB</span>
            </div>

            {fileError && (
              <div role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                {fileError}
              </div>
            )}

            <details className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
              <summary className="cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">
                没有文件？直接粘贴简历文本
              </summary>
              <div className="mt-3 space-y-2">
                <input
                  aria-label="简历标题"
                  value={pasteTitle}
                  onChange={(event) => setPasteTitle(event.target.value)}
                  placeholder="简历标题"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900"
                />
                <textarea
                  aria-label="粘贴简历文本"
                  value={pasteText}
                  onChange={(event) => setPasteText(event.target.value)}
                  rows={6}
                  placeholder="粘贴工作经历、项目、技能与教育背景（至少 20 字）…"
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="button"
                  disabled={pasteMutation.isPending || pasteText.trim().length < 20}
                  onClick={handlePasteSave}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
                >
                  {pasteMutation.isPending ? '保存中…' : '保存为简历'}
                </button>
              </div>
            </details>

            <div className="mt-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-medium text-slate-600 dark:text-slate-300">已保存的简历</span>
                <span>{resumes.length} 份</span>
              </div>
              {resumesQuery.isLoading ? (
                <div className="mt-2 text-xs text-slate-500">正在加载简历…</div>
              ) : resumes.length === 0 ? (
                <div className="mt-2 rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-slate-700">
                  还没有简历。上传文件或粘贴文本后即可开始诊断和模拟面试。
                </div>
              ) : (
                <ul className="mt-2 max-h-64 space-y-1.5 overflow-auto">
                  {resumes.map((resume) => {
                    const active = selectedResumeId === resume.id
                    return (
                      <li key={resume.id} className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => selectResume(resume.id)}
                          aria-pressed={active}
                          className={`min-w-0 flex-1 rounded-lg border px-3 py-2 text-left transition ${
                            active
                              ? 'border-sky-400 bg-sky-50 dark:border-sky-700 dark:bg-sky-950/30'
                              : 'border-slate-200 bg-white hover:border-sky-300 dark:border-slate-800 dark:bg-slate-950/30'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-medium">{resume.title}</span>
                            {resume.has_diagnosis && (
                              <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                已诊断
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">
                            {resume.filename || '粘贴文本'} · {resume.text_chars} 字 · {formatDate(resume.updated_at)}
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={`删除简历 ${resume.title}`}
                          disabled={deleteMutation.isPending}
                          onClick={() => void handleDeleteResume(resume.id)}
                          className="shrink-0 rounded-lg border border-slate-200 p-2 text-slate-400 transition hover:border-rose-300 hover:text-rose-600 disabled:opacity-50 dark:border-slate-800 dark:hover:border-rose-800 dark:hover:text-rose-300"
                        >
                          <Icon name="x" size={14} />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            {detail && (
              <details className="mt-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <summary className="cursor-pointer text-xs font-medium text-slate-500">
                  预览当前简历（{detail.text_chars} 字）
                </summary>
                <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  {detail.text_md}
                </pre>
              </details>
            )}
          </section>

          {/* Target job */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-xs font-bold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                2
              </span>
              <h2 className="text-lg font-bold">目标公司与岗位</h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ai-company" className="text-xs font-medium text-slate-500">
                  目标公司
                </label>
                <input
                  id="ai-company"
                  aria-label="目标公司"
                  value={company}
                  onChange={(event) => setCompany(event.target.value)}
                  placeholder="例如：示例科技 / 字节跳动"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-950/40"
                />
              </div>
              <div>
                <label htmlFor="ai-role" className="text-xs font-medium text-slate-500">
                  目标岗位 <span className="text-rose-500">*</span>
                </label>
                <input
                  id="ai-role"
                  aria-label="目标岗位"
                  value={role}
                  onChange={(event) => setRole(event.target.value)}
                  placeholder="例如：Agent 工程师 / LLM 应用工程师"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-950/40"
                />
              </div>
            </div>
            <div className="mt-3">
              <label htmlFor="ai-jd" className="text-xs font-medium text-slate-500">
                岗位 JD（可选，建议粘贴完整职责与要求）
              </label>
              <textarea
                id="ai-jd"
                aria-label="岗位 JD"
                value={jd}
                onChange={(event) => setJd(event.target.value)}
                rows={5}
                placeholder="粘贴岗位职责、任职要求、加分项…"
                className="mt-1 w-full resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm leading-relaxed outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-950/40"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                题目数量
                <select
                  aria-label="题目数量"
                  value={questionCount}
                  onChange={(event) => setQuestionCount(event.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs outline-none focus:border-sky-400 dark:border-slate-700 dark:bg-slate-900"
                >
                  {[3, 5, 6, 8, 10].map((value) => (
                    <option key={value} value={value}>
                      {value} 道
                    </option>
                  ))}
                </select>
              </label>
              <span className="text-[11px] text-slate-400">
                诊断可单独进行；生成计划时会联网搜索岗位相关面试线索。
              </span>
            </div>

            {diagnosisError && (
              <div role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                {diagnosisError}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!selectedResumeId || busy}
                onClick={handleDiagnose}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium transition hover:border-sky-400 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:hover:text-sky-300"
              >
                <Icon name="compass" size={15} />
                {diagnoseMutation.isPending ? 'AI 诊断中…' : '诊断简历'}
              </button>
              <button
                type="button"
                disabled={!selectedResumeId || !role.trim() || busy}
                onClick={handleGeneratePlan}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-sky-200"
              >
                <Icon name="search" size={15} />
                {planMutation.isPending ? '联网搜索并出题中…' : '联网搜索并生成面试题'}
              </button>
            </div>
            {!selectedResumeId && (
              <p className="mt-2 text-[11px] text-slate-400">请先上传或选择一份简历。</p>
            )}
            {planError && (
              <div role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                {planError}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5">
          {/* Diagnosis */}
          {diagnosis && detail ? (
            <section className="rounded-2xl border border-violet-200 bg-white p-5 dark:border-violet-900 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-400">
                    RESUME DIAGNOSIS
                  </div>
                  <h2 className="mt-1 text-lg font-bold">简历诊断 · {detail.title}</h2>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {diagnosis.model ? `模型：${diagnosis.model} · ` : ''}
                    {detail.diagnosed_at ? `诊断于 ${formatDate(detail.diagnosed_at)}` : ''}
                  </p>
                </div>
                <div className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-2 text-center dark:border-violet-900 dark:bg-violet-950/40">
                  <div className="text-[10px] text-slate-500">综合评分</div>
                  <div className="text-3xl font-extrabold text-violet-700 dark:text-violet-300">
                    {diagnosis.overall_score}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {diagnosis.summary}
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {diagnosis.sections.map((section) => (
                  <div key={section.dimension} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        {section.dimension}
                      </span>
                      <span className="font-bold tabular-nums">{section.score}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          section.score >= 80 ? 'bg-emerald-500' : section.score >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, section.score))}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{section.comment}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">优势</div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {diagnosis.strengths.map((item) => (
                      <li key={item} className="flex gap-1.5">
                        <Icon name="check" size={13} className="mt-0.5 shrink-0 text-emerald-500" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">风险与不足</div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {diagnosis.risks.map((item) => (
                      <li key={item} className="flex gap-1.5">
                        <Icon name="alert" size={13} className="mt-0.5 shrink-0 text-amber-500" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {diagnosis.missing_keywords.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-500">缺失关键词：</span>
                  {diagnosis.missing_keywords.map((keyword) => (
                    <span
                      key={keyword}
                      className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
                    >
                      {keyword}
                    </span>
                  ))}
                </div>
              )}

              {diagnosis.rewrite_suggestions.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-500">改写建议（保留真实事实）</div>
                  {diagnosis.rewrite_suggestions.map((item, index) => (
                    <div key={index} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                      <div className="text-slate-400">原文：{item.original}</div>
                      <div className="mt-1 text-slate-700 dark:text-slate-200">建议：{item.rewrite}</div>
                      <div className="mt-1 text-[11px] text-violet-600 dark:text-violet-300">原因：{item.why}</div>
                    </div>
                  ))}
                </div>
              )}

              {diagnosis.next_actions.length > 0 && (
                <div className="mt-4 rounded-xl bg-violet-50/60 p-3 dark:bg-violet-950/20">
                  <div className="text-xs font-semibold text-violet-700 dark:text-violet-300">下一步行动</div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {diagnosis.next_actions.map((item) => (
                      <li key={item}>· {item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-6 text-center dark:border-slate-700 dark:bg-slate-900/40">
              <Icon name="compass" size={26} className="mx-auto text-slate-400" />
              <div className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                简历诊断会展示在这里
              </div>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                选择一份简历，填写目标公司/岗位/JD 后点击「诊断简历」。AI 会从岗位匹配、项目深度、量化成果、技能表达与结构给出评分和改写建议，不会替你编造经历。
              </p>
            </section>
          )}

          {/* Plan */}
          {plan && (
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-600 dark:text-sky-400">
                    PERSONALIZED INTERVIEW PLAN
                  </div>
                  <h2 className="mt-1 text-lg font-bold">
                    {plan.company ? `${plan.company} · ` : ''}
                    {plan.role} · 面试题计划
                  </h2>
                  <p className="mt-1 text-[11px] text-slate-400">
                    模型：{plan.model} · 共 {plan.questions.length} 道主问题
                  </p>
                </div>
                <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-2 text-center dark:border-sky-900 dark:bg-sky-950/30">
                  <div className="text-[10px] text-slate-500">匹配度</div>
                  <div className="text-2xl font-extrabold text-sky-700 dark:text-sky-300">
                    {plan.match_analysis.fit_score}
                  </div>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {plan.match_analysis.summary}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-emerald-50/50 p-3 dark:bg-emerald-950/20">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">匹配优势</div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {plan.match_analysis.strengths.map((item) => (
                      <li key={item}>· {item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-amber-50/50 p-3 dark:bg-amber-950/20">
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">待补强差距</div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {plan.match_analysis.gaps.map((item) => (
                      <li key={item}>· {item}</li>
                    ))}
                  </ul>
                </div>
              </div>
              {plan.match_analysis.interview_strategy && (
                <p className="rounded-xl bg-sky-50/60 p-3 text-xs leading-relaxed text-slate-600 dark:bg-sky-950/20 dark:text-slate-300">
                  <span className="font-semibold">面试策略：</span>
                  {plan.match_analysis.interview_strategy}
                </p>
              )}

              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    联网搜索线索
                  </span>
                  <span>{plan.search_results.results.length} 条结果</span>
                </div>
                {plan.search_results.errors.length > 0 && (
                  <div className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                    搜索部分失败：{plan.search_results.errors.join('；')}（已回退为基于简历与 JD 出题）
                  </div>
                )}
                {plan.search_results.results.length > 0 ? (
                  <ul className="mt-2 space-y-1.5">
                    {plan.search_results.results.slice(0, 6).map((result) => (
                      <li key={result.url} className="text-xs">
                        <a
                          href={result.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-sky-600 underline underline-offset-2 hover:text-sky-500 dark:text-sky-400"
                        >
                          {result.title} ↗
                        </a>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                          {result.snippet}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slate-400">没有可用搜索结果，不影响基于简历与 JD 出题。</p>
                )}
              </div>

              <div className="space-y-2.5">
                {plan.questions.map((question, index) => (
                  <article
                    key={question.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-semibold text-slate-400">Q{index + 1}</span>
                      <span className={`rounded-full px-2 py-0.5 font-medium ${CATEGORY_STYLES[question.category] ?? CATEGORY_STYLES.general}`}>
                        {CATEGORY_LABELS[question.category] ?? question.category}
                      </span>
                      <Stars value={question.difficulty} />
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold leading-relaxed">{question.question}</h3>
                    {question.why_ask && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">为什么问：{question.why_ask}</p>
                    )}
                    {question.reference_points.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-[11px] font-medium text-violet-600 dark:text-violet-300">
                          参考要点（面试前自查，点击展开）
                        </summary>
                        <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          {question.reference_points.map((point) => (
                            <li key={point}>· {point}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </article>
                ))}
              </div>

              <button
                type="button"
                disabled={startMutation.isPending}
                onClick={handleStart}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                <Icon name="play" size={16} />
                {startMutation.isPending ? '正在进入 AI 考场…' : '开始 AI 面试（大模型考官，实时评分与追问）'}
              </button>
              <p className="text-center text-[11px] text-slate-400">
                面试中每道回答都会由大模型即时评分；对主问题如发现明显空白，考官会追问一次。
              </p>
            </section>
          )}

          {!plan && (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-6 text-center dark:border-slate-700 dark:bg-slate-900/40">
              <Icon name="search" size={26} className="mx-auto text-slate-400" />
              <div className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                个性化面试题计划会展示在这里
              </div>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-400">
                选择简历并填写目标岗位（建议粘贴 JD），点击「联网搜索并生成面试题」。AI 会结合简历项目、岗位要求与公开面试线索，生成有针对性的主问题与参考要点。
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
