# 004 · Labs — Feature Specification

Status: Draft · Milestone: M2 · Created: 2026-12-22

## 1. 摘要
三类实验室：(A) 浏览器交互可视化；(B) 本地 Python 代码判分；(C) MiniMind 实验
（minimind.wiki）一键运行。

## 2. 目标
- 抽象概念可操作、可验证。
- 代码题像 Deep-ML：写函数 → 跑测试 → 即时反馈。
- minimind.wiki 的 CPU 实验一键跑并留下记录。

## 3. 边界（与 005）
- 004 不训练模型；005 才训练。
- 004 的 code lab 只判单函数；不执行任意脚本。

## 4. 用户故事
- US-A01 我能在浏览器玩 softmax/Temperature 并观察概率变化。
- US-A02 我能看 self-attention 热力图并修改 token / QK。
- US-A03 我能用 RoPE 可视化看不同位置的旋转。
- US-A04 我能用 KV Cache 计算器对比 MHA / GQA / MLA。
- US-A05 我能写 softmax、scaled dot-product attention 等函数并即时判分。
- US-A06 我能看到失败用例的断言信息与分级提示。
- US-A07 我能一键跑 minimind.wiki 实验并看到 stdout 与耗时。
- US-A08 我能看到每个 lab 的通过状态和最近运行记录。

## 5. 功能需求
- FR-A01 Lab 注册表 labs/registry.yaml：
  id, unit_id, type(visual|code|experiment), title, entry, tags, difficulty, est_minutes
- FR-A02 可视化（前端实现）v1 清单：
  1) softmax-temperature   2) attention-heatmap   3) rope-rotation
  4) kv-cache-calculator    5) sampling-playground（top-k/top-p/temperature）
  每个带「试一试」任务（可验证答案）
- FR-A03 代码判分：
  - labs/code/<lab_id>/{starter.py, tests.py, reference.py(不下发前端), meta.yaml}
  - POST /api/labs/{id}/run {code}：子进程执行（timeout 默认 10s）+ pytest；
    返回 {passed, tests[], stdout, stderr, duration_ms}
  - 沙箱：python -I、临时目录、清理环境变量、限制 cwd、超时杀进程
  - 分级提示：GET /api/labs/{id}/hint?level=1..3
  - reference.py 不通过任何 API 暴露
- FR-A04 实验（MiniMind）：
  - labs/experiments/registry.yaml 白名单（id, command, cwd, timeout, source）
  - 上游 minimind-notes 用 git submodule 或 vendor 引入，保留 LICENSE/NOTICE；
    许可不明时只放链接、不打包源码
  - POST /api/experiments/{id}/run → 后台执行 → stdout/stderr/exit_code/duration
  - 终端风格输出；若 stdout 为 JSON 则额外渲染图表
- FR-A05 运行记录：lab_runs(id, lab_id, kind, passed, duration_ms, code_md5, created_at),
  experiment_runs(id, exp_id, exit_code, duration_ms, created_at)
- FR-A06 UI：/labs 列表、/labs/:id、/labs/experiments；Monaco 编辑器；
  Cmd/Ctrl+Enter 运行
- FR-A07 安全：实验命令白名单；禁止把用户输入拼进 shell；subprocess 使用参数数组

## 6. 非功能需求
- NFR-A01 判分超时立即结束且不留子进程。
- NFR-A02 同时只允许 1 个判分/实验子进程（队列）。
- NFR-A03 可视化 60fps（小数据量），无外部依赖。

## 7. 验收标准
- AC-A01 softmax 正确实现 → 全测试通过；错误实现 → 显示失败断言。
- AC-A02 死循环代码 → 10s 超时、状态 timeout、进程清理。
- AC-A03 代码尝试读取 ../../ 敏感路径 → 不可行（cwd 隔离）。
- AC-A04 minimind 实验一键运行 → 返回 stdout/耗时/退出码并入库记录。
- AC-A05 KV Cache 计算器切换 GQA/MHA → 显示结果与公式。
- AC-A06 刷新页面后 lab 通过状态保持。
