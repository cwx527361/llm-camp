---
id: train-03-dpo-grpo
slug: train-03-dpo-grpo
track: principle
stage: 3
order: 1
title: "DPO、GRPO 与 RLVR：从偏好对到可验证奖励"
summary: "在 SFT 之后继续对齐：DPO 用偏好对直接优化策略，GRPO 用组内相对优势做 critic-free 强化学习，RLVR 把奖励换成可验证结果。"
objectives:
  - "能写出 DPO 损失，解释 policy 与 reference 对数比及 β 的作用"
  - "能解释 GRPO 的组采样、组内标准化优势与 KL 约束，对比 PPO/RLHF"
  - "能区分 RLHF、RLVR、DPO 的数据来源、奖励信号与适用场景"
prerequisites: [train-02-sft-lora]
est_minutes: 65
difficulty: 5
exam_relevance: 5
tags: [dpo, grpo, rlvr, alignment, preference, minimind]
source_urls:
  - "https://arxiv.org/abs/2305.18290"
  - "https://arxiv.org/abs/2402.03300"
  - "https://arxiv.org/abs/2501.12948"
license: MIT
version: 1
---

## 直觉

SFT 教模型“照着标准答案模仿”，但很多任务没有唯一标准答案，或者我们更希望模型在多个回答中偏向更安全、更准确、更有用的一侧。**对齐（Alignment）** 就是在这个阶段继续塑造模型的行为。

- **RLHF（基于人类反馈的强化学习）**：先训练一个奖励模型，把人类偏好转成标量分数；再用 PPO 这类策略梯度方法优化语言模型，同时用 KL 惩罚防止它偏离原始模型太远。
- **DPO（Direct Preference Optimization）**：不需要在线采样和奖励模型。数据是三元组 `(prompt, chosen, rejected)`，损失直接提高 chosen 相对 rejected 的概率比——而 reference model 提供的对数概率比就是隐式奖励。
- **GRPO（Group Relative Policy Optimization）**：给定同一个 prompt，让当前策略一次采样一组回答，算出每条回答的奖励，再把每条奖励减去组均值、除以组标准差得到优势。它不需要 value/critic 网络，适合数学、代码这类有可验证奖励的任务。
- **RLVR（Reinforcement Learning with Verifiable Rewards）**：奖励不来自人类打分或奖励模型，而来自可自动验证的结果，如答案是否匹配、单测是否通过、格式是否符合规则。DeepSeek-R1 等工作让这条路线成为推理模型的重要训练范式。

直观对比：DPO 看“偏好对比”，GRPO 看“自己采样后谁更好”。两者通常都从 reference model 的 KL 约束出发，避免模型为了刷奖励而崩坏。

## 数学推导

**DPO**：设策略为 $\pi_\theta$，参考模型为 $\pi_{\text{ref}}$，偏好数据为 $(x,y_w,y_l)$（$y_w$ 胜出、$y_l$ 落败）。定义隐式奖励：

$$\hat r_\theta(x,y)=\beta\log\frac{\pi_\theta(y\mid x)}{\pi_{\text{ref}}(y\mid x)}$$

在 KL 正则的 Bradley-Terry 偏好模型下，DPO 损失为：

$$\mathcal{L}_{\text{DPO}}=-\mathbb{E}_{(x,y_w,y_l)}\left[\log\sigma\left(\hat r_\theta(x,y_w)-\hat r_\theta(x,y_l)\right)\right]$$

$\beta$ 控制偏离 reference 的惩罚强度：$\beta$ 越大越保守，越接近 ref；$\beta\to 0$ 时偏好信号变弱。DPO 训练时通常冻结 $\pi_{\text{ref}}$，同时计算 policy 与 ref 的 log-prob。

**GRPO**：对同一 prompt 采样 $G$ 个回答 $\{o_1,\dots,o_G\}$，每个回答得到奖励 $r_i$。组内相对优势：

$$A_i=\frac{r_i-\operatorname{mean}(r_1,\dots,r_G)}{\operatorname{std}(r_1,\dots,r_G)+\epsilon}$$

优势在回答 $i$ 的每个 token 上共享；设 $t$ 位置的概率比为 $\rho_{i,t}=\frac{\pi_\theta(o_{i,t}\mid q,o_{i,<t})}{\pi_{\theta_{\text{old}}}(o_{i,t}\mid q,o_{i,<t})}$，GRPO 目标（最大化）为：

$$\mathbb{E}_{q,\{o_i\}}\left[\frac{1}{G}\sum_{i=1}^{G}\frac{1}{|o_i|}\sum_t \min\!\left(\rho_{i,t}A_i,\operatorname{clip}(\rho_{i,t},1-\epsilon,1+\epsilon)A_i\right)-\beta D_{\mathrm{KL}}(\pi_\theta\Vert\pi_{\text{ref}})\right]$$

相对 PPO，GRPO 用**组内均值/标准差**替代学习到的 value baseline：省掉 critic 网络，但也更依赖组大小 $G$ 与奖励区分度；若一组奖励全相同，优势全为 0，没有学习信号。

## 最小代码

```python
import torch
import torch.nn.functional as F


def dpo_loss(policy_chosen_logps, policy_rejected_logps,
             ref_chosen_logps, ref_rejected_logps, beta=0.1):
    # 每个输入是一批样本的“回答 log 概率之和”，shape: (B,)
    chosen_ratio = policy_chosen_logps - ref_chosen_logps
    rejected_ratio = policy_rejected_logps - ref_rejected_logps
    logits = beta * (chosen_ratio - rejected_ratio)
    return -F.logsigmoid(logits).mean()


def grpo_advantages(rewards, eps=1e-6):
    # 同一 prompt 的 G 个回答奖励，shape: (G,)
    rewards = torch.as_tensor(rewards, dtype=torch.float32)
    return (rewards - rewards.mean()) / (rewards.std(unbiased=False) + eps)
```

DPO 的 log-prob 要在完整回答（含结束符）上求和，并屏蔽 prompt/padding；GRPO 更新时实际还要按 token 构造 ratio、做 clip 与 KL 估计，上面两段只保留核心思想。

## 对照实验

1. **DPO 的 β 对照**：固定同一小批偏好对，比较 `β=0.05/0.1/0.5` 时 chosen 与 rejected 对数比的差值、loss 曲线和与参考模型的距离；β 过小信号弱，过大则更新保守。
2. **GRPO 组奖励分布**：分别设全组全对、全错、2 对 2 错三种奖励，观察 `grpo_advantages`：前两种 std 近 0，优势近 0；只有混合结果才提供有效梯度。这说明训练难度与采样组大小的重要性。
3. **DPO vs SFT**：同一基座上比较只在 chosen 上做 SFT 与在偏好对上做 DPO；DPO 应该相对提高 chosen 而非仅模仿 chosen，关注 win-rate 与输出多样性。
4. **MiniMind 脚本阅读**：打开 `train_dpo.py` 与 `train_grpo.py`，定位：reference 模型在哪里冻结、读取的 log-prob 如何对齐、β/KL 系数、GRPO 的 group size 与奖励函数来源；记录一份配置表。
5. **奖励投机观察**：给 GRPO 设计一个可验证奖励（如答案格式必须包含 `\boxed{...}`），观察模型是否会只学格式不学正确性；讨论加入正确性/长度/KL 多项约束的必要性。

## 面试追问

**追问链 1：DPO 为什么不需要显式奖励模型？**

- 要点：DPO 从带 KL 约束的 RLHF 目标推导出策略的闭式最优解，用 policy 与 ref 的对数比定义隐式奖励，偏好对上的 Bradley-Terry 损失直接优化策略；不需要训练 reward model 或在线 PPO。
- 追问：那 DPO 的代价是什么？→ 依赖离线偏好数据分布，无法像在线 RL 一样主动探索；pair 质量/噪声敏感；仍需要 reference model 占显存；对推理/验证型任务不如可验证奖励直接。

**追问链 2：GRPO 和 PPO 的核心区别是什么？**

- 要点：PPO 需要一个 value/critic 网络估计基线；GRPO 对同一 prompt 采样一组回答，用组内均值作 baseline、组内标准差做尺度归一化，critic-free，显存更省，适合批量采样评估奖励的场景。
- 追问：GRPO 什么时候会失效？→ 组内奖励方差为 0、奖励函数可被 hack、组太小/太大导致偏差或算力浪费、KL 系数不合适导致策略漂移或学不动。

**追问链 3：RLHF、RLVR、DPO 怎么选？**

- 要点：RLHF 适合人类偏好多样、难以规则判定的任务；RLVR 适合数学/代码/工具调用等结果可验证任务，反馈确定且便宜；DPO 适合已有高质量离线偏好对、想低成本对齐且不做在线探索。
- 追问：为什么推理模型常用 RLVR + GRPO？→ 最终答案/单测可自动判定，可大量采样比较组内结果；critic-free 降低显存，能扩展到长思维链训练；但需要防奖励 hacking 与多样性坍缩。

## 前沿演进

- **DPO 家族**：IPO、KTO、ORPO、SimPO 等从不同角度调整偏好目标或去掉 reference；在线迭代 DPO 用当前策略生成新偏好数据，缓解离线分布问题。
- **GRPO 家族与稳定化**：针对长度偏置、优势尺度、off-policy 漂移与 RL collapse，社区提出 Dr. GRPO、DAPO、GSPO 等改进，核心仍是采样、组内比较、可信奖励与 KL/约束控制。
- **RLVR 与推理模型**：DeepSeek-R1 展示了可验证奖励与冷启动 SFT、拒绝采样、多阶段 RL 的组合；后续研究扩展到多模态、代码执行、工具调用与 Agentic RL（多轮环境交互 + 结果奖励）。
- **过程奖励与评测**：只看最终答案可能奖励运气/猜测；过程奖励模型、验证器、去重采样与更难的评测集正在成为新重点；面试时要从“数据→奖励→优化→失效模式”整条链路回答。

## 来源

- Direct Preference Optimization：https://arxiv.org/abs/2305.18290
- DeepSeekMath（GRPO）：https://arxiv.org/abs/2402.03300
- DeepSeek-R1：https://arxiv.org/abs/2501.12948
- MiniMind 主仓（DPO / GRPO 脚本）：https://github.com/jingyaogong/minimind
