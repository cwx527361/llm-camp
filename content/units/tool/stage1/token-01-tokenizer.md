---
id: token-01-tokenizer
slug: token-01-tokenizer
track: tool
stage: 1
order: 1
title: "Tokenizer：文本怎样变成 token"
summary: "从字符到 BPE 子词：词表、特殊 token、压缩率，以及它如何决定模型输入与 embedding 参数量。"
objectives:
  - "能把一段文本经 tokenizer 编码为 token IDs，再解码回文本"
  - "能解释 BPE 合并规则与词表大小、序列长度之间的权衡"
  - "能估算 embedding 参数量，并说明特殊 token 与 tokenizer 匹配的重要性"
prerequisites: []
est_minutes: 35
difficulty: 2
exam_relevance: 4
tags: [tokenizer, bpe, token, embedding]
source_urls:
  - "https://huggingface.co/docs/tokenizers/index"
  - "https://github.com/jingyaogong/minimind"
license: MIT
version: 1
---

## 直觉

语言模型并不会直接读中文字符或英文单词，它只接受一串整数 ID。Tokenizer 就是文本与 ID 之间的双向翻译器：编码时把字符串切成 token 并映射到词表 ID，解码时把 ID 还原成文本。

如果按“词”切分，会遇到生僻词、拼写变化和不断出现的新词，词表会爆炸且出现大量 `[UNK]`；如果按“字符/字节”切分，词表很小但序列会变得很长，注意力的 $O(n^2)$ 开销和上下文窗口都更吃紧。**BPE（Byte Pair Encoding）** 走中间路线：从字符/字节出发，反复合并语料中最常见的相邻片段，形成高频子词，如 `token`、`ization` 等。

序列两端还需要特殊 token：`BOS/BOE` 表示开头、`EOS` 表示结束、`PAD` 用于补齐 batch，部分模板还有 `system/user/assistant` 等标记。它们和普通词一样拥有自己的 ID，因此 tokenizer 一旦更换，模型权重就不能直接混用。

MiniMind 也是先训练/加载 tokenizer，再把数据编码为 `uint16/uint32` token 文件供训练读取。理解 tokenizer，就理解了训练数据第一步的 shape 与长度上限从哪里来。

## 数学推导

设词表大小为 $V$，隐藏维度为 $d$，则 token embedding 矩阵为 $E \in \mathbb{R}^{V \times d}$，其参数量为：

$$\text{Params}_{\text{embed}} = V \times d$$

例如 $V=6400$、$d=512$ 时，仅输入 embedding 就有 $3{,}276{,}800$ 个参数。词表扩大能缩短序列长度，但也线性增加 embedding 与输出投影的参数和显存。

设原文本长度为 $C$ 个字符，分词后长度为 $T$ 个 token，定义压缩率为：

$$\text{compression} = \frac{C}{T}$$

英文里一个子词 token 常覆盖 3–4 个字符；中文与代码的压缩率更依赖词表与训练语料。序列从 $T$ 变为 $T'$ 后，标准自注意力的分数矩阵大小从 $T^2$ 变为 $T'^2$，所以“多 20% token”可能带来约 44% 的注意力分数计算增长。

BPE 训练可以形式化为：从初始符号序列开始，在每轮统计所有相邻对 $(a,b)$ 的出现次数，选择频次最高的 pair 合并为新符号 $ab$，重复 $M$ 轮（直到达到目标词表大小或没有频次 $>1$ 的 pair）：

$$(a^*, b^*) = \arg\max_{(a,b)} \text{count}(a,b)$$

编码新文本时按合并顺序（rank）依次应用规则：rank 越小越先合并；不同 tokenizer 实现细节（字节回退、前后缀空格、特殊 token）会改变最终 ID 序列。

## 最小代码

下面是一个纯 Python 的教学版 BPE 合并过程，用来观察“最频繁相邻对”怎样形成子词（生产环境使用 Hugging Face `tokenizers` 或字节级 BPE）：

```python
from collections import Counter


def train_bpe(text: str, num_merges: int = 8):
    tokens = list(text)
    merges = []
    for _ in range(num_merges):
        pairs = Counter(zip(tokens, tokens[1:]))
        if not pairs:
            break
        (a, b), count = pairs.most_common(1)[0]
        if count < 2:
            break
        merged, new_tokens, i = a + b, [], 0
        while i < len(tokens):
            if i + 1 < len(tokens) and tokens[i] == a and tokens[i + 1] == b:
                new_tokens.append(merged)
                i += 2
            else:
                new_tokens.append(tokens[i])
                i += 1
        tokens = new_tokens
        merges.append(((a, b), merged, count))
    return tokens, merges


tokens, merges = train_bpe("low lower lowest new newer newest", 6)
print(tokens)
print(merges)
```

实际训练脚本中还要构建词表 `{token: id}`、保存 `merges.txt` 与 `vocab.json`，并处理特殊 token；MiniMind 的脚本会直接把这些产物用于数据编码和推理解码。

## 对照实验

1. **字符级 vs 子词级**：准备同一段 500 字中英混排文本，分别按字符切分和按 BPE tokenizer 编码，记录 token 数、压缩率以及 embedding 参数。字符级序列通常更长，attention 计算量按平方增长。
2. **OOV 对比**：用一个固定小词表的分词器编码新词/生僻字。纯词级方案会产出 `[UNK]`，字节级 BPE 则回退到字节再组合，不丢信息但 token 数会变多。
3. **MiniMind tokenizer 检查**：阅读 MiniMind 的分词训练/加载脚本，打印 `vocab_size` 与特殊 token；编码再解码一句话，确认 `encode` 后长度与 `decode(encode(text))` 是否可逆。
4. **Embedding 参数实验**：固定 $d=512$，比较 $V=32000$ 与 $V=64000$ 的 embedding 参数量差异，并联系小模型为什么常用更小的词表。

## 面试追问

**追问链 1：为什么主流 LLM 用 BPE/子词分词，而不是按字或按词？**

- 要点：按词词表大、OOV 多；按字序列长、注意力与上下文成本高；子词折中并保留可组合性。
- 参考答案：BPE 用合并规则把高频片段变成 token，既控制词表又缩短序列；字节级回退还能覆盖任意字符。
- 追问：词表越大越好吗？→ 不。序列变短但 embedding/输出层参数增加，低频 token 学习不足，还要平衡多语言与代码覆盖。

**追问链 2：为什么换 tokenizer 后不能直接加载别人的模型权重？**

- 要点：词表与 ID 语义一一对应，同一个 ID 在不同 tokenizer 下可能是完全不同的子词。
- 追问：如果只改 special token 呢？→ 模型能加载，但特殊 token 的位置与语义变了，需要重新训练或对齐 embedding 行。

**追问链 3：token 数量如何影响训练与推理成本？**

- 要点：注意力 $O(T^2)$、FFN 与 KV Cache 随 $T$ 线性增长；上下文窗口以 token 计。
- 追问：为什么同一句话中文比英文可能消耗更多 token？→ 分词器训练语料比例、字节/子词切分与语言形态不同；可测压缩率而不是凭感觉估计。

## 前沿演进

- **主流分词器**：byte-level BPE（GPT 系列、MiniMind 等）、SentencePiece/Unigram（多语言）与 tiktoken 类实现；现代模型常采用 100K 级词表服务多语言与代码。
- **词表扩张与迁移**：新语言/领域适配时，常向旧词表追加 token 并初始化新 embedding，再把旧权重迁移过来；需要同步更新 tokenizer 与 embedding 行。
- **无分词器 / 字节级模型**：Byte Latent Transformer 等路线探索直接在字节/动态块上建模，减少固定词表的语言偏置；但目前主流工程仍以 BPE 类子词分词为主，面试中要能说清收益与代价。
- **工程观察**：服务端会统计真实请求的 token 数与压缩率；对中文/Coding/Agent 场景，tokenizer 的差异会直接影响延迟、上下文占用和费用。

## 来源

- Hugging Face Tokenizers 文档：https://huggingface.co/docs/tokenizers/index
- MiniMind 主仓（tokenizer 与数据脚本）：https://github.com/jingyaogong/minimind
- Hugging Face LLM Course：https://huggingface.co/learn/llm-course/zh-CN/chapter1/1
