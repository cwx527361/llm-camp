---
id: m08-block-swiglu
module_id: m08-block-swiglu
title: "Transformer Block 与 SwiGLU：把组件组装成可训练模型"
summary: "从 Pre-RMSNorm、Attention(RoPE, GQA)、残差到 SwiGLU FFN，逐行梳理一个现代 Decoder Block 的数据流、shape 与参数量。"
est_minutes: 30
objectives:
  - "能画出 Pre-RMSNorm Decoder Block 的完整数据流并标注 shape"
  - "能写出 SwiGLU FFN 公式并解释 gate/up/down 三个投影"
  - "能估算单个 Block 与整模型的参数量，并区分残差路径的作用"
source_ids: [annotated-transformer, minimind-repo, minimind-wiki, nanogpt]
version: 1
---

## 本讲目标

学完 Softmax、多头注意力、RMSNorm、RoPE、GQA 后，真正要读懂的代码单位是 **Block**：它把“通信（Attention）”和“加工（FFN）”叠成 $N$ 层，并靠残差连接保持深层可训练。本讲不引入新论文，只把 Block 的骨架逐行落下来；之后看 MiniMind 的 `model_minimind.py`，你会知道每一段在做什么。

## 核心概念

**1. Pre-RMSNorm 残差结构**

现代 Decoder-only LLM 常用：

$$x_{l+1} = x_l + \operatorname{Attn}(\operatorname{RMSNorm}(x_l)),\qquad x_{l+2} = x_{l+1} + \operatorname{FFN}(\operatorname{RMSNorm}(x_{l+1}))$$

归一化放在子层入口（Pre-Norm），残差主路径上不经过归一化，梯度可以沿恒等路径直接回传。RMSNorm 只按均方根缩放、不减均值，比 LayerNorm 少一次均值统计与偏置。

**2. SwiGLU FFN**

传统 Transformer 的 FFN 是 `Linear → ReLU/GELU → Linear`。LLaMA/MiniMind 等现代模型常用 **SwiGLU**：

$$\operatorname{SwiGLU}(x)=W_{\text{down}}\left(\operatorname{SiLU}(W_{\text{gate}}x)\odot W_{\text{up}}x\right)$$

其中 $\operatorname{SiLU}(z)=z\cdot\sigma(z)$，$\odot$ 是逐元素乘。它有三个线性投影：`gate`、`up`、`down`。如果隐藏维度为 $D$、FFN 中间维度为 $D_{ff}$，则参数量约 $3 D D_{ff}$；为了与标准 4D FFN 参数接近，现代模型常把 $D_{ff}$ 取约 $\frac{8}{3}D$ 再对齐到便于硬件的倍数。面试时要说清：**SwiGLU 多了一个门控投影，但常通过缩小中间维度控制总参数量**。

**3. 因果 Mask 与残差形状**

Block 不改变 shape：输入 `(B, S, D)`，输出仍是 `(B, S, D)`，因此可以堆叠任意层。Attention 中 Q/K/V 在头维度拆分，最后经 `W_O` 回到 `D`；FFN 在 `D_ff` 中扩张再压回 `D`。位置编码 RoPE 已作用在 Q/K 上，Layer 输出本身不需要再加位置向量。

## 动手示例

下面的最小 PyTorch 结构把 Block 拼出来（为了专注结构，忽略 dropout、bias 等细节）：

```python
import torch
import torch.nn as nn
import torch.nn.functional as F


class SwiGLU(nn.Module):
    def __init__(self, d_model: int, d_ff: int):
        super().__init__()
        self.gate = nn.Linear(d_model, d_ff, bias=False)
        self.up = nn.Linear(d_model, d_ff, bias=False)
        self.down = nn.Linear(d_ff, d_model, bias=False)

    def forward(self, x):
        return self.down(F.silu(self.gate(x)) * self.up(x))


class Block(nn.Module):
    def __init__(self, d_model: int, n_heads: int, d_ff: int):
        super().__init__()
        self.norm1 = nn.RMSNorm(d_model)
        self.attn = nn.MultiheadAttention(d_model, n_heads, batch_first=True)
        self.norm2 = nn.RMSNorm(d_model)
        self.ffn = SwiGLU(d_model, d_ff)

    def forward(self, x, attn_mask):
        h = self.norm1(x)
        a, _ = self.attn(h, h, h, attn_mask=attn_mask, need_weights=False)
        x = x + a
        x = x + self.ffn(self.norm2(x))
        return x


x = torch.randn(2, 8, 64)                     # (B,S,D)
mask = torch.triu(torch.ones(8, 8, dtype=torch.bool), diagonal=1)
block = Block(d_model=64, n_heads=4, d_ff=128)
print(block(x, mask).shape)                    # 仍是 (2, 8, 64)
```

注意：`nn.RMSNorm` 与真实模型实现细节可能不同；MiniMind 会自己实现带 `eps` 的 RMSNorm、RoPE 和 GQA，读源码时逐一对照本讲的四个部件即可。

## 形状追踪与参数估算

设 $B=2, S=8, D=64, H=4, d_h=16, D_{ff}=128$：

- 输入 `x`: `(2, 8, 64)`
- RMSNorm 输出不变；Q/K/V 投影后按头 reshape 为 `(B, H, S, d_h) = (2, 4, 8, 16)`
- 因果掩码将上三角分数设为 $-\infty$，softmax 后未来权重为 0
- 输出投影回到 `(2, 8, 64)`，与输入残差相加
- FFN 升维到 `(2, 8, 128)`，SiLU 门控后逐元素乘，再压回 `(2, 8, 64)`

参数估算（不含偏置）：Q/K/V/O 约 $4D^2$，SwiGLU 三个矩阵约 $3D D_{ff}$，RMSNorm 约 $2D$。当 $D=64,D_{ff}=128$ 时约为 $4\cdot4096+3\cdot8192+128\approx41{,}088$。整模型参数则主要随 $N$ 层线性增长，embedding/lm_head 为 $V\times D$ 级别。

## 常见误区与排查

- **把 RMSNorm 放到残差相加之后**：那是 Post-LN 变体，和主流 Pre-Norm 的训练稳定性不同；先确认 `norm1(x)` 后再进入注意力，残差加法保留原 `x`。
- **FFN 忘记门控**：SwiGLU 需要 `SiLU(gate(x)) * up(x)`，不是普通两层 MLP；少一个投影会同时改变参数量与表达能力。
- **注意力输出没回到 D 维**：多头输出要拼接并做输出投影；如果直接拿 `(B,H,S,d_h)` 去加残差，形状会不匹配。
- **忘记 causal mask**：训练会偷看未来且推理崩坏；用小测试验证改变未来 token 不应改变前面位置的输出。
- **只背公式不理解参数量**：面试常追问“为什么 SwiGLU 三个矩阵参数还能和 4D FFN 相当？”——答出缩小中间维度的工程折中。

## 自测与参考答案

**Q1：Pre-RMSNorm Block 的残差主路径上经过了哪些变换？**

参考答案：主路径只做恒等相加：`x + Attn(RMSNorm(x))` 与 `x + FFN(RMSNorm(x))`。Attention/FFN 的输入经过 RMSNorm，但残差主路径不加归一化，这有利于梯度回传与深层训练。

**Q2：写出 SwiGLU 公式并说明三个线性层各自作用。**

参考答案：$\text{SwiGLU}(x)=W_{\text{down}}(\operatorname{SiLU}(W_{\text{gate}}x)\odot W_{\text{up}}x)$。`gate` 产生门控信号经 SiLU 激活，`up` 提供值路径，两者逐元素相乘后由 `down` 投影回模型维度。

**Q3：一个 `D=512, d_ff=1365`（约 8/3 D 对齐）的 Block 的 FFN 参数量如何估算？**

参考答案：忽略偏置约 $3 \cdot D \cdot d_{ff} = 3 \times 512 \times 1365 \approx 2.1\text{M}$；若不缩小中间维度直接用 $d_{ff}=2048$，三个矩阵会约 3.1M，比标准 4D MLP 的 2×512×2048≈2.1M 更大。因此 SwiGLU 通常配合较小的中间维度。

## 延伸阅读

- 打开 MiniMind `model_minimind.py`，找到 Pre-RMSNorm 顺序、SwiGLU 三个投影和残差相加位置，与上面伪代码逐行对照。
- 修改 `Block` 的 `d_ff` 并打印 `sum(p.numel() for p in block.parameters())`，验证你对参数量的估算。
