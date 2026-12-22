# 005 · Mac Training Lab — Feature Specification

Status: Draft · Milestone: M2 · Created: 2026-12-22
基线机器：Apple M5 Pro / 64GB 统一内存（ETA 待在真机 benchmark 校准）

## 1. 摘要
在 Apple Silicon 上真实训练小语言模型：Pretrain 与 SFT，真实梯度更新、checkpoint、续训、采样与消融实验；实时指标推送到界面；预设阶梯 micro-1m → minimind-64m（实验性）。

## 2. 目标
- M5 Pro 64GB：micro-1m 冒烟 <1 分钟；tiny-5m 数分钟；small-20m 数十分钟；
  minimind-26m / 64m 可选长时训练（需显式确认）。
- 训练完全本地、可复现（config + seed + metrics.jsonl）。
- 用消融开关理解每个设计选择的影响。
- 与 LM Studio 解耦：不启动 LM Studio 也能训练。

## 3. 非目标
- 不训练 >100M 模型；不做多机多卡/分布式。
- 不做 RLHF/DPO/GRPO（P2 后续 spec）。
- 不保证 MPS 位级确定性（文档写明容差）。
- v1 不支持 MLX 后端（P2 可选）。

## 4. 用户故事
- US-T01 (P0) 我能看到本机能力（M5 Pro / 64GB / MPS）与推荐预设和 ETA。
- US-T02 (P0) 我能一键跑 micro-1m，1 分钟内看到 loss 下降和采样文本。
- US-T03 (P0) 我能用 tiny-5m / small-20m 训练，实时看 loss/LR/tokens/s/内存，并随时停止。
- US-T04 (P0) 我能从 checkpoint 续训，步数与 loss 连续。
- US-T05 (P0) 我能跑 SFT（chat JSONL + loss_mask），看到回复风格变化。
- US-T06 (P0) 我能打开消融开关（RMSNorm↔LayerNorm、RoPE↔learned、GQA↔MHA、Pre↔Post-LN）跑短训练并对比。
- US-T07 (P1) 我能对比多个 run（参数/数据/耗时/最终 loss/采样）。
- US-T08 (P1) 我能上传自己的 txt/jsonl 训练并得到格式校验。
- US-T09 (P1) 我能导出 run 报告（Markdown）。
- US-T10 (P2) 实验性预设 minimind-26m / minimind-64m（对齐 MiniMind 结构）。

## 5. 预设（估算，待校准 → docs/benchmarks.md）
| 预设 | 约参数量 | d / L / H / KV | seq / vocab | 用途 | 预计（M5 Pro 64GB） |
|---|---|---|---|---|---|
| micro-1m | ≈0.7M | 128/2/4/2 | 128/2048 char | 冒烟、单测、消融 | 1M tokens < 30s |
| tiny-5m | ≈4M | 256/4/8/2 | 256/4096 BPE | 快速走通闭环 | 10M tokens 2–6 min |
| small-20m | ≈20M | 512/6/8/2 | 512/6400 BPE | 主训练预设 | 50M tokens 20–45 min |
| minimind-26m | ≈26M | MiniMind2-small 官方配置 | 512/6400 | 与 MiniMind 对齐 | 100M tokens 1.5–3 h |
| minimind-64m（实验） | ≈64M | MiniMind 主线配置 | 512/6400 | 长时训练，需确认 | 100M tokens 4–8 h（不确定） |

## 6. 功能需求
- FR-T01 能力探测 GET /api/system/capabilities：
  chip, memory_gb, mps_available, torch_version, disk_free_gb,
  lmstudio_running(可选), presets[{id, params, eta, recommended}]
- FR-T02 预设注册表 training/presets.py：架构 + 超参 + 内存/时长预估。
- FR-T03 模型 training/model.py：Decoder-only GPT；开关：
  norm: rmsnorm|layernorm；pos: rope|learned；attn: gqa|mha（kv_heads 可配）；
  ffn: swiglu|gelu；norm_pos: pre|post；weight_tying: true|false。
- FR-T04 训练器：
  - stages: pretrain（next-token）/ sft（assistant-only loss_mask）
  - AdamW、cosine+warmup、grad clip、grad accumulation、seed、fp32/fp16
  - 周期性写 metrics、保存 checkpoint（最近 2 个 + 最佳）、周期采样生成
  - resume：恢复 step/optimizer/scheduler/rng
- FR-T05 数据：
  - 内置 demo：自编/CC0 预训练语料（约 5MB）+ SFT demo（500–2000 条）
  - 上传：.txt（预训练）/ chat .jsonl（SFT）；校验大小/格式/编码
  - 预处理：tokenize 为 .bin（uint16 memmap）或 tokenized jsonl；保存 tokenizer.json
- FR-T06 Tokenizer：char（micro）与 bpe-4k（tiny 及以上，tokenizers 训练）；按 run 保存。
- FR-T07 Runner：python -m training.runner --run-id <id>；目录：
  data/runs/<run_id>/{config.json, status.json, metrics.jsonl, samples.jsonl,
  checkpoint_step_N.pt, checkpoint_latest.pt, tokenizer.json}
- FR-T08 进程管理：subprocess；并发上限 1；停止 SIGTERM→3s→SIGKILL；
  启动清理残留 running；最大运行时长默认 8h。
- FR-T09 API：
  GET /api/training/presets
  POST /api/training/runs（preset, stage, dataset, ablation flags, seed, steps, batch）
  GET /api/training/runs?limit=
  GET /api/training/runs/{id}
  GET /api/training/runs/{id}/events（SSE：metrics/sample/status）
  POST /api/training/runs/{id}/stop
  POST /api/training/runs/{id}/resume
  POST /api/training/ablations（同 seed 顺序跑 baseline + variant）
  GET /api/training/runs/{id}/report.md
- FR-T10 UI /labs/training：
  能力卡 / 预设选择(ETA) / 数据选择 / 高级参数 / 消融开关 /
  实时图表(loss,LR,tokens/s,内存) / 采样面板 / 运行列表 / 停止续训 / 对比视图
- FR-T11 消融实验：同 seed/数据/steps 跑 baseline + variant，完成后并排对比。
- FR-T12 可复现：config.json 固化 git sha、torch 版本、设备名；同 config 容差写文档。
- FR-T13 保护：内存不足预估警告；磁盘 <5GB 阻止启动；清理 orphan 进程。
- FR-T14 不依赖 transformers/trl/peft（原生 PyTorch）；torch 走 extras:
  uv sync --extra training（macOS 默认 MPS 版）。

## 7. 非功能需求
- NFR-T01 训练期间 API 响应 < 200ms（子进程隔离）。
- NFR-T02 停止后 3s 内进程退出，无残留。
- NFR-T03 续训 step 精确接续（0 误差）。
- NFR-T04 metrics 行级 flush；status 原子写。
- NFR-T05 训练不写主 SQLite；run 元数据记录 training_runs 表。

## 8. 数据模型（新增）
training_runs(id, preset, stage, status, config_json, seed, started_at, ended_at,
              last_step, last_loss, best_loss, device, git_sha, parent_run_id, error)

## 9. 验收标准
- AC-T01 GET /api/system/capabilities → memory_gb=64，mps_available=true，≥4 预设含 ETA。
- AC-T02 micro-1m + 内置语料启动 → <60s 完成、loss 下降、≥1 条采样、status=completed。
- AC-T03 运行中停止 → 3s 内 status=stopped，已写 metrics 保留。
- AC-T04 有 checkpoint 时 resume → 从 last_step+1 继续，parent_run_id 正确。
- AC-T05 同 config+seed 跑两次 → config 一致，loss 差在文档容差内。
- AC-T06 RoPE→learned 消融 → flag 写入 config，对比页显示两条 loss 曲线。
- AC-T07 SFT → loss_mask 仅覆盖 assistant（单测）；训练后采样与基座可区分。
- AC-T08 LM Studio 关闭 → 训练不受影响。
- AC-T09 非法 jsonl 上传 → 校验失败并给出行号错误。
- AC-T10 磁盘 <5GB → 阻止启动并提示。
