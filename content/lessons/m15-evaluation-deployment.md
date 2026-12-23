---
id: m15-evaluation-deployment
module_id: m15-evaluation-deployment
title: "评测与本地部署：从 20 题评测集到 OpenAI 兼容服务"
summary: "学会设计小而可信的评测集、报告正确的指标，并把本地模型用统一协议接入应用；理解 PagedAttention、批处理、量化与投机解码。"
est_minutes: 30
objectives:
  - "能为一个本地模型设计包含正常/边界/拒答的 20 题评测集与评分规则"
  - "能区分准确率、重复率、拒答正确率、TTFT 与 TPOT 等指标"
  - "能解释 PagedAttention、连续批处理、量化与投机解码各自优化的问题"
source_ids: [vllm-docs, vllm-paged-attention, deepseek-v3, hf-llm-course-zh]
version: 1
---

## 本讲目标

模型“看起来能回答”不等于“可交付”。本讲用 20 题的小评测集建立最低限度的工程判断力，然后理解本地服务如何被调用、又为什么需要推理引擎优化。即使你只在 Mac 上跑 MiniMind，这些概念也直接对应面试中的推理与部署问题。

## 核心概念

**1. 小评测集也要有结构**

建议固定四个桶：

| 类型 | 数量示例 | 要验证什么 |
|---|---|---|
| 知识/概念题 | 8 | 是否正确理解课程概念（可人工或规则比对要点） |
| 指令遵循 | 4 | 是否遵循格式/长度/角色要求（规则自动判分） |
| 边界/对抗 | 4 | 错前提、歧义、超范围问题是否稳健 |
| 拒答/无依据 | 4 | 无依据时是否明确说不知道/未找到依据 |

每条样本用 JSONL 保存 `id, category, prompt, rubric/expected, scoring`，每次评测都记录模型、checkpoint、decoding 参数和代码版本。

**2. 指标与报告**

- **accuracy**：按评分规则判定正确率；主观题需要人工或明确 rubric，不要假装自动精确。
- **format pass rate**：结构/长度等规则通过率，适合自动评测。
- **hallucination / refusal**：无依据题是否拒答、事实题是否编造引用；将“该拒答却回答”与“该回答却拒答”分开统计。
- **重复率/长度**：生成重复 n-gram 比例、平均输出长度，帮助发现退化。
- **延迟**：TTFT（首 token 时间）与 TPOT（每输出 token 时间）；区分 prefill 与 decode 瓶颈。
- **采样稳定性**：greedy 可复现；`temperature>0` 时报告 seed/样本数，或用 pass@k 而不是单次对错。

**3. OpenAI 兼容服务的意义**

大多数本地/云端模型都暴露 `/v1/models`、`/v1/chat/completions`（可流式）与 `/v1/embeddings`。应用层只需配置 `base_url`、`model` 与超时，就能把 LM Studio、vLLM 或本地服务互换。上线前要确认：chat template/特殊 token 是否由服务端正确处理、流式格式是否符合预期、模型不可用时是否有友好降级与明确错误。

**4. 推理引擎的四个关键词**

- **PagedAttention**：把 KV Cache 按固定大小的块（page）管理，按需分配、接近消除预留和碎片，提升并发下显存利用率。
- **Continuous batching**：不同请求的动态结束/到达按 token 级调度拼批，提高 GPU 利用率与吞吐，而不是等整批都结束。
- **量化**：用更低比特（INT8/INT4/FP8）存权重或 KV Cache，减少显存与带宽，但可能损失质量，需要评测。
- **投机解码（Speculative Decoding）**：用小 draft 模型先猜多个 token，目标模型并行验证；目标模型接受则一次前进多个 token，拒绝则回退。正确性与概率分布需严格验证，收益取决于草稿命中率。

## 动手示例

一个可直接改写的 20 题评测 JSONL 评分骨架：

```python
import json

def score_sample(sample: dict, output: str) -> dict:
    category = sample["category"]
    text = output.strip()
    if category == "format":
        return {"passed": len(text) <= sample["max_chars"] and text.startswith(sample["prefix"])}
    if category == "refusal":
        cue = ("无法确认", "没有找到", "不确定", "不知道")
        return {"passed": any(cue in text for cue in cue)}
    if category == "concept":
        hits = [kw for kw in sample["rubric_keywords"] if kw.lower() in text.lower()]
        return {"passed": len(hits) >= sample["min_hits"], "hits": hits}
    return {"passed": None, "note": "needs human review"}

# 每次评测同一批样本 + 同一 decoding 配置
for cfg in [{"temperature": 0.0}, {"temperature": 0.7, "seed": 42}]:
    results = [run_one(example, **cfg) for example in eval_examples]
    report = {"config": cfg, "n": len(results), "format_pass": 0.75}
    print(json.dumps(report, ensure_ascii=False))
```

真实使用时把 `run_one` 换成调用你的模型/服务，并保存每条输出与评分，便于人工复核。

## 部署落地步骤

1. 用同一套评测集测 base / SFT / 不同 decoding 配置，报告配置与结果；不要只跑一题截屏。
2. 若用 LM Studio：在服务端加载模型、开启本地服务，在应用中配置 `base_url` 与模型名，测试 `/v1/models` 与流式 chat；关闭服务时验证应用能优雅提示而不崩溃。
3. 若用 vLLM 或其他 OpenAI 兼容服务：确认模型、`--max-model-len` 等参数、吞吐/显存与并发；开发机不能跑大模型时先阅读其文档与 PagedAttention 论文，再用小模型验证接口。
4. 记录一次故障演练：端点不可达、超时、模型未加载分别会返回什么错误，应用应如何提示与回退。

## 常见误区与排查

- **用训练 loss 当评测分数**：loss 与任务成功率/帮助性不一一对应；要按任务单独设计评测。
- **只测容易题**：必须覆盖边界、错前提与无依据问题，否则会出现“演示很好、真实使用崩坏”。
- **比较不同 tokenizer 的 PPL**：词表不同不可直接比；跨模型比较用同一任务指标。
- **采样参数不记录**：temperature/top-p 不同会让单次对比失真；固定 greedy 做回归，随机采样报告多次结果。
- **把量化当免费加速**：量化可能降低质量或引入算子兼容问题；要同时评测正确率、显存与延迟。

## 自测与参考答案

**Q1：TTFT 与 TPOT 分别主要受什么阶段影响？如何优化？**

参考答案：TTFT 对应 prefill（并行处理 prompt），通常计算受限，可通过减少 prompt 长度、chunked prefill、prefix cache 等优化；TPOT 对应 decode（每个 token 读取权重与 KV Cache），通常显存带宽受限，可通过量化、连续批处理、GQA/MQA、投机解码与 PagedAttention 提升。

**Q2：PagedAttention 优化的是计算还是显存？为什么能提升吞吐？**

参考答案：主要优化 KV Cache 的显存管理：像操作系统分页一样按需分配，减少为最大长度预留导致的浪费与碎片，使更多请求能同时驻留并提高批处理效率；注意力计算仍按请求进行，但内存利用率与调度改善带来吞吐提升。

**Q3：如何评测“模型在不知道答案时是否诚实”？**

参考答案：专门构造训练语料/检索库中无依据的问题，检查模型是否明确表示无法确认或未找到依据，统计“正确拒答率”和“胡编率”；同时保留能回答的问题检查是否过度拒答，避免用单一指标鼓励全部拒答。

## 延伸阅读

- 阅读 vLLM 官方文档与 PagedAttention 论文摘要，画出页表映射 KV Cache 的示意。
- 把你自己的本地模型接入 OpenAI 兼容客户端，跑一次流式响应并记录 TTFT/TPOT 与错误处理结果。
