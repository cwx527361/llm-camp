---
id: norm-01-rmsnorm
slug: norm-01-rmsnorm
track: principle
stage: 1
order: 2
title: "RMSNorm：为什么可以去掉均值"
summary: "从 LayerNorm 到 RMSNorm：省掉中心化，为什么现代 LLM 仍然稳定。"
objectives:
  - "写出 LayerNorm 与 RMSNorm 的公式并比较"
  - "解释 RMSNorm 为什么可以不减均值"
  - "理解 Pre-Norm 为什么比 Post-Norm 更易训练"
prerequisites: [attn-01-softmax]
est_minutes: 35
difficulty: 3
exam_relevance: 5
tags: [normalization, rmsnorm, layernorm, pre-ln]
source_urls:
  - "https://www.minimind.wiki/knowledge_base"
  - "https://arxiv.org/abs/1910.07467"
license: MIT
version: 1
---

## 直觉

深度网络训练时，每一层的输入分布会随参数更新而漂移；归一化把激活拉回一个稳定尺度，让优化更容易。

LayerNorm 做两件事：**减均值**（中心化）和**除以标准差**（缩放），再加可学习的缩放 $\gamma$ 与偏置 $\beta$。RMSNorm 只保留“缩放”：用均方根 RMS 代替标准差，不减均值、不加偏置。它在 LLaMA、Qwen、MiniMind 等现代 LLM 中成为默认选择。

一个自然的问题是：减均值看起来很重要，为什么可以去掉？实验发现 LayerNorm 的收益主要来自方差缩放，中心化带来的额外收益很小；而去掉均值可以减少一次归约、少两个参数向量，并保持训练稳定。

## 数学推导

LayerNorm 对向量 $x \in \mathbb{R}^d$：

$$\mu = \frac{1}{d}\sum_{i=1}^{d} x_i, \qquad \sigma^2 = \frac{1}{d}\sum_{i=1}^{d}(x_i - \mu)^2$$

$$\mathrm{LayerNorm}(x) = \frac{x - \mu}{\sqrt{\sigma^2 + \epsilon}} \odot \gamma + \beta$$

RMSNorm：

$$\mathrm{RMS}(x) = \sqrt{\frac{1}{d}\sum_{i=1}^{d} x_i^2}$$

$$\mathrm{RMSNorm}(x) = \frac{x}{\sqrt{\mathrm{RMS}(x)^2 + \epsilon}} \odot \gamma$$

差异：
- 少一次求均值与减均值；
- 没有 $\beta$ 偏置（通常只有可学习的 $\gamma$）；
- 对尺度更敏感，但配合合适的初始化与学习率即可稳定训练。

**Pre-Norm vs Post-Norm**：原始 Transformer 是 Post-Norm（先子层、再归一化）。现代 LLM 普遍使用 Pre-Norm：先归一化，再进 Attention/FFN，然后把结果加回残差。Pre-Norm 的残差主路径上没有归一化，梯度可以更直接地回传到底层，深层网络（几十层）更容易训练。

MiniMind 的主线结构是 Decoder-only + Pre-RMSNorm + RoPE + GQA + SwiGLU。

## 最小代码

```python
import torch
import torch.nn as nn


class RMSNorm(nn.Module):
    def __init__(self, dim: int, eps: float = 1e-6):
        super().__init__()
        self.eps = eps
        self.weight = nn.Parameter(torch.ones(dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        rms = x.pow(2).mean(dim=-1, keepdim=True).add(self.eps).sqrt()
        return x / rms * self.weight
```

## 对照实验

1. 把 tiny 模型中的 RMSNorm 换成 LayerNorm，对比同样步数下的 loss 曲线与 tokens/s。
2. 去掉所有归一化，观察梯度是否爆炸 / loss 是否停滞（minimind.wiki 的 `exp1_gradient_vanishing.py` 就在展示归一化缺失导致的训练问题）。
3. 对比 Pre-LN 与 Post-LN：固定 seed 和步数，观察 loss 曲线抖动与是否需要更长 warmup。
4. 统计 RMSNorm 与 LayerNorm 在相同 batch/seq 下的单步耗时，理解省掉一次归约的收益。

## 面试追问

**追问链 1：RMSNorm 为什么可以不减均值？**

- 要点：LayerNorm 的收益主要来自缩放；中心化贡献较小；省计算、省参数；RMS 已足够稳定激活尺度。
- 追问：这是理论推导还是经验结论？→ 主要是实验与工程实践结论，RMSNorm 论文与后续大规模训练都验证了可用性。

**追问链 2：为什么现代 LLM 用 Pre-Norm？**

- 要点：残差路径干净，梯度更易回传；深层训练更稳定，收敛更快。
- 追问：Post-Norm 有什么问题？→ 深层时梯度路径经过归一化，训练更不稳定，对 warmup 更敏感。

**追问链 3：RMSNorm 里 $\epsilon$ 的作用？**

- 要点：防止分母为 0，提升数值稳定性。
- 追问：$\epsilon$ 取多大？→ 常见 1e-5 / 1e-6，过大影响归一化效果，过小可能数值不稳。

## 前沿演进

- RMSNorm 由 Zhang & Sennrich（2019）提出，后被 LLaMA、Qwen、Gemma 等采用，成为 Pre-Norm 架构的标准组件。
- 更近的架构探索把门控与残差连接结合（如 Gated Norm / hyper-connections 类设计），以及序列模型与 Transformer 的混合结构；但 “Pre-RMSNorm + 残差” 仍是最主流的基线。
- 2026 年的旗舰模型（MoE + MLA/DSA + SWA）在归一化上依然以 RMSNorm 为主流。

## 来源

- minimind.wiki · 知识库：https://www.minimind.wiki/knowledge_base
- RMSNorm 论文：https://arxiv.org/abs/1910.07467
- MiniMind：https://github.com/jingyaogong/minimind
