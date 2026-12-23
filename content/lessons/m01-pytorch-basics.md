---
id: m01-pytorch-basics
module_id: m01-pytorch-basics
title: "PyTorch 最小训练循环：从张量到 optimizer.step"
summary: "不依赖任何高层 Trainer：用一个线性回归例子把张量形状、前向、loss、反向传播、梯度清零和参数更新串成最小闭环。"
est_minutes: 25
objectives:
  - "能解释张量 shape、nn.Module 参数与 forward 的关系"
  - "能独立写出 forward → loss → zero_grad → backward → step 循环"
  - "能把同一个骨架迁移到语言模型 logits 与 cross_entropy"
source_ids: [pytorch-tutorials, zero-to-hero]
version: 1
---

## 本讲目标

后面所有 Transformer、MiniMind 预训练与 LoRA 代码，都是同一个训练循环的变体。本讲先不碰注意力，只把下面这条链路跑通并解释清楚：

**数据张量 → 模型前向输出 → 损失函数 → 反向传播得到梯度 → 优化器更新参数 → 清零梯度 → 下一步**。

学完后你应该能从一个 loss 不降的脚本里，逐行判断问题出在数据、形状、梯度还是优化器。

## 核心概念

1. **张量 shape 是契约**：`nn.Linear(in_features, out_features)` 接收最后一维为 `in_features` 的张量，输出最后一维为 `out_features`。例如输入 `(B, T, D)`，经过 `Linear(D, V)` 后变成 `(B, T, V)`——这就是语言模型输出 logits 的形状。
2. **`nn.Module` 持有参数**：`model.parameters()` 返回所有可训练张量；优化器必须绑定这些参数，否则 `step()` 不会改变模型。
3. **前向计算计算图**：PyTorch 默认记录反向所需操作；`loss.backward()` 反向遍历计算图，把梯度累加到每个参数的 `.grad` 上。
4. **梯度清零不能忘**：PyTorch 的梯度是累加的；每个训练 step 通常先 `optimizer.zero_grad(set_to_none=True)`（或等价写法），否则梯度会跨 batch 越积越大。
5. **`optimizer.step()` 才更新参数**：`backward()` 只算梯度，`step()` 才按优化器规则修改权重。
6. **train / eval 模式**：Dropout、BatchNorm 在训练与推理时行为不同；推理前调用 `model.eval()`，需要梯度时用 `torch.no_grad()`，训练前调用 `model.train()`。

语言模型里，把上面最小回归的 `MSELoss` 换成 `cross_entropy`，把二维输入换成 `(B, T)` 的 token ID、模型输出 `(B, T, V)`，就是 MiniMind 预训练的核心。

## 动手示例

运行下面代码，观察 loss 下降以及权重逐渐接近真实值 `w=2, b=1`：

```python
import torch
import torch.nn as nn
import torch.nn.functional as F

torch.manual_seed(0)
x = torch.linspace(-1, 1, 64).unsqueeze(1)       # (64, 1)
y = 2 * x + 1 + 0.05 * torch.randn_like(x)        # (64, 1)

model = nn.Linear(1, 1)                            # 输入 1 维，输出 1 维
opt = torch.optim.SGD(model.parameters(), lr=0.05)

for step in range(120):
    pred = model(x)                                # forward: (64, 1)
    loss = F.mse_loss(pred, y)                     # scalar
    opt.zero_grad(set_to_none=True)                # 清零旧梯度
    loss.backward()                                # 反向传播：算 grad
    opt.step()                                     # 更新 w, b
    if step % 30 == 0:
        print(step, round(loss.item(), 4), round(model.weight.item(), 3), round(model.bias.item(), 3))

print("final:", loss.item(), model.weight.item(), model.bias.item())
```

再把它迁移到“字符级语言模型”的接口：假设已有 `model` 和一批 `ids`（形状 `(B, T+1)`）：

```python
x, y = ids[:, :-1], ids[:, 1:]                   # 输入左移，标签右移
logits = model(x)                                 # (B, T, V)
loss = F.cross_entropy(logits.reshape(-1, logits.size(-1)), y.reshape(-1))
loss.backward()
```

对比两段代码：除了数据形状和损失函数，训练脚手架完全一样。

## 常见误区与排查

- **只调用 `loss.backward()` 忘记 `optimizer.step()`**：loss 会变，但权重不变；打印前后权重即可确认。
- **忘记 `zero_grad()`**：梯度不断累积，前几十步可能像在训练，随后 loss 震荡或 NaN。把梯度范数加进日志，能第一时间发现异常增大。
- **在 `no_grad()` 中训练**：梯度不会生成或参数不更新；检查是否误用了 `torch.inference_mode()`。
- **输入形状不对**：`Linear` 报维数错误或把 batch 维误当成特征维；先用 `print(x.shape, pred.shape)` 核对契约。
- **推理时没切 `eval()` 或没关梯度**：Dropout 导致每次输出不同，或显存持续增长；推理块用 `with torch.no_grad(): model.eval()`。
- **MPS/CPU 设备不一致**：`x` 和 `model` 不在同一设备会报错；把数据和模型统一 `.to(device)`。

## 自测与参考答案

**Q1：为什么每个 step 都要 `zero_grad()`？不调用会怎样？**

参考答案：PyTorch 反向传播会把新梯度累加到 `.grad` 上。不清零时，第 t 步的梯度约等于前 t 个 batch 梯度的和，等效学习率不断放大并引入过时梯度，训练会不稳定甚至梯度爆炸。

**Q2：`loss.backward()` 和 `optimizer.step()` 各完成了什么？**

参考答案：`backward()` 沿计算图计算 loss 对每个 `requires_grad` 参数的偏导并存入 `.grad`；`step()` 根据优化器（如 SGD/AdamW）规则用这些梯度更新参数值。只做前者模型不会改变。

**Q3：语言模型预训练中 `x = ids[:, :-1]`、`y = ids[:, 1:]` 的意义是什么？**

参考答案：自回归模型在位置 t 看到前 t 个 token 后预测第 t+1 个真实 token；所以输入序列去掉最后一个 token，标签序列去掉第一个 token，两者逐位置对齐计算 next-token 交叉熵。

## 延伸阅读

- 运行通示例后，把 `nn.Linear` 换成两层 MLP（加一个 `nn.ReLU`），观察表达能力与过拟合。
- 有余力可继续看 PyTorch 官方教程与 Karpathy《Zero to Hero》前两讲，但**先确保本页代码能独立跑通并解释每一行**。
