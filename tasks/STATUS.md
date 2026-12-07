# 状态存档 — 选中解释插件（V1 期证据）

> 这是"接手/续做"入口。规格以 [SPEC.md](../SPEC.md) 为准，任务与结论见 [todo.md](todo.md)、[V1-conformance.md](V1-conformance.md)。
> 快照时间：2026-11-17（本地 Asia/Shanghai）
>
> **本文件是 V1 收口时的历史证据，不是当前版本状态。** 当前版本以 `package.json` / `README.md` 为准（0.10.1，已发布到 npm）；0.8.0 之后的演进见下方「版本历史」。

## 一眼现状

| 项 | 值 |
|---|---|
| 插件版本（快照时） | **0.7.1**（V1 收口，12/12 判据通过） |
| 当前版本 | **0.10.1**（以 `package.json` / `README.md` 为准，本表其余项仍是 2026-11-17 快照） |
| 工程位置 | 本仓库（克隆到任意目录即可；本机曾在 profile 里以符号链接挂载） |
| 安装状态 | `dsh-selection-explainer` 已装于 profile `desktop`，符号链接指向本目录 |
| profile bundles | `dsh-base`、`dsh-web-app`、`dsh-selection-explainer`、`dsh-context`、`dshmarket`、`dsh-better-sidebar` |
| 运行时副作用 | 每次点击「解释」= 一次真实模型调用；不写会话日志（已实测） |
| 需要刷新 | 改过 `client.js` 后需刷新页面；宿主侧改动需重载插件 |

## 文档索引

| 文件 | 内容 |
|---|---|
| [../SPEC.md](../SPEC.md) | V1 规格（Goal/Tech/Commands/Structure/Style/Testing/Boundaries/Success/Decisions/Deferred） |
| [plan.md](plan.md) | 收口计划（S1–S5、风险、决定） |
| [todo.md](todo.md) | 任务清单（T1–T6 全完成 + 附加审计） |
| [V1-conformance.md](V1-conformance.md) | 12 条判据逐条结论与证据 |
| [../README.md](../README.md) | 用户向说明与限制 |
| [../../design/DESIGN.md](../../design/DESIGN.md) | 设计规格与令牌对照（工作区，不随包） |

## 验证现状

命令在任意目录执行（路径为绝对路径）；沙箱内需 `Start-Process` 重定向，见 SPEC §Commands。

| 检查 | 最近结果（2026-11-17 04:15） | 结果文件 |
|---|---|---|
| 行为回归 14 阶段 | `RENDER OK` | `tests/results/smoke.txt` |
| 规格断言 24 条 | `spec: all checks passed` | `tests/results/spec.txt` |
| Host 逻辑 29 项 | `checks: 29, failed: 0` / `HOST OK` | `tests/results/host.txt` |
| CSS 级联审计 | `CASCADE OK`（0 重复、4 有意覆盖、0 意外） | `tests/results/audit-cascade.txt` |
| 级联审计变异测试 | 旧顺序下 `UNEXPECTED` / `CASCADE FAILED` | `tests/results/audit-cascade-mutant.txt` |
| 主题令牌 | 22 个变量，无缺失 | `tests/results/audit-tokens.txt` |
| 明暗配对 | 0 缺一边、0 字面色值 | `tests/results/verify-themes.txt` |
| 对比度 | 浅色 18.9:1 / 5.8:1；深色 13.3:1 / 9.25:1 | `tests/results/audit-contrast.txt` |
| 零写入实测 | 7 个会话日志、11,723,176 字节前后一致 | `tests/results/zw-save.txt`、`zw-compare.txt`、`baseline.json` |

`tests/results/` 是最近一次运行的原始输出，可直接作为证据；重跑会覆盖。

## 版本历史（行为演进）

| 版本 | 变化 |
|---|---|
| 0.1.0 | 选区「解释」，往会话发一条用户消息（后被否决） |
| 0.2.0 | 改为卡片模式，**会话零写入** |
| 0.3.0 | 跟随选区 / 滚出关闭 / 固定 + 拖动 + 记忆 |
| 0.4.0 | 提问预设（可编辑系统提示） |
| 0.5.0 | 全量对齐 DSH 主题令牌（明暗两套） |
| 0.6.0 | 固定按钮改为图钉图标 |
| 0.7.0 | 宿主不服务的区域（折叠思考、工具代码块）增加独立胶囊 |
| 0.7.1 | 修复图钉固定态不变蓝（CSS 级联顺序），加两条回归断言 |
| 0.8.0 | 卡片 chrome 改版：标题一行 + 全文提示、图钉改字形表示固定态、删除复制、模型沉到脚注 |
| 0.9.0 | 浮层化：模型菜单浮在脚注上方、预设编辑器接管卡片、正文 72px 最小高度 |
| 0.10.0 | 精装改版：实线外框、头部内缩分割线、行内代码与骨架屏、胶囊模型按钮、克制微动效 |
| 0.10.1 | 发布链路改为 tag 触发 + OIDC trusted publishing；npm 包内容收窄并固定公共 registry；无运行时行为变更 |

## 待办 / 后续（V2 起，走 delta spec）

1. 本机偏好（模型覆盖、窗口位置、预设）的"清除入口"——SPEC Open Question 1。
2. 卡片是否需要轻量 Markdown——SPEC Open Question 2。
3. Deferred 清单：多套预设、结果缓存/历史、流式输出、斜 45° 图钉、快捷键/右键入口、更多语言。

按 SPEC §Decisions D1：**任何行为变更先写 delta spec**，不改 V1 基线。

## 恢复步骤

1. 确认插件在装：看 **Plugins** 里 `选中解释 / dsh-selection-explainer` 是否启用；或查 `~/.dsh/profiles/desktop/package.json` 的 `dsh.profile.bundles`。
2. 页面看不到「解释」时：刷新（打包版 `Ctrl+R` 可能无效 → 重启应用）。
3. **重装 DSH 程序会重置 profile**，插件会消失但本目录不受影响；重新安装：
   `plugin_manager install_bundle`，target = `<克隆路径>`。
4. 重跑验证：按 SPEC §Commands 跑 6 个脚本（node 跑 4 个，Electron 跑 3 个审计），比对 `tests/results/` 的末尾标记。

## 环境注意（踩过的坑）

- **沙箱禁止捕获子进程输出**（含 node）：用 `Start-Process -RedirectStandardOutput <file>`，不要用 `|`、`2>&1`、`*>` 接原生程序。
- **Electron 是 GUI 子系统程序**：`& $exe` 不会等待；必须 `Start-Process ... -Wait`。
- **会话日志是多帧 zstd**：`zlib.zstdDecompressSync` 只解第一帧，不能用来数事件；零写入用文件 SHA-256 比对。
- **插件工程在工作区之外**：`tests/zero-write-check.js` 需显式 `--workspace <你的工作区路径>`（否则会按 plugins 目录推断）。
- **Electron 窗口不受 Chrome MCP 控制**：浏览器内视觉/拖拽只能人工验收。
- **CSS 同权重后写覆盖**：`verify-spec` 的级联断言 + `audit-cascade` 白名单是这类的护栏。
