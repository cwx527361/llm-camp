---
id: pos-01-rope
slug: pos-01-rope
track: principle
stage: 2
order: 1
title: "RoPE：用旋转把相对位置带进注意力"
summary: "从二维旋转矩阵到复数频率：理解 RoPE 为什么只作用于 Q/K，以及 base 与长上下文的关系。"
objectives:
  - "能写出 RoPE 的二维旋转形式与频率公式"
  - "能推导旋转后内积只依赖相对位置差"
  - "能解释 base、频率维度与长上下文扩展（NTK/YaRN）的动机"
prerequisites: [attn-02-multihead]
est_minutes: 40
difficulty: 4
exam_relevance: 5
tags: [position, rope, rotation, long-context]
source_urls:
  - "https://arxiv.org/abs/2104.09864"
  - "https://github.com/jingyaogong/minimind"
license: MIT
version: 1
---

## 直觉

Transformer 本身对顺序不敏感：如果把同一个句子打乱，只要不带位置信息，自注意力的集合运算结果会变得难以区分语序。位置编码要回答两个问题：**每个 token 在哪里**，以及**它和另一个 token 相距多远**。

绝对位置 embedding 直接“加”到 token 向量上，模型需要自己从中学习相对关系，而且超出训练长度后外推困难。**RoPE（Rotary Position Embedding）** 换了一个思路：不改 token 的内容，而是根据位置 $m$ 把 Query 和 Key 向量在若干二维平面里旋转一个角度。旋转后的 $q_m^\top k_n$ 只依赖位置差 $m-n$，于是注意力自然看到相对位置；同时 RoPE 没有新增参数。

可以把它想成时钟：不同的二维平面有不同的“转速”，低维转得快、高维转得慢；所有平面对应的内积拼起来，就形成多尺度的相对位置信号。RoPE 只作用在 $Q,K$，不作用在 $V$。

## 数学推导

对维度成对的 $(2i, 2i+1)$，定义旋转矩阵：

$$R(\theta)=\begin{pmatrix}\cos\theta & -\sin\theta\\ \sin\theta & \cos\theta\end{pmatrix}$$

位置 $m$ 处的 query 和位置 $n$ 处的 key 分别旋转：

$$q_m' = R(m\theta_i) q_m,\qquad k_n' = R(n\theta_i) k_n$$

其中维频率：

$$\theta_i = \text{base}^{-2i/d},\qquad i=0,1,\dots,d/2-1$$

由于旋转矩阵是正交矩阵，内积只依赖相对位移：

$$(q_m')^\top k_n' = q_m^\top R(m\theta_i)^\top R(n\theta_i) k_n = q_m^\top R((n-m)\theta_i) k_n$$

把每个二维对的贡献相加，就得到只与 $m-n$ 有关的注意力分数。需要注意：**base 越大，低频维度波长越长**，有利于长上下文；但训练时没有见过的距离仍可能外推失败，所以实际长上下文模型常配合位置插值 / NTK-aware / YaRN 等手段缩放频率。

## 最小代码

下面把最后一维成对拆开，对每个 pair 应用旋转（真实实现常预计算 `cos/sin` 缓存以加速）：

```python
import torch


def apply_rope(x: torch.Tensor, positions: torch.Tensor, base: float = 10000.0):
    # x: (..., S, D) with even D; positions: (S,) long
    d = x.shape[-1]
    i = torch.arange(0, d, 2, device=x.device, dtype=torch.float32)
    theta = positions.float()[:, None] * (base ** (-i / d))[None, :]
    cos, sin = theta.cos(), theta.sin()

    x1, x2 = x[..., 0::2], x[..., 1::2]
    out1 = x1 * cos - x2 * sin
    out2 = x1 * sin + x2 * cos
    return torch.stack((out1, out2), dim=-1).flatten(-2)
```

MiniMind 等实现会预计算每个位置的 `freqs_cis`（复数形式 `cos + i sin`），再把 Q/K reshape 后乘以该复数张量；本质就是上面的二维旋转。

## 对照实验

1. **旋转角与相对性**：取一个二维 $q,k$，分别计算 $m=1,n=3$ 与 $m=101,n=103$ 旋转后的内积，应相等；只改变绝对位置而保持 $m-n$ 不变，内积不变。
2. **base 与波长**：`base=10000` 时，最低维频率最高（约 1 弧度/位置），最高维接近 0；将 base 改为 `500000` 后，各维波长整体变长，长距离位置变化更平缓。
3. **不作用 V**：如果把 RoPE 也旋转 V，输出会被位置相关的旋转扭曲，内容语义与位置信号混在一起；对比说明为什么只旋转 Q/K 是设计选择。
4. **MiniMind 源码**：找到 `precompute_freqs_cis` 或频率缓存，核对 `cos/sin` 的表 shape，并观察 RoPE 在 `q`、`k` 上的调用位置。

## 面试追问

**追问链 1：RoPE 为什么只作用于 Q 和 K，不作用于 V？**

- 要点：注意力权重由 $QK^\top$ 决定，位置相对性只需注入点积；V 是内容聚合的载体，若也旋转会让输出混入位置旋转且不再保持内容语义。
- 追问：如果只给 Q 加位置旋转不加 K 会怎样？→ 点积只含单边位置，无法得到对称的相对位置依赖。

**追问链 2：RoPE 相比可学习绝对位置 embedding 和 ALiBi 有什么取舍？**

- 要点：RoPE 无新增参数、点积显式依赖相对位置、工程实现成熟；ALiBi 直接给注意力分数加距离偏置、外推简单；绝对位置 embedding 简单但长上下文外推弱。
- 追问：NoPE 是什么？→ 不放显式位置编码，依靠 causal mask 等结构隐式获得位置信息；某些任务可行但对位置敏感任务要实验验证。

**追问链 3：为什么长上下文模型要改 base 或做 YaRN？**

- 要点：不同维度频率不同，低维部分对长距离变化敏感；把 base 增大或做频率插值能拉伸波长，使模型在更长位置差上保持合理分辨率。
- 追问：位置插值（PI）和 NTK-aware 有什么区别？→ 前者按比例压缩位置索引/频率，后者更关注不同频率维度的非均匀缩放，减少高频信息损失。

## 前沿演进

- **RoPE 变体**：NTK-aware、YaRN、LongRoPE 等通过频率缩放/分段策略扩展上下文长度；工程上常同时配合长文本续训。
- **相对位置家族**：ALiBi、T5 相对位置 bias 等提供不同归纳偏置；NoPE 探索完全移除显式位置编码。
- **与 MLA 解耦**：DeepSeek MLA 将内容 latent 与解耦的 RoPE key 分开缓存，说明位置编码会影响 KV Cache 设计。
- **多模态与长上下文**：图像/音频 token 的位置结构与文本不同，现代模型需要设计分维度/分模态的位置编码，而核心仍是“如何让注意力感知相对距离”。

## 来源

- RoFormer: Enhanced Transformer with Rotary Position Embedding：https://arxiv.org/abs/2104.09864
- MiniMind 主仓（RoPE 实现与配置）：https://github.com/jingyaogong/minimind
- The Annotated Transformer：https://nlp.seas.harvard.edu/annotated-transformer/
