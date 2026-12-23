---
id: infer-01-kv-sampling
slug: infer-01-kv-sampling
track: tool
stage: 3
order: 1
title: "自回归推理：KV Cache、采样与评测"
summary: "从 prefill/decode 到 KV Cache 计算、温度/top-k/top-p 采样与 MiniMind 推理实测，建立推理性能与评测意识。"
objectives:
  - "能解释 prefill 与 decode 阶段，手动计算给定配置的 KV Cache 大小"
  - "能写出 temperature / top-k / top-p 的过滤流程并解释各自作用"
  - "能用 MiniMind eval 脚本观察输出，并说明评测为什么要控制采样随机性"
prerequisites: [arch-01-gqa]
est_minutes: 55
difficulty: 4
exam_relevance: 5
tags: [inference, kv-cache, sampling, temperature, top-k, top-p, evaluation, minimind]
source_urls:
  - "https://arxiv.org/abs/2305.13245"
  - "https://arxiv.org/abs/2309.06180"
  - "https://github.com/jingyaogong/minimind"
license: MIT
version: 1
---

## 直觉

训练时整段序列一次送入模型并行计算；推理时却是一个**自回归循环**：先处理 prompt（**prefill**），得到第一个新 token；然后把这个 token 拼到输入末尾，再预测下一个，直到遇到 EOS 或达到长度上限（**decode**）。

朴素 decode 每生成一个 token 都把之前所有 token 重新算一遍 K/V，计算量随生成长度平方增长。**KV Cache** 把每一层历史 token 的 Key/Value 缓存下来：新 token 的 Q 只需与缓存的 K 计算注意力，再把新的 K/V 追加到缓存。代价是显存随 `batch × 序列长度 × 层数 × KV 头数 × head_dim` 线性增长，长上下文和高并发时 KV Cache 往往比权重更吃显存。

生成下一个 token 时，模型输出的是词表上的 logits。**采样策略**决定怎样从分布中选 token：

- **greedy / temperature→0**：总选概率最大的 token，确定但容易单调；
- **temperature**：缩放 logits，温度低更尖锐、温度高更平坦；
- **top-k**：只保留概率最高的 k 个候选再归一化；
- **top-p（nucleus）**：按概率降序累计，保留累计概率达到阈值 $p$ 的最小集合再归一化。

## 数学推导

**KV Cache 大小**（单个 batch 元素、完整上下文 $S$）：

$$\text{Bytes}=2\times B\times S\times L\times h_{kv}\times d_h\times \text{bytes\_per\_value}$$

其中因子 2 表示 K 和 V 两份，$L$ 为层数，$h_{kv}$ 为 KV 头数，$d_h$ 为每头维度。例：$B=1,S=2048,L=24,h_{kv}=4,d_h=128$，FP16（2 字节）时：

$$2\times1\times2048\times24\times4\times128\times2=100{,}663{,}296\ \text{B}\approx 96\ \text{MiB}$$

若 MHA 的 $h_{kv}=8$ 则约 192 MiB；MQA（$h_{kv}=1$）约 24 MiB。**GQA 减少的是 KV 头数 $h_{kv}$**，因此直接线性缩小 KV Cache。

**温度缩放与采样**：给定 logits $z\in\mathbb{R}^V$：

$$p_i(T)=\frac{\exp(z_i/T)}{\sum_j\exp(z_j/T)}$$

$T\to 0$ 时概率集中在 argmax，等价 greedy；$T$ 越大分布越平坦。top-k 保留 $i\in\operatorname{topk}(p,k)$ 后重新归一化；top-p 先按概率降序排列，找到最小集合 $S_p$ 使 $\sum_{i\in S_p}p_i\ge p$，再归一化。注意实际工程中 temperature、top-k、top-p、repetition penalty 的施加顺序会影响结果，应固定实现并记录参数。

**评测的随机性**：同一 prompt 在 `T>0` 下多次采样结果不同；比较模型或做回归测试时要固定 seed 或用 greedy（`T=0`）。做 pass@k 评测时，用 $n$ 次采样中通过数 $c$ 估计：

$$\widehat{\text{pass@}k}=1-\frac{\binom{n-c}{k}}{\binom{n}{k}}$$

而不是简单报“跑一次是否对”。

## 最小代码

下面的采样函数展示了 temperature → top-k → top-p 的核心流程（输入是一个位置的 logits）：

```python
import torch


def sample_next(logits, temperature=1.0, top_k=None, top_p=None):
    probs = (logits / max(temperature, 1e-6)).softmax(dim=-1)

    if top_k is not None and top_k > 0:
        values, indices = probs.topk(min(top_k, probs.numel()))
        filtered = torch.zeros_like(probs)
        filtered[indices] = values
        probs = filtered / filtered.sum()

    if top_p is not None and top_p < 1.0:
        sorted_probs, sorted_idx = probs.sort(descending=True)
        cumulative = sorted_probs.cumsum(dim=-1)
        keep = (cumulative - sorted_probs) < top_p
        mask = torch.zeros_like(probs, dtype=torch.bool)
        mask[sorted_idx[keep]] = True
        probs = probs.masked_fill(~mask, 0.0)
        probs = probs / probs.sum()

    return torch.multinomial(probs, num_samples=1).item()
```

真实推理时把 `logits` 换为模型最后位置输出；KV Cache 缓存的则是每层每个历史位置的 `(K,V)` 张量，形状约为 `(B, h_kv, S, d_h)`。

## 对照实验

1. **KV Cache 计算**：在 `labs/kv-cache-calculator` 固定 `B=1, S=2048, L=24, d_h=128, bytes=2`，分别令 `h_kv=8/4/1` 记录 MHA/GQA/MQA 的缓存大小，并解释比值；再调整序列长度看线性增长。
2. **采样实验**：在 `labs/sampling-playground` 用固定 logits `[2,1,0,-1]`，比较 `T=0.2/0.5/1.5`、`top_k=2`、`top_p=0.9` 下候选数与最高概率；然后用一组 `T=0.8` 多次采样，统计 token 频率是否接近概率。
3. **MiniMind 推理观察**：按仓库 README 用 `eval_llm.py`（如 `--load` 选择权重）加载模型，比较 greedy 与较高温度下同一 prompt 的输出；记录生成长度、重复、跑偏与耗时。不要只凭一次输出评价模型。
4. **推理速度因素**：思考为什么 decode 阶段常受显存带宽限制：每生成一个 token 都要读取权重与 KV Cache，但算术强度低；这也是 PagedAttention、量化、连续批处理与投机解码的动机。

## 面试追问

**追问链 1：为什么 KV Cache 只在推理时使用，训练时不用？**

- 要点：训练时整段序列并行送入模型，所有位置的 K/V 一次算出并只用于当前 step 的反向计算；保存所有层的 K/V 会让显存进一步暴涨，且跨 step 的缓存对反向图没有意义。推理时自回归逐步生成，历史 K/V 不变，缓存后每个历史 token 只算一次。
- 追问：KV Cache 和 GQA 是什么关系？→ GQA 通过共享 KV 头减少 $h_{kv}$，直接压缩每层缓存的 K/V 数量；MQA 更极端只有 1 个 KV 头，MLA 则用低秩 latent 压缩表示。

**追问链 2：prefill 和 decode 的性能瓶颈有什么不同？**

- 要点：prefill 一次并行处理 prompt 的所有 token，矩阵乘大、通常计算受限（compute-bound），决定首 token 延迟 TTFT；decode 每次只生成一个 token，需要反复读取权重和 KV Cache、并行度低，通常显存带宽受限（memory-bound），决定每 token 延迟 TPOT。
- 追问：PagedAttention 优化什么？→ 把 KV Cache 按页管理，减少预分配浪费与碎片，提升批次内显存利用率；连续批处理把不同请求动态拼批以提高吞吐。

**追问链 3：为什么推理服务要限制 top-k/top-p，greedy 不是更稳定吗？**

- 要点：greedy 可能陷入重复、模板化或局部最优；temperature + top-k/top-p 在质量与多样性间平衡；top-k 截掉长尾，top-p 根据累积概率动态选候选数，避免固定 k 在不同分布下的偏差。
- 追问：温度、top-k、top-p 如何影响评测？→ 高随机性增加方差，可能偶发更好或更差；任务评测要报告采样参数、样本数与 pass@k/置信区间，不能用单次输出比较。

## 前沿演进

- **推理引擎**：vLLM 的 PagedAttention + 连续批处理、FlashDecoding、chunked prefill、prefix caching 等系统性优化吞吐与延迟；本地 LM Studio 更偏向易用与单用户低并发。
- **KV Cache 压缩**：GQA/MQA/MLA、KV 量化（INT8/INT4）、跨层/跨 token 共享、驱逐与压缩、prefix cache 复用等，目标都是在长上下文和高并发下降低显存与带宽。
- **加速解码**：投机解码（draft 模型先猜多个 token，再由目标模型并行验证）、多 token 预测（MTP）等用并行计算换串行步数；需保证分布/正确性并验证加速比。
- **推理模型与评测**：长思维链（long CoT）让 decode 占比更高，输出 token 成本上升；评测更强调 pass@k、多次采样、验证器与成本/延迟指标，而不是只看一次 greedy 输出。

## 来源

- GQA：https://arxiv.org/abs/2305.13245
- vLLM / PagedAttention：https://arxiv.org/abs/2309.06180
- MiniMind 主仓（eval/generate 脚本）：https://github.com/jingyaogong/minimind
- DeepSeek-V3 Technical Report：https://arxiv.org/abs/2412.19437
