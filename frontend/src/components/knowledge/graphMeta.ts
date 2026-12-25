import type { KnowledgeGraphNodeType } from '../../types'

export interface NodeTypeMeta {
  label: string
  color: string
  description: string
}

export const NODE_TYPE_ORDER: KnowledgeGraphNodeType[] = [
  'note',
  'unit',
  'lesson',
  'question',
  'frontier',
  'resource',
  'tag',
  'unresolved',
]

export const NODE_TYPE_META: Record<KnowledgeGraphNodeType, NodeTypeMeta> = {
  note: { label: '个人笔记', color: '#7c3aed', description: '你自己写下的原子笔记' },
  unit: { label: '深度单元', color: '#0284c7', description: '平台内的深度课程单元' },
  lesson: { label: '站内讲义', color: '#0891b2', description: '平台内的实践讲义' },
  question: { label: '练习题', color: '#059669', description: '单元配套的练习题' },
  frontier: { label: '前沿条目', color: '#d97706', description: '精选论文、报告与技术动态' },
  resource: { label: '学习资源', color: '#4f46e5', description: '课程、论文、文档与代码资源' },
  tag: { label: '知识标签', color: '#64748b', description: '跨类型连接知识点的主题标签' },
  unresolved: { label: '待创建', color: '#94a3b8', description: '被引用但还不存在的笔记' },
}

export const RELATION_LABELS: Record<string, string> = {
  tagged: '标签关联',
  prerequisite: '先修',
  has_question: '包含题目',
  linked_unit: '关联单元',
  covers_unit: '覆盖单元',
  uses_resource: '使用资源',
  supports_unit: '支撑单元',
  wiki_link: '双向链接',
  reference: '来源引用',
  unresolved_link: '待创建笔记',
}

export const REVERSE_RELATION_LABELS: Record<string, string> = {
  tagged: '标签关联',
  prerequisite: '后续单元',
  has_question: '所属单元',
  linked_unit: '相关前沿',
  covers_unit: '所属讲义',
  uses_resource: '使用讲义',
  supports_unit: '支撑资源',
  wiki_link: '双向链接',
  reference: '被引用',
  unresolved_link: '引用它的笔记',
}
