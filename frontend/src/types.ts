export type QuestionType = 'single' | 'multi' | 'cloze' | 'code' | 'oral'

export interface UnitProgress {
  status: 'not_started' | 'in_progress' | 'done' | string
  completed_at: string | null
  confidence: number | null
  note_md: string
}

export interface UnitSummary {
  id: string
  slug: string
  track: string
  stage: number
  order: number
  title: string
  summary: string
  est_minutes: number
  difficulty: number
  exam_relevance: number
  tags: string[]
  prerequisites: string[]
  objectives: string[]
  progress: UnitProgress
  state?: 'available' | 'locked' | 'done' | string
}

export interface TrackRoadmap {
  track: string
  units: UnitSummary[]
  total: number
  completed: number
  percent: number
}

export interface RoadmapResponse {
  tracks: TrackRoadmap[]
  total: number
  completed: number
}

export interface UnitDetail extends UnitSummary {
  state: string
  content_md: string
  question_count: number
  source_urls: string[]
  license: string
}

export interface QuestionSource {
  kind?: string
  url: string
  license: string
}

export interface FollowUp {
  question: string
  hit_points?: string[]
  model_answer?: string | null
}

export interface Question {
  id: string
  unit_id: string
  type: QuestionType
  stem_md: string
  options?: string[] | null
  answer?: string | string[] | null
  explanation_md?: string | null
  difficulty: number
  bloom: string
  tags: string[]
  source: QuestionSource
  status: string
  version: number
  template?: string | null
  answers?: string[] | null
  key_points?: string[] | null
  follow_ups?: FollowUp[] | null
  rubric?: Record<string, unknown> | null
  lab_id?: string | null
}

export interface QuestionsResponse {
  items: Question[]
  total: number
}

export interface AttemptResponse {
  attempt_id: number
  question_id: string
  correct: boolean
  answer?: string | string[] | null
  explanation_md?: string | null
  source: QuestionSource
  payload: Record<string, unknown>
  in_mistakes: boolean
  fsrs: CardInfo | null
  attempted_at: string
}

export interface CardInfo {
  question_id: string
  due_at: string | null
  stability: number
  difficulty: number
  reps: number
  lapses: number
  state: string
  last_review_at: string | null
}

export interface DueReviewItem {
  question: Question
  card: CardInfo
}

export interface DueReviewResponse {
  items: DueReviewItem[]
  total: number
}

export interface ReviewResponse {
  log_id: number
  question_id: string
  rating: number
  card: CardInfo
  next_due_at: string
  interval_days: number
}

export interface MistakeItem {
  question: Question
  wrong_count: number
  last_wrong_at: string
  resolved_at: string | null
  resolved: boolean
}

export interface MistakesResponse {
  items: MistakeItem[]
  total: number
}

export interface AccuracyStats {
  total: number
  correct: number
  accuracy: number
}

export interface RadarRow {
  key: string
  label: string
  value: number
  attempts: number
  correct: number
}

export interface WeakTag {
  tag: string
  attempts: number
  correct: number
  accuracy: number
}

export interface UpcomingDue {
  date: string
  label: string
  count: number
}

export interface TrackProgress {
  track: string
  label: string
  total: number
  completed: number
  percent: number
}

export interface DashboardData {
  date: string
  today: {
    due_reviews: number
    next_unit: UnitSummary | null
    oral_question: {
      id: string
      unit_id: string
      unit_slug: string | null
      unit_title: string | null
      stem_md: string
      difficulty: number
    } | null
    tutor_tasks: StudyTaskItem[]
  }
  streak_days: number
  accuracy: { d7: AccuracyStats; d30: AccuracyStats; all: AccuracyStats }
  radar: RadarRow[]
  weak_tags: WeakTag[]
  upcoming_due: UpcomingDue[]
  tracks: TrackProgress[]
  totals: {
    units: number
    units_completed: number
    units_available: number
    questions: number
    attempts: number
    open_mistakes: number
  }
}

export interface LabRun {
  id: number
  lab_id: string
  kind: string
  passed: boolean
  status: string
  duration_ms: number
  code_md5: string
  created_at: string
}

export interface LabItem {
  id: string
  unit_id: string
  type: 'visual' | 'code' | 'experiment'
  title: string
  description: string
  entry: string
  tags: string[]
  difficulty: number
  est_minutes: number
  task?: string
  passed: boolean
  last_run: LabRun | null
}

export interface LabDetail extends LabItem {
  recent_runs: LabRun[]
  starter?: string
  signature?: string
  timeout_seconds?: number
  hint_count?: number
}

export interface LabTestResult {
  name: string
  passed: boolean
  message: string
}

export interface LabRunResponse {
  lab_id: string
  run_id: number
  created_at: string
  passed: boolean
  status: string
  tests: LabTestResult[]
  stdout: string
  stderr: string
  duration_ms: number
  code_md5: string
}

export interface ExperimentItem {
  id: string
  title: string
  description: string
  source: string
  tags: string[]
  timeout: number
  passed: boolean
  last_run: {
    id: number
    exp_id: string
    exit_code: number
    status: string
    duration_ms: number
    created_at: string
  } | null
}

export interface ExperimentRunResponse {
  exp_id: string
  run_id: number
  created_at: string
  passed: boolean
  status: string
  exit_code: number
  stdout: string
  stderr: string
  duration_ms: number
}

export interface StudyTaskItem {
  id: number
  title: string
  description: string
  minutes: number
  done: boolean
}

export interface TutorStatus {
  connected: boolean
  models: string[]
  base_url: string
  model: string
  selected_model: string | null
  is_local: boolean
  error: string | null
  rag_chunks: number
}

export interface Citation {
  source_type: string
  source_id: string
  title: string
  url: string
  anchor: string
}

export interface TutorMessageData {
  id: number
  session_id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  citations: Citation[]
  created_at: string
}

export interface ChatMessage {
  id?: number | string
  role: 'user' | 'assistant'
  content: string
  citations?: Citation[]
  pending?: boolean
}

export interface TutorSessionSummary {
  id: string
  mode: string
  title: string
  unit_id: string | null
  message_count: number
  last_message: string
  created_at: string
  updated_at: string
}

export interface TutorSessionDetail {
  id: string
  mode: string
  title: string
  unit_id: string | null
  created_at: string
  updated_at: string
  messages: TutorMessageData[]
}

export interface GeneratedFollowUp {
  question: string
  hit_points?: string[]
  model_answer?: string | null
}

export interface GeneratedQuestionPayload {
  type: 'single' | 'multi' | 'cloze' | 'oral'
  stem_md: string
  options?: string[] | null
  answer?: string | string[] | null
  explanation_md?: string | null
  difficulty: number
  tags?: string[]
  template?: string | null
  answers?: string[] | null
  key_points?: string[] | null
  follow_ups?: GeneratedFollowUp[] | null
  rubric?: Record<string, unknown> | null
}

export interface TutorDraft {
  id: string
  kind: string
  unit_id: string | null
  payload: GeneratedQuestionPayload
  status: 'draft' | 'accepted' | 'discarded' | string
  question_id: string | null
  created_at: string
  updated_at: string
  notice: string
}

export interface OralDimensionScore {
  dimension: string
  score: number
  max_score: number
  comment: string
}

export interface OralGradeResult {
  question_id: string
  total_score: number
  max_score: number
  passed: boolean
  dimensions: OralDimensionScore[]
  hit_points: string[]
  missing_points: string[]
  improved_answer: string
  follow_up_questions: string[]
  notice: string
  model: string
}

export interface StudyPlanTask {
  title: string
  description: string
  minutes: number
  type: string
}

export interface StudyPlanResult {
  date: string
  summary: string
  total_minutes: number
  tasks: StudyPlanTask[]
  notice: string
  model: string
  snapshot: Record<string, unknown>
}

export interface ResourceBase {
  id: string
  title: string
  url: string
  kind: string
  language: string
  license: string
  why: string
  tags: string[]
}

export interface CurriculumResource extends ResourceBase {
  stages: { id: string; title: string }[]
  modules: {
    id: string
    title: string
    learning_mode?: string
    href?: string | null
  }[]
}

export interface CurriculumPractice {
  title: string
  source: string
  steps: string[]
  acceptance: string
}

export interface CurriculumProgress {
  total_units: number
  completed_units: number
  total_lessons: number
  completed_lessons: number
  total_items: number
  completed_items: number
  percent: number
  state: 'not_started' | 'in_progress' | 'done' | string
}

export interface LessonProgress {
  status: 'not_started' | 'done' | string
  completed_at: string | null
  updated_at: string | null
}

export interface LessonSummary {
  id: string
  module_id: string
  title: string
  summary: string
  est_minutes: number
  progress: LessonProgress
}

export interface CurriculumLesson extends LessonSummary {
  objectives: string[]
  source_ids: string[]
  version: number
}

export interface CurriculumModule {
  id: string
  kind: 'core' | 'practice' | 'capstone' | string
  title: string
  summary: string
  est_minutes: number
  unit_ids: string[]
  resource_ids: string[]
  outcomes: string[]
  practice: CurriculumPractice
  units: UnitSummary[]
  resources: ResourceBase[]
  lesson: CurriculumLesson | null
  progress: CurriculumProgress
  learning_mode: 'deep-unit' | 'lesson' | 'resource-practice' | string
}

export interface CurriculumStage {
  id: string
  order: number
  icon: string
  title: string
  short_title: string
  goal: string
  outcomes: string[]
  est_weeks: number
  modules: CurriculumModule[]
  progress: CurriculumProgress
}

export interface PlanWeek {
  week: number
  stage_id: string
  title: string
  focus: string
  unit_ids: string[]
  resource_ids: string[]
  lesson_ids: string[]
  practice: string
  checkpoint: string
  stage: {
    id: string
    title: string
    short_title: string
    icon: string
    order: number
  } | null
  units: UnitSummary[]
  resources: ResourceBase[]
  lessons: LessonSummary[]
}

export interface CurriculumPlan {
  id: string
  title: string
  description: string
  weeks: PlanWeek[]
}

export interface CurriculumData {
  version: number
  updated_at: string
  title: string
  subtitle: string
  estimated_weeks: number
  how_to_use: string[]
  stages: CurriculumStage[]
  resources: CurriculumResource[]
  plans: CurriculumPlan[]
  default_plan: string | null
  totals: {
    units: number
    completed_units: number
    lessons: number
    completed_lessons: number
    items: number
    completed_items: number
    stages: number
    modules: number
    resources: number
  }
}

export interface LessonDetail {
  id: string
  module_id: string
  title: string
  summary: string
  est_minutes: number
  objectives: string[]
  source_ids: string[]
  version: number
  content_md: string
  progress: LessonProgress
  stage: {
    id: string
    title: string
    short_title: string
    icon: string
    order: number
  } | null
  module: {
    id: string
    title: string
    kind: string
    summary: string
    est_minutes: number
    outcomes: string[]
    practice: CurriculumPractice | null
  } | null
  resources: ResourceBase[]
  prev_lesson: { id: string; title: string } | null
  next_lesson: { id: string; title: string } | null
}

export interface LaneInfo {
  code: string
  name: string
  question: string
  description: string
}

export interface MasteryLevel {
  key: string
  label: string
  description: string
}

export interface SpaceProgress {
  curriculum_available: boolean
  items: number
  completed_items: number
  percent: number
  units: number
  completed_units: number
  lessons: number
  completed_lessons: number
}

export interface SpaceBrief {
  id: string
  name: string
  icon: string
  kind: string
  status: string
  order: number
  tagline: string
}

export interface FrameworkInfo {
  id: string
  name: string
  kind: string
  summary: string
  official_url: string
  used_by_spaces: string[]
}

export interface SpaceLaneContent {
  summary: string
  outcomes: string[]
}

export interface LearningSpace extends SpaceBrief {
  goal: string
  audience: string
  estimated_weeks: number
  prerequisites: string[]
  related_spaces: string[]
  outcomes: string[]
  lanes: {
    theory: SpaceLaneContent
    lab: SpaceLaneContent
    engineering: SpaceLaneContent
  }
  toolkit_refs: string[]
  frameworks: FrameworkInfo[]
  framework_count: number
  progress: SpaceProgress
  prerequisites_info: SpaceBrief[]
  related_info: SpaceBrief[]
  lane_summaries: Record<string, string>
  curriculum_meta: {
    title: string
    subtitle: string
    estimated_weeks: number
    totals: CurriculumData['totals']
    stage_count: number
  } | null
  lanes_meta?: Record<string, LaneInfo>
  framework_lane_meta?: LaneInfo
  mastery_levels?: MasteryLevel[]
  newbie_mode?: string[]
}

export interface SpacesResponse {
  version: number
  updated_at: string
  total: number
  items: LearningSpace[]
  lanes: Record<string, LaneInfo>
  framework_lane: LaneInfo
  mastery_levels: MasteryLevel[]
  newbie_mode: string[]
  frameworks_total: number
}

export interface KnowledgeNoteSummary {
  id: string
  title: string
  tags: string[]
  source_refs: string[]
  excerpt: string
  created_at: string | null
  updated_at: string | null
}

export interface KnowledgeOutgoingLink {
  raw_title: string
  to_note_id: string | null
  resolved: boolean
}

export interface KnowledgeBacklink {
  id: string
  title: string
}

export interface KnowledgeNoteDetail extends KnowledgeNoteSummary {
  content_md: string
  links: KnowledgeOutgoingLink[]
  backlinks: KnowledgeBacklink[]
}

export interface KnowledgeListResponse {
  items: KnowledgeNoteSummary[]
  total: number
  tags: string[]
}

export const TRACK_LABELS: Record<string, string> = {
  tool: '工具线 · Transformers 实战',
  principle: '原理线 · 现代 LLM 组件',
  frontier: '前沿线 · 2026 技术雷达',
}

export const TRACK_ORDER: Record<string, number> = { tool: 0, principle: 1, frontier: 2 }

export const TYPE_LABELS: Record<string, string> = {
  single: '单选',
  multi: '多选',
  cloze: '填空',
  code: '代码',
  oral: '口述',
}

export const CONFIDENCE_LABELS: Record<string, string> = {
  unsure: '不熟',
  fuzzy: '模糊',
  sure: '确定',
}
