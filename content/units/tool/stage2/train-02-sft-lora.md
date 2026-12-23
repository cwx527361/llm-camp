---
id: train-02-sft-lora
slug: train-02-sft-lora
track: tool
stage: 2
order: 2
title: "SFT 与 LoRA：让基座模型学会听指令"
summary: "对话模板、assistant-only loss mask、全参 SFT 与 LoRA 低秩适配：理解微调到底在训练哪些 token。"
objectives:
  - "能构造带 loss mask 的对话样本，并解释只训练 assistant token 的原因"
  - "能推导 LoRA 的低秩增量与可训练参数比例，知道 α、r 与合并推理"
  - "能在 MiniMind 的 SFT / LoRA 脚本中定位数据模板、mask 与可训练模块"
prerequisites: [train-01-pretrain]
est_minutes: 65
difficulty: 4
exam_relevance: 5
tags: [sft, lora, chat-template, loss-mask, minimind, fine-tuning]
source_urls:
  - "https://arxiv.org/abs/2106.09685"
  - "https://github.com/jingyaogong/minimind"
  - "https://arxiv.org/abs/2305.14314"
license: MIT
version: 1
---

## 直觉

预训练得到的基座模型会“续写”，但不一定会“听指令”。你问“用一句话解释 RMSNorm”，它可能接着补出更多问题或论文段落。**SFT（Supervised Fine-Tuning，监督指令微调）** 用人工或合成的高质量问答数据，把输入组织成对话模板：

```text
<system>你是一个严谨的助教</system>
<user>用一句话解释 RMSNorm</user>
<assistant>RMSNorm 用均方根替代 LayerNorm 的均值与标准差来缩放输入……<eos>
```

关键细节是 **loss mask**：system 与 user token 只作为条件，不计算预测 loss，只对 assistant 回复（以及结束标记）计算 loss。否则模型会同时学习“如何生成用户 prompt”，既浪费信号又容易破坏对话格式。

全参 SFT 会更新所有参数，效果直接但需要保存完整梯度和优化器状态，显存/内存开销大。**LoRA（Low-Rank Adaptation）** 冻结基座权重 $W_0$，只学习两个小矩阵 $A,B$ 的低秩乘积 $\Delta W = BA$。训练完成后可以把 $\Delta W$ 合并回 $W_0$，推理不增加延迟；也可以保留适配器文件，按需加载与切换。

## 数学推导

**SFT 目标**：设第 $t$ 个位置的标签为 $y_t$，mask 为 $m_t\in\{0,1\}$（仅 assistant token 及其结束符为 1），则：

$$\mathcal{L}_{\text{SFT}}=-\frac{\sum_t m_t \log p_\theta(y_t\mid x_{<t})}{\sum_t m_t}$$

分母通常取有效 token 数或固定 token 数，工程上要统一；padding 位置使用 `ignore_index=-100`。

**LoRA**：原线性层 $h=W_0x$，$W_0\in\mathbb{R}^{d_{\text{out}}\times d_{\text{in}}}$ 冻结；插入低秩适配：

$$h = W_0x + \frac{\alpha}{r} BAx,\qquad A\in\mathbb{R}^{r\times d_{\text{in}}},\ B\in\mathbb{R}^{d_{\text{out}}\times r}$$

可训练参数量为 $r(d_{\text{in}}+d_{\text{out}})$，对比全参 $d_{\text{in}}d_{\text{out}}$。例如 $d=512$、$r=8$ 时单个矩阵为 $8\times(512+512)=8192$ 参数，而全参是 $512^2=262144$，约 3.1%。通常初始化 $A$ 为随机小值、$B=0$，保证训练开始时 $BA=0$，不破坏原始模型输出。

$r$ 控制容量，$\alpha$ 控制缩放（常设 $2r$ 或固定值）；LoRA 通常加在注意力的 $Q,K,V,O$ 与 FFN 的 gate/up/down 线性层上，插入哪些层是效果与开销的关键超参数。

## 最小代码

```python
import torch
import torch.nn as nn
import torch.nn.functional as F


def masked_ce(logits, labels):
    # logits: (B,T,V), labels: (B,T)，非 assistant 位置已设为 -100
    return F.cross_entropy(
        logits.reshape(-1, logits.size(-1)),
        labels.reshape(-1),
        ignore_index=-100,
    )


class LoRALinear(nn.Module):
    def __init__(self, base: nn.Linear, r: int = 8, alpha: int = 16):
        super().__init__()
        self.base = base
        for param in self.base.parameters():
            param.requires_grad_(False)
        self.A = nn.Parameter(torch.randn(r, base.in_features) * 0.01)
        self.B = nn.Parameter(torch.zeros(base.out_features, r))
        self.scale = alpha / r

    def forward(self, x):
        return self.base(x) + self.scale * F.linear(F.linear(x, self.A), self.B)
```

构造样本时，先按 chat template 拼接并编码全部 token，再把 system/user 区间和 padding 位置的 `labels` 置为 `-100`；不要忘记 assistant 回复后的结束 token，否则模型学不会停。

## 对照实验

1. **Mask 对照**：对同一批数据分别训练“全部 token 计 loss”和“仅 assistant loss”，固定数据与步数；观察前者是否更容易复读用户问题、回复不收敛、结束符学不会。
2. **全参 SFT vs LoRA**：固定基座与数据，比较全参 SFT 与 `r=4/8/16` LoRA 的可训练参数、峰值内存、训练耗时与人工评测；不要只报 loss。
3. **合并推理验证**：把 `W_eff = W0 + (alpha/r) * B @ A` 合并后对比合并前后的 logits，应几乎一致；说明 LoRA 部署时可以不增加推理深度。
4. **MiniMind 源码检查**：在 `train_full_sft.py` 与 `train_lora.py` 中找出：对话模板、labels 的 `-100` 构造、冻结参数方式、LoRA 包裹的线性层与保存内容；记录默认 rank/alpha 和你的理解。
5. **遗忘检查**：SFT 前后在同一组基础能力题（非对话格式）上测试，观察是否出现灾难性遗忘；讨论数据混合比例与训练步数。

## 面试追问

**追问链 1：SFT 为什么只对 assistant token 计算 loss？**

- 要点：system/user 是给定条件而不是模型要生成的输出；只学输出分布能专注指令到回复的映射，避免浪费容量去预测用户文本。
- 追问：如果把 prompt 也计入 loss 会有哪些具体问题？→ 模型可能学会续写用户问题、回复格式与终止控制变差、有效监督被 prompt 稀释；评测时看复读与 EOS 率。
- 追问：SFT 样本里 system 或 user 描述重要吗？→ 重要，它们是条件上下文；SFT 更像模仿学习，数据覆盖与模板一致性会决定分布外表现。

**追问链 2：为什么 LoRA 用低秩矩阵就能有效微调？**

- 要点：大模型预训练权重已包含通用表示，下游适配的更新可能集中在低维子空间；冻结 $W_0$ 学 $BA$ 大幅减少可训练参数与优化器状态，降低显存并且易分发。
- 追问：为什么初始化 $B=0$、$A$ 随机？→ 训练起点 $\Delta W=0$，不改变原模型；第一步梯度先更新 $B$，之后 $A$ 也开始获得梯度，过程稳定。
- 追问：推理时 LoRA 会增加延迟吗？→ 可以把适配器合并进 $W_0$ 后与其他权重同等推理；多适配器在线切换时也可用低秩分支计算，但要评估额外开销。

**追问链 3：SFT、预训练与 DPO 的目标有什么不同？**

- 要点：预训练学 next-token 分布；SFT 在高质量 instruction-response 对上做监督模仿；DPO 用 chosen/rejected 偏好对直接优化相对偏好（无需显式 reward model）。
- 追问：SFT 后为什么还需要对齐？→ SFT 只告诉模型“标准答案长什么样”，没有教它比较两个回答好坏、拒绝有害请求或优化可验证目标；但 SFT 是对齐的基础，数据和 mask 质量决定上限。

## 前沿演进

- **数据与训练策略**：高质量、多样化、可验证的指令数据往往比单纯增加参数更有效；SFT 中常混合通用、数学、代码与安全数据，避免遗忘与过拟合。
- **PEFT 家族**：LoRA 仍是主流适配方式，QLoRA 在 4-bit 量化基座上做 LoRA 以省显存；DoRA、RS-LoRA、LoHa 等改进低秩结构；多 LoRA 适配器让一个基座服务多个任务。
- **从 SFT 到偏好/可验证目标**：DPO、ORPO、KTO、GRPO/RLVR 等用于进一步对齐；在推理模型与 Agent 场景，SFT 更像“教会工具调用与格式”，强化学习再优化过程与成功率。
- **模板与 Agent**：现代模型把 tool call、JSON schema、多轮对话与停止条件编进模板；模板/特殊 token 错位会直接导致 SFT 崩坏，是最常见的工程 bug 之一。

## 来源

- LoRA: Low-Rank Adaptation of Large Language Models：https://arxiv.org/abs/2106.09685
- QLoRA: Efficient Finetuning of Quantized LLMs：https://arxiv.org/abs/2305.14314
- MiniMind 主仓（SFT 与 LoRA 脚本）：https://github.com/jingyaogong/minimind
- Hugging Face LLM Course：https://huggingface.co/learn/llm-course/zh-CN/chapter1/1
