---
id: m17-agent-engineering
module_id: m17-agent-engineering
title: "RAG、Agent 与 Context 工程：从检索到可观测评测"
summary: "把 LLM 当系统组件：理解 RAG 的切块/检索/生成/引用、Agent 的规划-行动-观察循环，以及如何用可复现指标评估一个本地助教。"
est_minutes: 35
objectives:
  - "能画出 RAG 索引与查询链路，并为每个阶段定义可检查的失败模式"
  - "能解释 Agent 的工具调用循环、上下文管理与安全边界"
  - "能用引用命中率、拒答正确率、人工可读性等指标评估 AI 助教"
source_ids: [hf-llm-course-zh, vllm-docs, minimind-repo]
version: 1
---

## 本讲目标

模型能力只是系统的一部分。一个能用的 AI 学习平台还需要：找到正确资料、把资料裁剪成模型能用的上下文、在不确定时拒答、把答案的引用交给用户核对，并且可被评测与迭代。本讲以本项目 AI 助教/陪学为案例，把抽象“Agent”拆成可工程化组件。

## 核心概念

**1. RAG 的最小完整链路**

1. **摄取**：从本地单元、题库、笔记等读取文本，保留来源 URL/ID、标题与版本。
2. **切块**：按标题/section 切分，控制每块 400–800 token 左右；过大会引入噪声，过小会丢失上下文。
3. **索引**：词法检索（如 SQLite FTS5/BM25）与可选向量检索；中文可以做 bigram 预处理来改善 FTS 召回。
4. **检索**：根据用户问题 + 当前单元/会话上下文筛选 Top-k，可做混合检索与 rerank。
5. **生成**：把检索到的上下文带编号放入提示词，要求“只依据上下文回答；引用编号；无依据明确说明”。
6. **引用与拒答**：返回 `citations`，前端可点击跳转；检索为空或无依据时输出“未找到依据”，不要凭记忆编造。

**检索失败通常不是模型问题**：切块把关键定义和解释分开、问题用词与原文不同、只做单路检索、或 `unit_id` 过滤过窄，都会导致“模型明明很强却答不上来”。评测时要区分**检索失败**与**生成失败**。

**2. Agent 循环：Plan → Act → Observe → Update**

Agent 在 LLM 之外增加了工具与环境交互：

- **模型**决定下一步：直接回答、调用哪个工具、参数是什么；
- **工具层**执行搜索、读文件、算数、调用 API，并返回结构化结果；
- **循环控制器**把观察结果写回上下文，限制最大步数/超时/预算，避免无限循环；
- **权限与沙箱**：工具必须有白名单、参数校验与最小权限；不可信外部内容不能当指令执行；副作用操作要人工确认。

**3. Context 工程与 Harness**

上下文窗口有限，且不是越长越好。工程上要做：系统提示与工具 schema 的稳定分层、历史压缩/摘要、检索片段裁剪、重要状态显式保存、失败重试与终止条件。**Harness** 指围绕模型的外层运行框架（提示模板、工具路由、循环、日志与评测）；面试中能把“模型能力”与“harness 决策”分开讨论很关键。

**4. 评估：看全链路而不是只看回答**

| 层级 | 指标示例 | 怎么测 |
|---|---|---|
| 检索 | Recall@k、引用命中率 | 人工标注正确来源是否在 Top-k/引用中 |
| 生成 | 依据一致性、无依据拒答率、事实错误率 | 固定 rubric 或人工检查；构造无依据问题 |
| 体验 | 延迟、流式首 token、平均长度、重复率 | 日志统计 + 用户操作（停止/重试） |
| Agent | 任务完成率、工具调用成功率、平均步数、越权/不安全调用 | 小任务集回放，记录每步 trace |

**没有无依据拒答题的评测是不完整的**：只测能回答的问题，会奖励模型胡编；必须同时测“该拒答时是否拒答”和“该回答时是否过度拒答”。

## 动手示例

下面是一个与框架无关的最小 RAG 评估脚本骨架，可直接改造成本项目 AI 助教的离线评测：

```python
import json

CASES = [
    {"id": "c1", "question": "为什么 softmax 要减最大值？", "must_cite": "attention-01-softmax", "should_refuse": False},
    {"id": "c2", "question": "这个平台支持哪些云厂商账号同步？", "must_cite": None, "should_refuse": True},
    {"id": "c3", "question": "MiniMind 预训练数据格式是什么？", "must_cite": None, "should_refuse": False},
]

def evaluate(run_chat, cases=CASES):
    rows = []
    for case in cases:
        result = run_chat(case["question"])        # 返回 {answer, citations, latency_ms}
        cited_urls = " ".join(c.get("url", "") + " " + c.get("title", "") for c in result["citations"])
        refused = "没有找到依据" in result["answer"] or "无法确认" in result["answer"]
        cite_hit = bool(case["must_cite"]) and case["must_cite"] in cited_urls or None
        rows.append({
            **case,
            "answer": result["answer"],
            "cited": [c.get("title") for c in result["citations"]],
            "refused": refused,
            "refusal_ok": refused == case["should_refuse"],
            "cite_hit": cite_hit,
            "latency_ms": result["latency_ms"],
        })
    summary = {
        "n": len(rows),
        "refusal_acc": sum(r["refusal_ok"] for r in rows) / len(rows),
        "citation_hits": sum(1 for r in rows if r["cite_hit"]) / max(1, sum(1 for r in rows if r["must_cite"])),
        "avg_latency_ms": sum(r["latency_ms"] for r in rows) / len(rows),
    }
    return summary, rows

# 用法示例（替换成真实 API/模型调用：
# summary, rows = evaluate(lambda q: call_local_tutor(q))
# print(summary)
```

真实评测时最好把 `rows` 保存为 JSONL，保留失败答案与引用，逐条人工复核；同时记录模型版本、RAG 索引版本与检索参数。

## 工程排查顺序

遇到“AI 助教答不好”时，按链路逐段定位：

1. **问题是否在索引里**：检查对应单元/题目是否已经 reindex，chunk 是否包含答案；直接运行检索查询看 Top-k。
2. **检索是否相关**：看 Top-k 标题/文本是否包含关键证据；中文可试 bigram 或关键词查询。
3. **上下文是否被截断**：长 chunk、过多历史或系统提示挤掉证据。
4. **提示与模型**：是否要求只依据上下文、编号引用；LM Studio 是否返回了拒答；温度是否过高。
5. **前端展示**：引用是否可点击、流式事件是否丢失、错误是否被吞掉。

Agent 场景再加一层：工具 schema 是否清晰、参数校验是否拒绝非法输入、失败是否重试/重规划、是否有最大步数/超时/成本上限。

## 常见误区

- **把 RAG 当普通搜索**：检索只是输入，生成必须受引用约束并可拒答，否则模型仍会编造。
- **只加长上下文**：无关 chunk 越多噪声越大、成本越高；关键是相关性、排序与去重。
- **让 Agent 无限循环**：必须有预算、步骤上限和失败出口。
- **评测样本只来自训练/演示数据**：至少加入 OOD、错前提、无依据与安全边界样本。

## 自测与参考答案

**Q1：回答“没有找到依据”时，如何判断是检索失败还是模型过度保守？**

参考答案：先人工检查对应资料是否在索引、Top-k 是否包含关键证据。如果证据在上下文中但模型仍拒答，属于提示/生成问题；如果证据未被检索到，是切块/检索/过滤问题。可分别构造检索命中与检索缺失的测试用例定位。

**Q2：Agent 与普通 RAG 问答相比多了什么关键风险？**

参考答案：多步循环与工具执行引入权限、越权操作、无限循环、错误累积与环境副作用风险；需要最小权限工具白名单、参数校验、步数/超时限制、不可信内容隔离以及可审计的 trace。

**Q3：设计一个评测指标组合，避免模型“过度拒答”拿高分？**

参考答案：同时统计正确拒答率（无依据题）和可回答题的完成率/依据一致性，并设置相反错误（该答不答）的惩罚或单独指标；再看平均长度和人工可读性，避免用单一“拒答率”或单一准确率驱动模型退化为全部拒答或全部胡编。

## 延伸阅读

- 用本讲的评估骨架评测本项目 AI 助教：构造 10 个有依据问题 + 3 个无依据问题，记录引用命中与拒答表现。
- 阅读 Hugging Face LLM Course 中关于 RAG/Agent 与工具调用的章节，与自己的评测结果对照改进。
