---
id: arch-01-gqa
slug: arch-01-gqa
track: principle
stage: 2
order: 2
title: "GQA：用更少的 KV 头换更大的吞吐"
summary: "MHA / MQA / GQA / MLA 的取舍：KV Cache 如何成为推理瓶颈。"
objectives:
  - "解释 MHA、MQA、GQA 的区别"
  - "计算 GQA 相对 MHA 的 KV Cache 变化"
  - "说明 GQA 与 MLA/DSA 等前沿架构的关系"
prerequisites: [attn-01-softmax]
est_minutes: 40
difficulty: 4
exam_relevance: 5
tags: [attention, gqa, mqa, mla, kv-cache]
source_urls:
  - "https://arxiv.org/abs/2305.13245"
  - "https://www.minimind.wiki/knowledge_base"
license: MIT
version: 1
---

## 直觉

自回归生成时，每生成一个新 token，都要把它与历史所有 token 的 K、V 做注意力计算。历史 K、V 被缓存下来，称为 KV Cache。随着序列变长、层数变多，KV Cache 会占用大量显存；解码阶段的性能瓶颈往往不是算力，而是显存带宽。

MHA（Multi-Head Attention）给每个 Q 头都配一个独立的 K 头和 V 头，缓存最大。MQA（Multi-Query Attention）让所有 Q 头共享同一组 K/V，缓存最小，但可能损失质量。GQA（Grouped-Query Attention）取中间路线：把 Q 头分组，每组共享一组 K/V。

例如 MiniMind 的 q=8、kv=4：每 2 个 Q 头共享 1 组 K/V，KV Cache 相比 MHA 减半，质量接近 MHA。

## 数学推导

设 Q 头数为 $h_q$，K/V 头数为 $h_{kv}$，每个头的维度为 $d_h$，层数为 $L$，序列长度为 $n$，单个缓存元素字节数为 $b$。

- MHA：$h_{kv} = h_q = h$
- MQA：$h_{kv} = 1$
- GQA：$1 < h_{kv} < h_q$，通常 $h_q \bmod h_{kv} = 0$

KV Cache 大小约：

$$\text{KV bytes} \approx 2 \times L \times h_{kv} \times d_h \times n \times b$$

其中系数 2 表示 K 和 V。GQA 相比 MHA 的缓存比例为：

$$\frac{h_{kv}}{h_q}$$

MiniMind 的 q=8, kv=4 时，比例为 $4/8 = 1/2$。

注意：GQA 不改变 token 间注意力的复杂度，仍是 $O(n^2 d)$；它减少的是 K/V 投影参数以及 KV Cache 的显存和带宽。多头数 $h_q$ 仍决定 query 侧的注意力头数。

## 最小代码

```python
import torch


def repeat_kv(x: torch.Tensor, n_rep: int) -> torch.Tensor:
    """x: [batch, kv_heads, seq, head_dim] -> [batch, kv_heads * n_rep, seq, head_dim]"""
    if n_rep == 1:
        return x
    b, kvh, s, d = x.shape
    x = x[:, :, None, :, :].expand(b, kvh, n_rep, s, d)
    return x.reshape(b, kvh * n_rep, s, d)


# q: [b, 8, s, 64] ; k, v: [b, 4, s, 64]
# n_rep = 8 // 4 = 2
# k_rep = repeat_kv(k, 2)  # -> [b, 8, s, 64]
```

## 对照实验

1. **KV Cache 计算器**：给定 $L=8$、$d_h=64$、$n=2048$、$b=2$（bf16），分别计算 MHA（q=8, kv=8）、GQA（q=8, kv=4）、MQA（q=8, kv=1）的缓存大小。
2. **训练对比**：在 tiny 模型上固定其他配置，切换 `kv_heads=8` 与 `kv_heads=4`，对比 loss 与训练吞吐。
3. **消融**：观察 GQA 中 `repeat_kv` 的实现是否正确——错误地复制张量会导致形状或数值错误，这是常见手写 bug。

## 面试追问

**追问链 1：q=8, kv=4 是怎么确定的？**

- 要点：折中方案；KV Cache 减半、质量损失小；常见选择是 $h_q/2$ 或 $h_q/4$。
- 追问：如果 kv=1 会怎样？→ 就是 MQA，缓存最小但质量风险更大。
- 追问：kv=8 呢？→ 就是 MHA，质量基线但缓存最大。

**追问链 2：GQA 减少了参数量还是计算量？**

- 要点：减少 K/V 投影参数量和 KV Cache；Q 侧计算不变；attention 的 $O(n^2 d)$ 不变。
- 追问：推理时最受益的是什么？→ 解码阶段的显存占用与显存带宽。

**追问链 3：GQA 与 MLA 的区别？**

- 要点：GQA 通过共享 KV 头减少缓存；MLA 把 K/V 压缩为低维 latent 再投影，缓存更小且质量好，但计算强度更高。
- 追问：DSA 是什么？→ DeepSeek Sparse Attention，在 MLA 之上做稀疏选择，减少长上下文计算开销。

## 前沿演进

- **MQA / GQA**：MQA 由 Shazeer（2019）提出，GQA 由 Ainslie 等（2023）提出；GQA 已成为 LLaMA-2/3、Qwen、MiniMind 等模型的常见配置。
- **MLA（Multi-head Latent Attention）**：DeepSeek V2/V3 使用低秩 latent 压缩 K/V，显著减少 KV Cache；在相同缓存大小下质量优于 GQA。
- **DSA（DeepSeek Sparse Attention）**：在 MLA 基础上做稀疏注意力选择，降低长上下文解码成本。
- **SWA（滑动窗口注意力）**：只关注最近窗口，KV Cache 可缩小数倍。
- 2026 旗舰模型的常见组合是 MoE + MLA/DSA + SWA（如 DeepSeek V3.2、GLM-5、腾讯 Hy4 等），但基础取舍仍可用 GQA/MHA/MQA 的框架来理解。

## 来源

- GQA 论文：https://arxiv.org/abs/2305.13245
- minimind.wiki · 知识库：https://www.minimind.wiki/knowledge_base
- DeepSeek V3 → V3.2 技术拆解：https://magazine.sebastianraschka.com/p/technical-deepseek
