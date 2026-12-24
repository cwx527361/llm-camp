# 016 · Learning Spaces — Implementation Plan

## 1. 架构

```
content/spaces/_meta.yaml               # 三主线、F 辅线、掌握度、新手模式定义
content/spaces/<space-id>/space.yaml    # 空间定位、先修/相关、T/L/E 产出、F 引用
content/frameworks/registry.yaml        # 共享工具与框架卡
backend/app/services/spaces.py          # 空间注册表聚合 + llm-core 进度
backend/app/api/routes/spaces.py        # /api/spaces, /api/spaces/{id}
frontend/src/pages/SpacesPage.tsx       # 空间地图
frontend/src/pages/SpaceDetailPage.tsx  # 空间总览
```

空间配置与内容全部是文件真源；后端只负责校验后的聚合与进度计算，新增空间无需改平台代码。

## 2. 分阶段交付

### Phase P0 · 空间注册表与三主一辅（已完成）
- 7 个空间（Starter 桥接 + LLM 核心 + Agent 工程 + 知识工程 + 数据工程 + 项目管理 + 架构）
- `_meta.yaml` 定义 T/L/E/F、掌握度路径、新手模式原则
- 32 个共享工具与框架注册表
- `/spaces`、`/spaces/{id}` 页面
- `llm-core` 继承现有课程进度（10 单元 + 8 讲义）

### Phase P1 · 章节框架与 Starter 桥接（下一阶段）
- 空间章节 schema：
  ```yaml
  chapters:
    - id: agent-t01
      lane: theory | lab | engineering | toolkit
      order: 1
      title: "..."
      objectives: [...]
      prerequisites: [...]
      paired_with: [agent-l01, agent-e01]
      content_ref: ...
      deliverable: ...
      acceptance: [...]
      mastery_gate: ...
  ```
- `content/spaces/<id>/chapters.yaml` 或每章独立文件；
- Starter 桥接内容（诊断、环境、Python/终端/Git/JSON/HTTP、学习方法）；
- 新手 Guided 模式：只展示当前下一步、隐藏完整矩阵、F 工具卡即用即学；
- 章节进度表（T/L/E/F 分别统计）与掌握度门禁。

### Phase P2 · 个人知识内核与经验画像
- 独立 spec 017：Knowledge Vault MVP（`vault/` 文件真源 + Inbox/笔记 + `[[wiki link]]` + 搜索 + 反向链接）
- 后续 018：Experience Profile（STAR-R 经验卡、技能矩阵、隐私级别、经验化讲解）
- 章节 ↔ 知识卡 ↔ 经验卡 ↔ 项目任务双向链接

### Phase P3 · 项目/数据/Agent 实作空间
- 019：Projects & Tasks（项目章程、里程碑、任务依赖、周复盘、作品集）
- 020：Agent Engineering Space（Prompt 版本 + Eval、RAG 评测、MCP/A2A、Loop/Harness Trace、受控 RSI）
- 021：Data Engineering Space（来源快照、管线 Job、质量/血缘、备份恢复）
- Architecture / Knowledge / Data / PM 章节落地

## 3. 关键设计约束

- 每个空间必须同时有 T、L、E 三主线描述和 F 引用；不允许只列视频/外链。
- 每个 E 章节必须有 `deliverable + acceptance + evidence`，不能因“已读”自动完成。
- F 章节共享，不按空间复制；通过 `toolkit_refs` 与 `used_by_spaces` 互相引用。
- 规划中空间明确标注 `planned`，不伪造完成进度；`llm-core` 才聚合现有真实进度。
- 隐私：个人 `vault/` 内容默认不进入公共 Git（`.gitignore`），仅代码与模板入库。

## 4. 验证

- `scripts/validate_content.py` 校验空间/框架引用完整性。
- `backend/tests/test_spaces.py` 校验 `/api/spaces`、详情、`llm-core` 进度同步。
- `frontend/src/spaces.test.tsx` 校验空间地图与详情页。
