---
id: attn-01-softmax
slug: attention-01-softmax
track: tool
stage: 1
order: 1
title: "Softmax 与注意力分数"
summary: "从 logits 到概率分布：温度、数值稳定性和注意力权重的来源。"
objectives:
  - "理解 softmax 如何把任意实数向量变成概率分布"
  - "能推导数值稳定写法，并解释为什么要减去最大值"
  - "能把 softmax 与 Transformer 的注意力权重联系起来"
prerequisites: []
est_minutes: 30
difficulty: 2
exam_relevance: 4
tags: [attention, softmax, temperature]
source_urls:
  - "https://transformers.run/c1/attention/"
  - "https://nlp.seas.harvard.edu/annotated-transformer/"
license: MIT
version: 1
---

## 直觉

Attention 要解决的问题是：给定一个 query，怎样在一堆 key 里找出最相关的那些，并按相关程度对 value 做加权求和？

相似度分数是任意实数——可正可负，也可以很大；但“权重”需要满足两个条件：非负、总和为 1。Softmax 正是完成这个转换的函数：分数越高权重越大，所有指数项共享同一个分母，因此整体仍然归一化。

理解 softmax 是理解注意力机制的第一步：Transformer 里看到的注意力矩阵，每一行都是对“当前 token 对所有 token 的打分”做 softmax 之后的结果。

## 数学推导

给定输入向量 $z = (z_1, \dots, z_n)$，softmax 定义为：

$$\mathrm{softmax}(z)_i = \frac{e^{z_i}}{\sum_{j=1}^{n} e^{z_j}}$$

它有三个关键性质：

1. **非负且和为 1**：$e^{z_i} > 0$，分母等于分子之和，输出是概率分布。
2. **平移不变性**：$\mathrm{softmax}(z + c) = \mathrm{softmax}(z)$。所有分量加同一个常数，分子分母同乘 $e^c$，结果不变。
3. **温度缩放**：$\mathrm{softmax}(z / \tau)$。$\tau \to 0$ 时分布趋向 one-hot；$\tau \to \infty$ 时趋向均匀分布。生成模型中的 temperature 就是这个参数。

**数值稳定**：直接计算 $e^{z_i}$ 可能溢出或下溢。利用平移不变性，取 $c = \max_i z_i$：

$$\mathrm{softmax}(z)_i = \frac{e^{z_i - m}}{\sum_j e^{z_j - m}}, \quad m = \max_i z_i$$

这样最大指数项变为 $e^0 = 1$，不会溢出。

**为什么要除以 $\sqrt{d_k}$**：设 query、key 的每个分量独立、均值 0、方差 1，则点积 $q \cdot k = \sum_{i=1}^{d_k} q_i k_i$ 的方差为 $d_k$。当 $d_k$ 较大时，注意力 logits 尺度很大，softmax 进入饱和区（接近 one-hot），梯度趋近 0。除以 $\sqrt{d_k}$ 后方差回到 1 左右，训练更稳定。

## 最小代码

```python
import torch
import torch.nn.functional as F


def softmax(x: torch.Tensor, dim: int = -1) -> torch.Tensor:
    x = x - x.max(dim=dim, keepdim=True).values
    e = torch.exp(x)
    return e / e.sum(dim=dim, keepdim=True)


def scaled_dot_product_attention(q, k, v, mask=None):
    d_k = q.size(-1)
    scores = q @ k.transpose(-2, -1) / (d_k ** 0.5)
    if mask is not None:
        scores = scores.masked_fill(mask == 0, float("-inf"))
    attn = F.softmax(scores, dim=-1)
    return attn @ v, attn
```

## 对照实验

1. **不减最大值**：令 $z = [1000, 1001, 1002]$，直接计算 `torch.exp(z)` 会得到 `inf`，归一化后出现 `nan`；减去最大值后结果正常。
2. **有无 $\sqrt{d_k}$ 缩放**：构造方差为 1 的随机 $q, k$，分别计算 $d_k = 64$ 与 $d_k = 512$ 时 attention logits 的标准差；不缩放时 logits 标准差约随 $\sqrt{d_k}$ 增长，softmax 更接近 one-hot。
3. **温度实验**：同一组 logits 用 $\tau = 0.5, 1.0, 2.0$ 做 softmax，观察最大概率的变化。
4. 运行 minimind.wiki 的对照实验，观察归一化/缩放缺失时训练是否不稳定。

## 面试追问

**追问链 1：为什么除以 $\sqrt{d_k}$？**

- 要点：假设 $q_i, k_i$ 独立、零均值、单位方差，点积方差为 $d_k$；除以 $\sqrt{d_k}$ 后方差归一。
- 参考答案：避免 logits 过大导致 softmax 饱和，从而使梯度消失、训练变慢。
- 追问：如果 $d_k = 512$ 且不缩放，会发生什么？→ 点积方差约 512，logits 数量级约 20 多，softmax 几乎 one-hot，注意力权重集中，梯度很小。

**追问链 2：softmax 的平移不变性有什么用？**

- 要点：用于数值稳定（减最大值），也可推出温度缩放。
- 追问：生成时 temperature 如何影响输出？→ 低温度更确定，高温度更随机。

**追问链 3：FlashAttention 改变了 softmax 吗？**

- 要点：没有改变数学定义，只改变了计算顺序与显存访问，用 online softmax 分块计算。
- 追问：为什么不把整张注意力矩阵写回显存？→ 显存带宽是瓶颈，分块可减少对 HBM 的读写。

## 前沿演进

- **FlashAttention 系列**：通过分块（tiling）与 online softmax 减少 HBM 读写，数学上等价。
- **稀疏注意力**：DeepSeek DSA、滑动窗口注意力等改变的是打分选择和可见范围，softmax 的归一化本质不变。
- **KV 压缩（MLA）**：用低维 latent 表示 K/V，减少 KV Cache，但 attention 计算仍要计算 $q \cdot k$ 再经过 softmax。
- 面试视角：理解 softmax 的数值稳定性与缩放，是理解 FlashAttention、混合精度训练和生成采样策略的基础。

## 来源

- transformers.run · 注意力机制：https://transformers.run/c1/attention/
- The Annotated Transformer：https://nlp.seas.harvard.edu/annotated-transformer/
- FlashAttention 论文：https://arxiv.org/abs/2205.14135
