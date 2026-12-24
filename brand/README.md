# LLM Camp · 品牌标识

## 概念：三线汇光（Converging Paths）

平台的学习不是一条孤立的课程线，而是把三类学习与实作汇聚成自己的知识核心：

| 元素 | 含义 |
|---|---|
| 三个起点节点与三条上升曲线 | 任意入口开始的三条主线：**理论线 T（学习青）**、**实验落地线 L（探索紫）**、**工程实践线 E（实践绿）** |
| 三条曲线汇聚的星光 | **掌握与知识核心**：理解、做出来、交付并沉淀为个人能力 |
| 环绕星光的虚线轨道与卫星 | **工具与框架辅线 F**：围绕学习主线按需即用即学，服务于核心而不喧宾夺主 |
| 深空蓝圆角徽章 | 本地优先的个人学习空间与知识库：安静、可长期积累 |
| `LLM Camp / Camp` 渐变字标 | `LLM` 保留技术底色，`Camp` 从学习青过渡到探索紫，表示从理论走向实践 |

主张：**读懂 · 练会 · 交付 · 沉淀**。

## 配色

| 名称 | 色值 | 用途 |
|---|---|---|
| 深空蓝 Ink | `#0B122A` | 徽章底色、浅色背景标题 |
| 学习青 Learning Sky | `#38BDF8` | 理论线 T |
| 探索紫 Exploration Violet | `#818CF8` | 实验落地线 L |
| 实践绿 Practice Emerald | `#2DD4BF` | 工程实践线 E |
| 星轨粉 Orbit Pink | `#F0ABFC` | 工具与框架辅线上的卫星点缀 |
| 星芒白 Spark White | `#FFFFFF` → `#93C5FD` | 知识核心 / 掌握 |

浅色背景字标使用深空蓝；深色背景使用 `#F8FAFC`，`Camp` 使用 `#7DD3FC → #C4B5FD` 渐变。

## 字体

- 英文字标：`Avenir Next`（fallback：`Inter`、`Helvetica Neue`、系统无衬线）
- 中文：`PingFang SC` / `Noto Sans SC` / 系统无衬线
- SVG 中的字标保留为可编辑文本；正式印刷或对字体有严格要求的场景可转为轮廓。

## 界面统一图标系统

- 实现：`frontend/src/components/Icon.tsx`（32 个自绘 SVG 图标，无图标字体、无外部依赖）
- 规范：`24 × 24` 画布；默认 `1.8px` 描边，`stroke-linecap / linejoin = round`；`currentColor` 继承文字颜色，自动适配浅色与深色主题
- 风格：延续 Logo 的圆角、节点与星芒语言；不使用 emoji 或彩色贴图
- 内容配置：空间 `icon` 与课程 stage `icon` 使用字符串 ID（如 `core / bot / network / database / project / layers / blocks / cpu / gauge / target / zap / sparkles`），由 `scripts/validate_content.py` 校验
- 图标清单与映射见 `specs/019-unified-icons/spec.md`

## 文件清单

| 文件 | 用途 |
|---|---|
| `logo-mark.svg` | 应用图标 / 头像 / 空间徽章（圆角深色徽章） |
| `logo-primary.svg` | 浅色背景横版主标志（图标 + 字标 + 主张） |
| `logo-dark.svg` | 深色背景反白横版标志 |
| `logo-monochrome.svg` | 单色印刷、传真、低色数环境 |
| `brand-board.svg` / `brand-board.png` | 品牌视觉板与预览 |
| `../frontend/public/logo-mark.svg` | 平台页面内使用（侧栏、顶栏） |
| `../frontend/public/favicon.svg` | 浏览器 favicon |
| `../frontend/public/logo-primary.svg` / `logo-dark.svg` | 首页等页面按主题展示的横版标志 |

## 使用规范

- **最小尺寸**：图标徽章 ≥ 28 px（网页可到 24 px 仅作 favicon）；横版标志 ≥ 160 px 宽。
- **安全区**：标志四周至少保留徽章圆角半径（约徽章尺寸 1/4）的留白。
- **背景**：浅色背景用 `logo-primary.svg`，深色背景用 `logo-dark.svg`，单色限制场景用 `logo-monochrome.svg`。
- **不要**：拉伸变形、旋转、擅改配色、改变三色顺序与曲线方向、给图标叠加额外阴影或发光、把图标放在高饱和杂乱背景上。
- 小尺寸优先使用 `logo-mark.svg`，不要使用带小字的完整横版标志。

## 在平台中的位置

- 侧栏：`logo-mark.svg` + 文字 `LLM Camp` / `个人学习空间 · 知识沉淀`
- 顶栏：小尺寸 `logo-mark.svg` + `LLM Camp`
- 浏览器标题：`LLM Camp · 个人学习空间`
- Favicon：`/favicon.svg`
