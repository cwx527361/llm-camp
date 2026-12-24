# 019 · Unified Icon System — Feature Specification

Status: Implemented · Milestone: M1 产品化 · Created: 2026-12-24

## 1. 摘要
建立与品牌 Logo 一致的自绘 SVG 图标系统，替换全站 emoji / 系统自带图标符号：
统一 24×24 网格、1.8px 圆角描边、`currentColor` 继承；空间与章节图标改为字符串 ID 配置，
由内容校验脚本约束合法图标名。图标全部由前端组件内联渲染，不引入图标字体或外部依赖。

## 2. 设计规范
- 画布：`viewBox="0 0 24 24"`
- 描边：默认 1.8，`stroke-linecap="round"`、`stroke-linejoin="round"`
- 填充：默认 `fill="none"`；实心状态（`star-filled`、复选框、警示点等）使用 `currentColor`
- 颜色：跟随父级 `currentColor`（Tailwind `text-*`），自动适配浅色/深色主题
- 几何：与品牌 Logo 的圆角、节点、星芒语言一致，不使用 emoji / 彩色贴图
- 无障碍：装饰性图标 `aria-hidden`；独立表意图标通过 `title` 暴露 `role="img"`

## 3. 图标清单（41 个）
- 品牌 / 空间：`core`、`sprout`、`bot`、`network`、`database`、`project`、`layers`
- 学习路线：`blocks`、`cpu`、`gauge`、`target`、`zap`、`sparkles`
- 功能：`compass`、`map`、`book`、`flask`、`chat`、`terminal`、`search`、`play`、`upload`
- 状态 / 操作：`spark`、`check`、`check-circle`、`x`、`x-circle`、`alert`、`lock`、`star`、`star-filled`、`flame`、`trophy`、`checkbox`、`checkbox-checked`
- 侧栏导航：`home`、`dashboard`、`settings`、`sun`、`moon`、`chevron-down`

## 4. 映射规则
| 场景 | 图标名 |
|---|---|
| Starter 0 起点桥接 | `sprout` |
| LLM 核心 | `core` |
| Agent 工程 | `bot` |
| 知识工程 / 知识库 | `network` |
| 数据工程 | `database` |
| 项目管理 | `project` |
| 架构 | `layers` |
| 学习路线阶段 1–6 | `blocks` / `cpu` / `gauge` / `target` / `zap` / `sparkles` |

内容文件 `content/spaces/*/space.yaml` 的 `icon` 与 `content/curriculum.yaml` 各 stage 的 `icon` 必须使用上述 ID；
`scripts/validate_content.py` 校验 `ALLOWED_ICON_NAMES`。`Icon` 组件仅保留旧 emoji 到图标 ID 的兼容映射（不对外展示 emoji）。

## 5. 替换范围
- 首页：功能卡片、空间卡片、勾选项
- 学习空间列表与详情：空间图标、先修/相关空间、结果勾选
- 学习路线、站内讲义、课程模块：阶段/讲义/实践/锁定/完成状态
- 仪表盘：连续学习火焰、全部完成奖杯、任务复选框
- 知识库：空状态书本
- 复习页、单元页、实验室、代码判分、题目练习、AI 助教状态、设置警告
- 全站 UI 不再出现 emoji 字符（包括测试 fixture）

## 6. 验收标准
- AC-I01 源码、内容与页面渲染不再使用 emoji 图标。
- AC-I02 空间/阶段图标由 YAML ID 驱动，经过 `Icon` 统一渲染。
- AC-I03 图标支持 `currentColor`、尺寸与无障碍标题。
- AC-I04 校验脚本拒绝未知图标 ID。
- AC-I05 后端/前端测试、lint、build 全量通过。
