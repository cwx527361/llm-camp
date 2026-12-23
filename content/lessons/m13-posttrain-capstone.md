---
id: m13-posttrain-capstone
module_id: m13-posttrain-capstone
title: "后训练小闭环：Pretrain → SFT → 对比评估与复盘"
summary: "把训练脚本变成可展示的项目证据：固定评估协议、保存 base/SFT 对比、分析失败样例，并用一页复盘形成面试故事。"
est_minutes: 35
objectives:
  - "能设计同一组 prompt 下 base 与 SFT 的可复现对比"
  - "能区分训练 loss、人工胜率与格式通过率等不同指标"
  - "能输出包含配置、结果、失败案例与下一步假设的复盘"
source_ids: [minimind-repo, minimind-notes]
version: 1
---

## 本讲目标

面试官通常不满足于“我跑过 SFT”，而会追问：**你改了什么？怎么证明有效？失败在哪里？** 本讲帮你把 Pretrain checkpoint、SFT（或 LoRA）checkpoint 与评估产物组织成一个最小但完整的证据链。

## 核心概念

**1. 先定协议，再看输出**

如果每次 prompt、温度、生成长度都不同，对比没有意义。评估协议至少固定：

- 一组代表性 prompt（覆盖知识问答、格式/指令遵循、简短推理、拒答/边界）；
- chat template 与 special token 完全一致；
- 解码参数：优先 greedy（temperature=0）用于回归，另可加固定 seed 的采样设置；
- 最大生成长度、停止条件与后处理规则；
- 记录模型、checkpoint、数据版本与硬件环境。

**2. 多指标同时看**

- **SFT 训练/验证 loss**：只反映对目标回答的拟合，不直接等于帮助性。
- **格式通过率**：回答是否结构完整、是否按指令格式输出（可用规则自动判定）。
- **人工/LLM 辅助偏好**：同一 prompt 下 base vs SFT 谁更好（盲评、随机左右位置，记录理由）。
- **退化指标**：重复率、拒答率变化、是否遗忘基础能力、长度异常。

**3. 典型现象与解释**

- SFT loss 降低但回答变模板化：可能是数据单一、过拟合或 epoch 过多。
- 回答变长/每条都输出固定结构：训练数据风格与长度偏差；检查数据配比与 EOS 学习。
- 好例子和坏例子交错：不要只挑成功案例，保留至少 2 条失败样例并分析是数据、mask、decoding 还是基座能力问题。

## 动手示例

下面的脚本演示如何记录同一组 prompt 的两个模型输出，并生成人工对比表：

```python
import json

PROMPTS = [
    "用一句话解释 RMSNorm。",
    "把这句话改写得更正式：这个模型跑得挺快。",
    "如果问题是编造的，请直接说明无法确认。",
]

def generate(model, tokenizer, prompt, max_new_tokens=128, temperature=0.0):
    # 伪代码：按你使用的 MiniMind eval 接口替换 generate 实现
    inputs = tokenizer(prompt, return_tensors="pt")
    output = model.generate(**inputs, max_new_tokens=max_new_tokens, do_sample=temperature > 0)
    return tokenizer.decode(output[0], skip_special_tokens=True)

rows = []
for prompt in PROMPTS:
    rows.append({
        "prompt": prompt,
        "base": "<base 模型生成结果>",
        "sft": "<SFT 模型生成结果>",
        "winner": None,      # human / tie
        "reason": "",
        "config": {"decoding": "greedy", "max_new_tokens": 128},
    })

with open("posttrain_compare.jsonl", "w", encoding="utf-8") as f:
    for row in rows:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")
```

把 `<base 模型生成结果>` 与 `<SFT 模型生成结果>` 换成你用同一协议实际跑出的输出，再填写 `winner` 与 `reason`。**不要伪造指标**；样本少时就诚实写“小样本定性观察”。

## 如何写一页复盘

建议固定五段，每段 2–4 句：

1. **目标与基线**：基座是什么？数据规模/来源？为什么做 SFT/LoRA？
2. **改动**：具体改了什么（数据模板、mask、rank、epoch、lr）；列出关键超参和配置路径。
3. **结果**：定量（loss、格式通过率、小样本胜率）与定性（代表样例）。
4. **失败分析**：至少一个失败案例；归因到数据/训练/解码/评测哪一层。
5. **下一步**：只提 1–2 个可验证假设（如“增加多轮对话比例”“降低 epoch 观察过拟合”），说明如何判断是否有效。

## 常见误区与排查

- **训练集上自评**：SFT 数据中的问题拿来测，当然“答得好”；另留未参与训练的 prompt。
- **修改多个变量**：同时换数据、lr 和 rank，无法知道收益来源；一次只动一个变量。
- **忽略 EOS**：若回答停不下来，先查训练样本是否包含结束符与 mask 是否正确，而不是只调 temperature。
- **只报平均分**：给出失败样例与适用边界更有说服力，也更符合工程诚信。

## 自测与参考答案

**Q1：为什么 base 与 SFT 对比时要固定 chat template 与 decoding 参数？**

参考答案：这两种对比想观察的是 SFT 带来的变化；若模板或温度不同，输出差异可能来自 decoding 随机性或格式变化而非训练。固定协议才能把差异归因到模型。

**Q2：SFT 后验 loss 继续下降，但人工评测没有变好，可能原因是什么？**

参考答案：过拟合训练数据分布、数据单一导致模板化、训练数据质量低、评测 prompt 分布不同、loss 只衡量模仿目标答案而不衡量帮助性/事实性。应看验证集、盲评与失败样例，并尝试早停、数据多样化或混入通用数据。

**Q3：复盘里“下一步”为什么只建议提 1–2 个假设？**

参考答案：一次只改变少量变量才能建立因果关系；同时改多个因素即使变好也无法知道原因，且难以复现。小步实验更快得到可信结论。

## 延伸阅读

- 在 MiniMind 主仓分别对齐 `train_full_sft.py` 与 `train_lora.py` 的数据格式与保存产物，确认你能复现本讲的对比表。
- 把 `posttrain_compare.jsonl` 配上你的 config 与 loss 曲线，作为简历/面试中的项目证据。
