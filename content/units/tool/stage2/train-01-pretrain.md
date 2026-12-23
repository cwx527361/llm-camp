---
id: train-01-pretrain
slug: train-01-pretrain
track: tool
stage: 2
order: 1
title: "语言建模预训练：目标、损失与 MiniMind 训练循环"
summary: "把 next-token prediction 写成交叉熵与困惑度，再把数据、优化器、学习率与日志接成可运行的预训练流程。"
objectives:
  - "能推导自回归语言建模目标、labels 移位与交叉熵/困惑度的关系"
  - "能解释 AdamW、学习率调度、梯度裁剪与梯度累积在预训练中的作用"
  - "能读懂 MiniMind 预训练脚本并记录可复现的 config、loss 与采样结果"
prerequisites: [attn-02-multihead, norm-01-rmsnorm, pos-01-rope, arch-01-gqa]
est_minutes: 60
difficulty: 4
exam_relevance: 5
tags: [pretraining, language-model, cross-entropy, perplexity, adamw, minimind, training]
source_urls:
  - "https://github.com/jingyaogong/minimind"
  - "https://www.minimind.wiki/"
  - "https://arxiv.org/abs/2001.08361"
license: MIT
version: 1
---

## 直觉

预训练（Pretrain）是让模型从海量无标注文本中学习“世界如何组织语言”。它不需要人工给每个 token 打标签：给定一段 token 序列，模型在看到前 $t-1$ 个 token 后预测第 $t$ 个 token，**下一个 token 本身就是标签**。

训练时，我们一次性把整段序列输入 Transformer，用因果掩码保证每个位置只看到左侧；输出层为每个位置产生词表大小的 logits，再和右移一位的真实 token 计算交叉熵。因此同一段文本能提供 $T$ 个训练信号，数据利用率很高。推理时却只能逐 token 生成：拿模型刚生成的 token 拼回上下文，再预测下一个。

MiniMind 的预训练链路就是：准备 token 化语料 → 构造定长序列样本 → 前向得到 logits → 计算 next-token loss → 反向传播与优化器更新 → 定期保存 checkpoint 并采样观察。把这条链路跑通，比只背“交叉熵”更接近真正训练。

## 数学推导

设 token 序列为 $x_1,\dots,x_T$。自回归分解为：

$$p_\theta(x_1,\dots,x_T)=\prod_{t=1}^{T}p_\theta(x_t\mid x_{<t})$$

最大化对数似然等价于最小化平均负对数似然（交叉熵）：

$$\mathcal{L}(\theta)=-\frac{1}{T}\sum_{t=1}^{T}\log p_\theta(x_t\mid x_{<t})$$

在每个位置 $t$，模型输出 logits $z_t\in\mathbb{R}^{V}$，$p_\theta(x_t\mid x_{<t})=\operatorname{softmax}(z_t)_{x_t}$。实现时输入 `x = ids[:, :-1]`，标签 `y = ids[:, 1:]`，用 `cross_entropy(logits.reshape(-1,V), y.reshape(-1))` 计算平均 loss（忽略的 padding/无效 token 用 `-100`）。

**困惑度（Perplexity）** 是 loss 的指数形式：

$$\mathrm{PPL}=\exp(\mathcal{L})$$

若模型完全均匀地猜 $V$ 个 token，则 $\mathcal{L}=\ln V$、$\mathrm{PPL}=V$；例如 $V=6400$ 时初始 loss 约 8.76、PPL 约 6400。PPL 越低表示对真实下一个 token 的预测越确定（但不保证生成质量一定更好）。

若每张 microbatch 有 $B$ 条长度为 $T$ 的序列、梯度累积 $A$ 步，则一次参数更新对应的有效 token 数为：

$$N_{\text{update}} = B \cdot T \cdot A$$

学习率常用 warmup + cosine decay：

$$\eta_t=\eta_{\min}+\frac{1}{2}(\eta_{\max}-\eta_{\min})\left(1+\cos\frac{\pi t}{T_{\max}}\right)$$

训练初期步长小，避免随机初始化下的大梯度破坏表示；后期逐步衰减让 loss 收敛。

## 最小代码

下面是最小预训练循环的核心逻辑（省略模型定义与数据加载细节）：

```python
import torch
import torch.nn.functional as F

def lm_loss(logits, targets, ignore_index=-100):
    # logits: (B, T, V), targets: (B, T)
    return F.cross_entropy(
        logits.reshape(-1, logits.size(-1)),
        targets.reshape(-1),
        ignore_index=ignore_index,
    )

# ids: 从 token 文件取出的 batch，形状 (B, T+1)
def make_xy(ids):
    return ids[:, :-1], ids[:, 1:]  # 输入左移一位，标签是真实下一个 token

for step in range(1, total_steps + 1):
    x, y = make_xy(next(batch_iter))
    logits = model(x)
    loss = lm_loss(logits, y)
    optimizer.zero_grad(set_to_none=True)
    loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    optimizer.step()
    scheduler.step()
    if step % 50 == 0:
        print(f"step={step} loss={loss.item():.4f} ppl={loss.exp().item():.1f}")
```

MiniMind 的真实脚本在此基础上加入数据打包、设备选择（macOS 可用 MPS/CPU）、日志、checkpoint 保存与定期采样；阅读时先找到 `make_xy`/标签移位、loss、optimizer 与 `scheduler.step()` 这四处即可。

## 对照实验

1. **随机基线校验**：刚初始化模型在随机 batch 上的 loss 应接近 $\ln V$；明显低于 $\ln V$ 要检查标签是否泄漏，明显高于则检查初始化、词表映射或数据范围。
2. **标签不移位会怎样**：故意令 `y = x` 训练一个小模型，模型会倾向只预测当前位置自身，生成时上下文无法推动下一个 token，loss 可能下降但效果退化——用一次采样验证。
3. **学习率对照**：固定小模型和其它超参，比较 `lr=1e-3` 与 `lr=1e-4`（或关闭 warmup/cosine），观察 100–300 步的 loss 曲线与梯度范数；学习率过大可能震荡/NaN，过小则几乎不降。
4. **MiniMind 预训练实践**：按仓库 README 用 tiny 配置（优先 CPU 或 MPS，内存充足再用更大配置）跑若干百步，保存 config、loss 日志和一次采样。记录每步耗时与峰值显存/内存，形成可复现实验记录。
5. **B（批大小）与梯度累积**：在显存不变时比较 `B=4, A=4` 与 `B=16, A=1` 的梯度噪声和吞吐，理解有效 batch 与优化稳定性的权衡。

## 面试追问

**追问链 1：预训练为什么用 teacher forcing？它的偏差是什么？**

- 要点：训练时把真实前缀作为条件并行计算整段 loss，效率高且信号稳定；但推理时模型吃自己生成的 token，训练/推理分布不一致，暴露偏差（exposure bias）可能让错误累积。
- 追问：怎么缓解？→ 更大更真实的数据、SFT/偏好对齐、scheduled sampling/self-training 等（但各有代价），评测要看长生成而不只看 teacher-forced loss。

**追问链 2：loss 降到很低，生成却很差，可能是哪几类原因？**

- 要点：过拟合/记忆训练集、评测 prompt 分布外、tokenizer 或模板错误、训练推理不一致（mask/位置编码/精度）、只看了 loss 没看生成和评测。
- 追问：如何排查？→ 固定小 batch 过拟合测试、检查 labels 移位与 causal mask、对比 train/val loss、用确定性解码和同一 tokenizer 复现，再逐步加数据/调参。

**追问链 3：为什么用 AdamW + warmup + cosine，而不是固定 SGD 学习率？**

- 要点：Transformer 参数量大、梯度尺度差异大，Adam 的自适应二阶矩使训练更稳；warmup 抑制初期不稳定；cosine 让后期小步收敛；AdamW 把权重衰减从梯度中解耦，正则更可控。
- 追问：梯度裁剪解决什么问题？→ 限制梯度范数上界，防止偶发大梯度导致 loss 爆掉；通常 clip 1.0 左右并监控梯度范数。

**追问链 4：PPL 能直接比较不同模型的文字能力吗？**

- 要点：PPL 依赖 tokenizer/词表与评测语料；词表不同、token 粒度不同不能直接比数值；要在同一 tokenizer、同一验证集、同一计算方式下比较，并同时看下游任务与生成质量。

## 前沿演进

- **数据与训练阶段**：现代 LLM 除 pretrain 外还有 mid-training（长上下文/领域继续预训练）与后训练；数据质量、去重、配比与课程学习往往比单纯堆 token 更关键。
- **Scaling Laws**：Chinchilla 类工作指出计算最优并非只增参数，要平衡参数量与训练 token 数；小模型实验也要记录参数量、token 数与计算预算，避免无效调参。
- **优化器**：AdamW 仍是默认选择；Muon、二阶/低精度优化器等在研究前沿；MoE、长上下文与多模态预训练都建立在同一 next-token 目标之上，但数据与并行策略更复杂。
- **工程落地**：现代训练依赖混合精度（bf16/fp16）、梯度累积、分布式并行与数据并行；Mac 本地小模型要关注 MPS 算子覆盖、fp32 稳定性与统一内存占用。

## 来源

- MiniMind 主仓（预处理、模型与 train_pretrain.py）：https://github.com/jingyaogong/minimind
- MiniMind Wiki：https://www.minimind.wiki/
- Scaling Laws for Neural Language Models：https://arxiv.org/abs/2001.08361
- Hugging Face LLM Course：https://huggingface.co/learn/llm-course/zh-CN/chapter1/1
