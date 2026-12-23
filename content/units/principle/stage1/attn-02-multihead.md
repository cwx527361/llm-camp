---
id: attn-02-multihead
slug: attn-02-multihead
track: principle
stage: 1
order: 1
title: "多头注意力、因果掩码与缩放"
summary: "把单头注意力扩展为多头并行子空间，用因果掩码避免偷看未来，并算清 shape 与计算量。"
objectives:
  - "能写出多头注意力的公式与张量 shape 变换"
  - "能解释为什么除以 sqrt(d_h)，以及多头为什么不把注意力计算量乘 H 倍"
  - "能构造 causal mask / padding mask，并验证未来 token 不会影响历史输出"
prerequisites: [attn-01-softmax]
est_minutes: 45
difficulty: 3
exam_relevance: 5
tags: [attention, multi-head, causal-mask, qkv]
source_urls:
  - "https://jalammar.github.io/illustrated-transformer/"
  - "https://nlp.seas.harvard.edu/annotated-transformer/"
license: MIT
version: 1
---

## 直觉

单头注意力只计算一种相似度，同一对 token 之间只能表达一种关系；但一句话里既有语法依赖、指代关系，也有局部搭配。**多头注意力** 把维度 $D$ 拆成 $H$ 个 $d_h$ 维子空间，让每个头在自己的子空间里学习一种关注模式，最后拼接再用输出投影 $W_O$ 融合。

Decoder-only LLM 训练时会把整段文本一次送进模型，让每个位置预测下一个 token。如果不加限制，位置 $i$ 在按当前 token 计算时就能看到 $j>i$ 的未来 token，造成“偷看答案”。**因果掩码（causal mask）** 把未来位置的注意力分数设成 $-\infty$，经过 softmax 后权重为 0，保证位置 $i$ 只关注 $0 \dots i$。

注意区分两种“mask”：

- **causal mask**：上三角为 $-\infty$，防止看到未来 token；
- **padding mask**：把补齐到统一长度的 `<PAD>` 位置屏蔽掉，避免真实 token 关注无效位置。

## 数学推导

设输入 $X \in \mathbb{R}^{S \times D}$，$H$ 个头，$d_h = D/H$。先做线性投影得到 $Q,K,V \in \mathbb{R}^{S \times D}$，再拆成 $H$ 个头：$Q_h,K_h,V_h \in \mathbb{R}^{S \times d_h}$。

每个头的缩放点积注意力为：

$$\text{head}_h = \operatorname{softmax}\!\left(\frac{Q_h K_h^\top}{\sqrt{d_h}} + M\right)V_h$$

其中 $M_{ij}=0$（$j \le i$），$M_{ij}=-\infty$（$j>i$）。拼接所有头并投影：

$$\text{MultiHead}(X) = \operatorname{Concat}(\text{head}_1,\dots,\text{head}_H)\,W_O$$

**为什么除以 $\sqrt{d_h}$**：若 $q_i,k_i$ 独立、均值 0、方差 1，则点积 $q\cdot k=\sum_{j=1}^{d_h} q_j k_j$ 的方差为 $d_h$。除以 $\sqrt{d_h}$ 把方差拉回约 1，避免 logits 随维度增大而让 softmax 进入饱和区、梯度变小。

**计算量与参数**：注意力分数矩阵有 $S\times S$ 个元素，每个分数做 $d_h$ 维点积，总分数计算量为 $O(S^2 \cdot H d_h)=O(S^2 D)$。$Q/K/V/O$ 四个投影各 $D\times D$，总投影参数约 $4D^2$（若 GQA 共享 KV 投影，$K,V$ 部分会减少）。

## 最小代码

下面的 PyTorch 代码显式 reshape 多头并构造因果掩码（实际模型常调用融合的 `scaled_dot_product_attention`）：

```python
import torch


def mha(x, wq, wk, wv, wo, heads, causal=True):
    b, s, d = x.shape
    dh = d // heads

    def split(t):
        return t.view(b, s, heads, dh).transpose(1, 2)

    q, k, v = split(x @ wq), split(x @ wk), split(x @ wv)
    scores = q @ k.transpose(-2, -1) / (dh ** 0.5)
    if causal:
        mask = torch.triu(torch.ones(s, s, dtype=torch.bool), diagonal=1)
        scores = scores.masked_fill(mask, float("-inf"))
    weights = scores.softmax(dim=-1)
    out = (weights @ v).transpose(1, 2).contiguous().view(b, s, d) @ wo
    return out, weights
```

关键 shape：`x` 为 `(B,S,D)`，`q/k/v` 为 `(B,H,S,d_h)`，`weights` 为 `(B,H,S,S)`；因果掩码在 `softmax` 前加在 `scores` 上。

## 对照实验

1. **掩码泄漏检查**：固定前 3 个 token 的输入，只修改第 4 个 token 的 embedding。开启 causal mask 时，位置 0–2 的输出应完全不变；去掉 mask 后前 3 个位置的输出会改变——这就是训练/推理不一致的根源。
2. **单头 vs 多头**：用同样总维度 $D=64$，分别设 $H=1$ 和 $H=4$，在简单的“复制前一个 token”任务上训练若干步；比较 loss 和注意力热力图。多头通常能同时捕捉多个位置关系。
3. **不缩放 vs 缩放**：把 $d_h$ 从 8 提高到 128，观察 `scores` 的标准差按 $\sqrt{d_h}$ 增长、softmax 最大权重趋近 1（饱和），梯度变小。
4. **对照 MiniMind**：在 `model_minimind.py` 找到 q/k/v 投影和 `repeat_kv`/`repeat_interleave`（GQA），确认为什么代码里先得到 `(B,S,H,D)` 再转置到 `(B,H,S,D)`。

## 面试追问

**追问链 1：多头注意力是不是把计算量增加了 H 倍？**

- 要点：每个头维度从 $D$ 变成 $d_h=D/H$，分数计算的总量仍是 $O(S^2 D)$，与单头同阶；参数主要由四个 $D\times D$ 投影决定。
- 追问：那头数越多越好吗？→ 头太多每个头维度过小、表达受限，工程上要结合显存与实验选择；GQA/MQA 还改变的是 KV 头数量，不是 Q 头数量。

**追问链 2：为什么要有 causal mask？训练时不是已经有“预测下一个 token”的标签吗？**

- 要点：如果不 mask，位置 $i$ 的表示会依赖 token $i+1$，而标签又正是 $i+1$，模型可直接抄未来信息，loss 虚低、推理时性能崩塌。
- 追问：causal mask 与 padding mask 能同时存在吗？→ 能，通常给 `scores` 加上两者合并的 mask；masked 位置用 `-inf`，softmax 后为 0。

**追问链 3：为什么是除以 $\sqrt{d_h}$ 而不是 $d_h$？**

- 要点：点积方差随 $d_h$ 线性增长，标准差随 $\sqrt{d_h}$ 增长；除以标准差 $\sqrt{d_h}$ 才能把方差归一。
- 追问：如果复习率/温度也缩放 logits，和这里有什么区别？→ softmax 温度是全局缩放 logits 的尺度控制，缩放因子 $\sqrt{d_h}$ 来自方差分析；二者数学形式相似但目的不同。

## 前沿演进

- **FlashAttention**：不改变注意力公式，通过分块与 online softmax 减少 HBM 读写，解决的是 IO/显存瓶颈而不是改变多头定义。
- **GQA / MQA / MLA**：减少或压缩 K/V 头与表示，从而缩小 KV Cache；Q 头仍可保持较多以保留表达能力。
- **稀疏与长上下文**：滑动窗口、DSA、块稀疏注意力等改变可见的 token 集合，从而降低 $O(S^2)$ 或改善带宽；面试时先讲清标准注意力，再说明变体改了哪一环。
- **多头结构优化**：现代 LLM 中一些模型会裁剪/共享部分头或使用 QK-Norm 稳定注意力 logits；研究上还有 head pruning、Mixture-of-Heads 等路线。

## 来源

- The Illustrated Transformer：https://jalammar.github.io/illustrated-transformer/
- The Annotated Transformer：https://nlp.seas.harvard.edu/annotated-transformer/
- Attention Is All You Need：https://arxiv.org/abs/1706.03762
- MiniMind 主仓（Attention 实现）：https://github.com/jingyaogong/minimind
