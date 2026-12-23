---
id: m10-pretrain-practice
module_id: m10-pretrain-practice
title: "MiniMind 预训练实战：配置、日志与故障排查"
summary: "把 train_pretrain.py 当作实验工程：先跑 tiny 预设，再围绕 loss、梯度、学习率、采样与可复现记录建立训练直觉。"
est_minutes: 35
objectives:
  - "能列出一次预训练实验必须记录的 config、指标与产物"
  - "能用随机基线、小 batch 过拟合与采样对比判断训练是否健康"
  - "能识别 loss 不降、NaN、过拟合与 MPS/CPU 环境常见问题"
source_ids: [minimind-repo, minimind-notes, nanogpt]
version: 1
---

## 本讲目标

读代码不够，要亲手跑出一段真实 loss 曲线。本讲不要求你一开始就炼大模型，而是用 **tiny 配置** 在 Mac 的 CPU 或 MPS 上跑若干百步，把“配置 → 训练 → 指标 → 采样 → 复盘”走通。MiniMind 仓库提供了预训练脚本、数据预处理脚本和多种尺寸的模型预设；请以仓库 README 和你本地版本的参数名为准，本讲给你的是方法与判据。

## 核心概念

**1. 一次实验的最小记录单元**

至少保存以下内容，否则一周后你无法复现自己：

- `config`：模型维度/层数/头数、tokenizer 与 vocab size、数据文件与 token 数、batch size、梯度累积、学习率与 schedule、优化器、精度、随机种子、设备。
- `metrics.jsonl` 或曲线：step、train loss、验证 loss、learning rate、梯度范数、tokens/s、耗时、内存占用。
- 产物：checkpoint 路径、若干固定 prompt 的采样文本。
- 结论：发生了什么、假设、下一步只改哪一个变量。

**2. 先把小 pipeline 过拟合**

训练代码常见的 bug 包括 labels 不移位、mask 写错、loss 归一化错、embedding 与 lm_head 不一致。最有效的单元测试：取一个极小 batch，关闭 dropout、不换数据，反复训练到 loss 接近 0。如果连几十条样本都记不住，先别调大模型。

**3. 随机基线**

初始化后的语言模型 loss 应接近 $\ln V$（$V$ 为词表大小）。例如 $V=6400$ 时约 8.76。远低于它通常意味着标签泄漏/数据重复；远高于它可能是初始化、padding、词表映射或 logits 数值问题。

**4. 学习率与优化**

小模型预训练建议从 `lr=1e-3` 与 `1e-4` 做对照，观察前 100 步 loss/梯度范数；warmup + cosine 有助于稳定。梯度裁剪（常见 clip=1.0）只限制范数上界，并不能拯救错误的学习率或脏数据。梯度累积 $A$ 会把有效 batch 变为 $B\times A$，显存不变但更新步长效果不同，调整学习率时要把这一点考虑进去。

**5. 采样是用来“看”的，不是唯一指标**

每隔若干步用固定 prompt 和固定 decoding 参数采样，观察模型是否从乱码逐渐出现高频词/标点/重复短语。预训练早期生成质量可能仍很差，不一定代表训练坏了；要结合 loss、过拟合测试与验证集判断。

## 动手示例

以下是最小训练记录器，用来把每一步关键指标写进 JSONL（可直接嵌入你自己的训练循环）：

```python
import json
import time
import torch

def train_steps(model, batch_iter, optimizer, scheduler, steps: int, log_path: str):
    model.train()
    started = time.monotonic()
    tokens_seen = 0
    with open(log_path, "a", encoding="utf-8") as log:
        for step in range(1, steps + 1):
            ids = next(batch_iter)                    # (B, T+1)
            x, y = ids[:, :-1], ids[:, 1:]
            tokens_seen += x.numel()
            logits = model(x)
            loss = torch.nn.functional.cross_entropy(
                logits.reshape(-1, logits.size(-1)), y.reshape(-1)
            )
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            grad_norm = torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            scheduler.step()
            elapsed = max(time.monotonic() - started, 1e-9)
            log.write(json.dumps({
                "step": step,
                "loss": round(loss.item(), 4),
                "lr": scheduler.get_last_lr()[0],
                "grad_norm": round(float(grad_norm), 4),
                "avg_tokens_per_sec": round(tokens_seen / elapsed),
            }) + "\n")
            if step % 50 == 0:
                print(f"step={step} loss={loss.item():.3f} grad={float(grad_norm):.2f}")
```

实战步骤（按你的 MiniMind 版本 README 调整具体命令）：

1. 准备一份小语料，运行预处理/分词脚本，确认 token 文件大小与 vocab size。
2. 选择仓库里最小的预设或自行把 `hidden_size/layers/heads` 调小，先用 CPU 跑 20–50 步确认能 forward/backward。
3. 换 MPS/GPU（若可用）跑 300–1000 步，记录 `metrics.jsonl`、峰值内存与每步耗时。
4. 分别做：`lr=1e-3`、`lr=1e-4`；或者保持 lr 但关闭 cosine；记录两条 loss 曲线。
5. 固定 2 个 prompt 做 greedy 采样，把不同 step 的输出保存下来。

## 故障排查清单

| 现象 | 优先检查 | 快速实验 |
|---|---|---|
| loss 几乎不变 | 优化器是否绑定参数、`zero_grad/backward/step` 是否齐全、输入和 labels 是否错位 | 取一个 batch 反复训练 100 步，能否过拟合到近 0 |
| loss 一开始就异常低 | labels 是否泄漏、数据是否重复、tokenizer 与 vocab 是否一致 | 打印一批 `x/y` 解码后的文本与 id 范围 |
| loss 变 NaN | 学习率过大、精度不稳定、梯度爆炸、除零 | lr 降 10 倍、加梯度裁剪、加日志；Mac 上先用 fp32 |
| loss 降后又升 | 学习率 schedule、数据顺序、过拟合/脏样本 | 看验证 loss 与梯度范数；固定验证集 |
| 生成重复/乱码 | 训练不足、tokenizer 解码错误、采样温度异常 | 用 greedy、固定 prompt；检查 decode 与 EOS |
| 很慢 | batch/seq 太大、CPU 回退、每步打印同步 | 降低规模、测每步 token/s，先跑通再放大 |

**MPS/CPU 注意**：PyTorch 在 Apple Silicon 上可能回退部分算子；先用 fp32 跑通，遇到不支持算子检查 fallback 设置；`num_workers` 在早期设为 0 可减少多进程问题。Mac 统一内存有限时，先估 token + KV Cache + optimizer states 的峰值，再决定模型规模。

## 自测与参考答案

**Q1：为什么建议先做“小 batch 过拟合”测试？**

参考答案：如果模型无法记住几十条样本，说明很可能是实现 bug（mask、损失、参数更新等），而不是数据规模或调参问题。先排除代码错误再谈扩大训练。

**Q2：训练 loss 正常下降，但采样结果没有明显改善，可能有哪些原因？**

参考答案：训练步数/token 数还少；采样温度不合适；模型处于早期只能学到局部统计；验证集或采样分布与训练不符；解码展示有 bug。应同时看验证 loss、不同 prompt 的采样与更长训练。

**Q3：修改梯度累积步数后为什么 loss 曲线会变？**

参考答案：梯度累积 $A$ 增大等效 batch，梯度噪声减小、更新频率降低（在固定样本数下优化器 step 次数减少），并可能改变相对学习率尺度；需要同步调整学习率和总训练步数并重新对照。

## 延伸阅读

- 在 MiniMind 主仓找到预训练入口，读它如何准备数据与保存日志；如果与你的 `train_steps` 不同，把差异记下来。
- 把本讲的日志记录器接到你的循环里，输出一份真实的 `metrics.jsonl` 并画 loss 曲线。
