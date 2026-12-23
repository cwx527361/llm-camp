---
id: m16-frontier-models
module_id: m16-frontier-models
title: "2026 前沿架构地图：MLA、MoE、稀疏注意力与 RLVR"
summary: "把当下热点放回第一性原理：每项技术改的是表示、路由、注意力计算还是优化目标？给出收益、代价与面试表达。"
est_minutes: 35
objectives:
  - "能区分 MLA（KV 压缩）、MoE（稀疏激活）、稀疏/线性注意力（改变计算范围）各自解决的问题"
  - "能解释 MoE 的 top-k 路由、负载均衡难题，以及参数量与计算量解耦的含义"
  - "能把 RLVR/GRPO 与预训练、SFT、DPO 放进同一训练阶段图景"
source_ids: [deepseek-v3, deepseek-v2-mla, deepseek-r1, flash-attention, scaling-laws]
version: 1
---

## 本讲目标

前沿模型不是凭空堆出来的“新模块”，而是在固定算力、显存和带宽约束下做取舍。学完本讲，你应该能把任何新论文拆成四个问题：**它改的是哪一段数据流？代价是什么？在什么条件下失效？怎么评测？**

## 核心概念

**1. MLA：压缩 KV Cache 的表示**

标准 MHA/GQA 每层缓存每个历史 token 的 K/V。**MLA（Multi-head Latent Attention）** 先把 K/V 投影到低秩 latent 向量 $c_t$（维度 $d_c\ll h\cdot d_h$），推理时只缓存 $c_t$ 与解耦的 RoPE key；需要计算注意力时把 latent 上投影回各头。

- 收益：KV Cache 可显著缩小，长上下文/高并发更友好；同时保留较多“头”的表达。
- 代价：上投影计算更复杂、实现与推理 kernel 要求高；缓存公式变为近似 $B\cdot S\cdot L\cdot (d_c + d_{\text{rope}})\cdot\text{bytes}$。
- 与 GQA 的区别：GQA 是**共享 KV 头**，MLA 是**压缩隐表示再投影**；面试时不要把两者都说成“减少头数”。

**2. MoE：参数量与计算量解耦**

Mixture-of-Experts 用多个 FFN 专家替代一个大 FFN，路由器对每个 token 选 top-$k$ 个专家：

$$y=\sum_{i\in\operatorname{TopK}(g(x))}g_i(x)\cdot E_i(x)$$

其中门控 $g(x)=\operatorname{softmax}(xW_r)$。总参数量随专家数增加，但每个 token 只计算 top-k 个专家，因此**单位 token 的 FLOPs 远低于同等参数量的稠密模型**。

- 收益：更多参数/知识容量，较小的激活计算；推理时通常用更多显存装专家。
- 代价：负载不均会导致专家“饿死”或热点排队，需要辅助负载均衡损失/无辅助损失策略；batch 小或专家分布随任务变化时效率与效果都会波动；分布式训练通信复杂。
- 常见误解：MoE 不是“ensemble 推理多个模型”，而是 token 级稀疏激活的路由系统。

**3. 稀疏/线性注意力：改变计算范围或复杂度**

FlashAttention 解决的是 IO 效率，计算仍是完整 $O(S^2)$。稀疏注意力（滑动窗口、块稀疏、DSA 动态选择 token）与线性/状态空间混合架构改变的是可见集合或计算复杂度：

- 收益：长上下文训练/推理更省；可与局部窗口 + 全局 token 混合。
- 代价：可能丢失远距离精确依赖，需要检索/索引器或特殊层；长上下文泛化与评测需要专门验证。
- 判断标准：看它是否仍是 softmax 注意力、分数矩阵是否变稀疏、复杂度如何随 $S$ 增长。

**4. 训练范式：从 RLHF 到 RLVR / Agentic RL**

预训练学 next-token，SFT 学指令格式，DPO 用偏好对离线对齐，GRPO/RLVR 用可验证奖励（答案/单测/工具执行）做在线优化。推理模型（如 DeepSeek-R1）展示了冷启动 SFT + 可验证奖励 RL + 拒绝采样等组合的价值。Agentic RL 把单轮奖励扩展到多轮工具调用与环境反馈，更强调任务完成率、过程可靠性与奖励防投机。

## 动手示例

用 10 行 PyTorch 观察 top-k 路由如何产生稀疏计算（仅演示路由，不含专家实现）：

```python
import torch

# 4 个 token，8 个专家，每个 token 选 top-2
x = torch.randn(4, 16)
router = torch.nn.Linear(16, 8)
weights = router(x).softmax(dim=-1)            # (4, 8)
topk_val, topk_idx = weights.topk(2, dim=-1)   # 选 2 个专家
topk_val = topk_val / topk_val.sum(dim=-1, keepdim=True)
print(topk_idx)
print(topk_val.sum(dim=-1))                    # 每个 token 路由权重和为 1
print("activated experts per token:", topk_idx.shape[1], "of", weights.shape[1])
```

再做一个计算：总专家参数很大，但每个 token 只激活 2 个专家。若每个专家有 $M$ 个参数、共 $E$ 个专家，模型总参数 $\propto E M$，而单 token FFN 计算 $\propto k M$（$k$ 为 top-k）；这就是 MoE 的核心杠杆。

## 如何做架构演进图

把每项技术放进四层框架：

| 层次 | 代表技术 | 改什么 | 核心代价 |
|---|---|---|---|
| 表示/缓存 | GQA、MLA | KV 头共享或 latent 压缩 | 表达/实现复杂度 |
| 计算/路由 | FlashAttention、稀疏注意力、MoE | IO、可见 token 集合、专家激活 | 显存、精度、负载与工程复杂度 |
| 位置/归一化 | RoPE、RMSNorm | 相对位置信号、归一化方式 | 长上下文外推与稳定性 |
| 训练目标 | Next-token、SFT、DPO、GRPO/RLVR | 学什么分布/奖励 | 数据、奖励投机、基础设施 |

回答“2026 年 LLM 有什么新技术”时，不要只报名字：按这张表说“它改哪层、为什么现在需要、代价是什么、怎么验证有效”。

## 常见误区与排查

- **把 MoE 当成更大 dense 模型**：MoE 的总参数与单 token 激活计算不同，显存/吞吐/效果评估必须分别看。
- **把 MLA 与 GQA 混为一谈**：一个是 latent 压缩后投影，一个是 KV 头共享；缓存公式与 kernel 都不同。
- **把 FlashAttention 说成稀疏注意力**：FlashAttention 数学上仍是完整注意力，只是分块减少 HBM 读写；稀疏注意力改变的是参与计算的 token 集合。
- **把 RLVR 等同于“不需要数据”**：可验证奖励仍需要高质量题目、验证器、采样策略与防 reward hacking；奖励设计不好，模型会学会投机。
- **只追新名词不做评测**：任何新技术都需要在同一基准、同计算预算、同评测协议下对比，否则结论不可信。

## 自测与参考答案

**Q1：为什么说 MoE 实现了参数量与计算量解耦？代价是什么？**

参考答案：总参数随专家数增加，但每个 token 仅激活 top-k 个专家，所以单 token FFN FLOPs 主要随 k 与专家大小增长；代价是全部/大量专家仍需显存或分布式存储、路由需要负载均衡、通信与调度复杂，且小 batch 时效率/利用率可能下降。

**Q2：MLA、GQA、FlashAttention 分别优化推理的哪一部分？**

参考答案：GQA 共享 KV 头直接减少 KV Cache 数量；MLA 将 KV 压缩到低秩 latent 并解耦 RoPE key，进一步降低缓存并保留表达能力；FlashAttention 优化注意力计算的显存读写与 IO，不改变数学定义。

**Q3：GRPO 相比 DPO，数据和奖励有什么不同？**

参考答案：DPO 使用离线偏好对 (prompt, chosen, rejected)，用 policy/ref 对数比的隐式奖励训练；GRPO 对同一 prompt 在线采样一组回答，用奖励（可以是规则/单测等可验证结果）计算组内标准化优势，再做带 clip 与 KL 的策略优化。GRPO 更能利用在线探索，但奖励设计与采样成本更高。

## 延伸阅读

- 阅读 DeepSeek-V2/V3 技术报告摘要与架构图，标出 MLA 与 MoE 的位置；再读 DeepSeek-R1 摘要，对比其训练阶段与 DPO 的差别。
- 把你画的架构演进图保存为一页笔记，并用 2 分钟口述给同学/自己听。
