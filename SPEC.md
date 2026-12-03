# Spec: 选中解释插件 — V1

Status: V1 基线（0.7.1），已批准。测试脚本收进插件包（见 Decisions）。

## Objective

在 DeepSeek Harness 的对话里选中一段文本后，**不离开当前会话、不产生任何新消息**，直接得到一段结合上下文的解释。

- 用户：读中文回复时遇到陌生英文术语/缩写/命令/错误码的 DSH 用户。
- 痛点：术语需要另开对话查询；或把问题发进当前会话，污染对话。
- 成功：选中即解释、解释完即走；需要对照时可以把窗口固定住；可以自己改「怎么问」和「用哪个模型」。

假设（如不成立请纠正）：

1. 目标是固化 **0.7.0 的既有行为**为 V1 基线，不写未来功能规划。
2. 运行环境是 **DSH Desktop、profile=desktop、单用户本机**，不涉及远程/多租户。
3. 规格读者是维护者与后续评审者；终端用户文档仍是 `README.md`。
4. 验收以包内 `tests/` 脚本为准，不引入新的测试框架。
5. 验证脚本收进插件包；`design/`（设计稿与令牌快照）仍是工作区资产，不随包分发。

## Tech Stack

| 层 | 技术 |
|---|---|
| 插件形态 | DSH bundle：`dsh.bundle.patch` + `dsh.client`（`platform: web`、`immediately: true`） |
| Host | 纯 ESM（Node ≥ 20），Cordis 服务：`connection`、`llm` |
| Client | 浏览器模块 `window.__ModuleLoader__.load({ id, factory })`；React 18 来自模块表（`require('react')`、`require('react-dom')`） |
| 构建 | 无。两个文件即产物，不需要打包步骤 |
| 依赖 | 无第三方依赖；不 import 任何 `@deepseek-ai/*` 内部包 |
| 目标版本 | DSH 0.2.2-rc.3 |

## Commands

命令可在任意目录执行（把 `$repo` 换成你的克隆路径）。

- 示例用 `Start-Process -RedirectStandardOutput` 把输出存到 `tests/results/` 便于对照；直接 `node <script>` 也可以。
- 纯 Node 脚本用 `node`；要读 `app.asar` 的审计用 Electron 可执行文件（GUI 子系统程序，需 `-Wait`）。

```powershell
$repo    = 'D:\path\to\dsh-selection-explainer'   # 换成你的克隆路径
$node    = (Get-Command node).Source               # Node >= 20
$exe     = 'C:\Program Files\DeepSeek Harness\DeepSeek Harness.exe'   # 换成你的安装路径
$results = "$repo\tests\results"
New-Item -ItemType Directory -Path $results -Force | Out-Null
$env:ELECTRON_RUN_AS_NODE = '1'

# 语法检查（两半都要过，期望 exit=0）
foreach ($name in @('index', 'client')) {
  Start-Process -FilePath $exe -ArgumentList @('--check', "$repo\$name.js") -Wait -NoNewWindow `
    -RedirectStandardOutput "$results\check-$name.txt" -RedirectStandardError "$results\check-$name.err.txt"
}

# 行为回归 14 项 / 规格断言 24 条 / Host 逻辑 29 项（只读工作区文件）
Start-Process -FilePath $node -ArgumentList @("$repo\tests\smoke-render.js", "$repo\client.js") -Wait -NoNewWindow `
  -RedirectStandardOutput "$results\smoke.txt" -RedirectStandardError "$results\smoke.err.txt"
Start-Process -FilePath $node -ArgumentList @("$repo\tests\verify-spec.js", "$repo\client.js") -Wait -NoNewWindow `
  -RedirectStandardOutput "$results\spec.txt" -RedirectStandardError "$results\spec.err.txt"
Start-Process -FilePath $node -ArgumentList @("$repo\tests\audit-cascade.js") -Wait -NoNewWindow `
  -RedirectStandardOutput "$results\audit-cascade.txt" -RedirectStandardError "$results\audit-cascade.err.txt"
Start-Process -FilePath $node -ArgumentList @("$repo\tests\explain-host.js") -Wait -NoNewWindow `
  -RedirectStandardOutput "$results\host.txt" -RedirectStandardError "$results\host.err.txt"
Start-Process -FilePath $node -ArgumentList @("$repo\tests\sidechat-transport.js", "$repo\client.js") -Wait -NoNewWindow `
  -RedirectStandardOutput "$results\sidechat.txt" -RedirectStandardError "$results\sidechat.err.txt"

# 主题审计 / 明暗配对 / 对比度（读 app.asar，需 Electron；audit-contrast 无第二个参数）
foreach ($name in @('audit-tokens', 'verify-themes', 'audit-contrast')) {
  $args = if ($name -eq 'audit-contrast') { @("$repo\tests\$name.js") } else { @("$repo\tests\$name.js", "$repo\client.js") }
  Start-Process -FilePath $exe -ArgumentList $args -Wait -NoNewWindow `
    -RedirectStandardOutput "$results\$name.txt" -RedirectStandardError "$results\$name.err.txt"
}

# 设计稿与渲染脚本属于维护者本地资产，不在本仓库内，故省略。
```

判定：读 `tests/results/*.txt` 里的 `RENDER OK`、`spec: all checks passed`、`HOST OK`、`SIDECHAT OK`、`(none)`（令牌无缺失）、`missing one theme: 0`；需要退出码时给 `Start-Process` 加 `-PassThru` 取 `ExitCode`。

安装/重载不是 shell 命令：用 DSH 的 **Plugins** 页面或 `plugin_manager install_bundle`（target 为插件目录绝对路径），然后**刷新页面**（打包版 `Ctrl+R` 通常无效，重启应用最稳）。重装 DSH 程序会重置 profile，需要重新安装本插件。

## Project Structure

```
selection-explainer/          → 插件包（安装单位）
  package.json                → bundle 清单：dsh.bundle.patch + dsh.client；files 含 tests
  cordis.patch.yml            → 插入插件行 selection-explainer
  index.js                    → Host 半：/api 精确 Fetch 路由 + 一次模型调用
  client.js                   → 浏览器半：选区读取、浮层按钮、卡片、跟随/固定/拖动、模型与预设
  locale/{en,zh}.json         → Plugins 列表里的标题与描述（不是运行时词典）
  icon.svg                    → 插件图标
  README.md                   → 面向用户的使用说明与限制
  SPEC.md                     → 本文件（规格，活文档）
  tasks/                      → 计划、任务、状态与符合性报告（plan / todo / STATUS / V1-conformance）
  tests/                      → 验证脚本（随包分发）
    smoke-render.js           → 14 项行为回归（纯工作区文件，node.exe 可跑）
    verify-spec.js            → 24 条设计规格断言（纯工作区文件，node.exe 可跑）
    audit-cascade.js          → CSS 级联审计：重复声明、同选择器覆盖、跨选择器同权重覆盖（node.exe 可跑）
    verify-themes.js          → 明暗配对 / 字面色值审计（读 app.asar，需 Electron）
    audit-tokens.js           → 主题变量缺失审计（读 app.asar，需 Electron）
    audit-contrast.js         → 明暗对比度报告（读 app.asar，需 Electron）
    explain-host.js           → Host 侧 29 项（错误码/上限/提示词装配，假 ctx，node.exe 可跑）
    zero-write-check.js       → 零写入实测：Session 日志大小 + SHA-256 前后比对
    package.json              → `{"type":"commonjs"}`：包根是 ESM，测试沿用 CJS 脚本
    results/                  → 最近一次运行输出（smoke / spec / host）

docs/preview.png              → README 截图（由设计稿导出）
LICENSE  CHANGELOG.md         → MIT 许可与版本记录
.github/workflows/ci.yml      → CI：Node 20/22 跑 4 个纯 Node 测试
```

## Code Style

纯 ESM、2 空格缩进、单引号、不写分号；导出与非平凡函数写 JSDoc；用户可见文案只出现在词典（Client）或 `SYSTEM`（Host）。

```js
/** JSON response helper. */
function reply(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}
```

约定：

- 函数按意图命名（`readSelection` / `anchorOf` / `ask` / `retry`），不缩写。
- 常量集中定义在文件顶部，带一行注释说明单位/上限。
- Client 不读写 DOM 之外的宿主内部状态；Host 不接触 Session。
- 注释解释"为什么"，不复述代码。

## Testing Strategy

- **无测试框架**。`tests/smoke-render.js` 是确定性脚本：自建最小 hooks 运行时 + 假 DOM + 假 fetch，用 `assert(condition, message)` 断言，失败退出码 1。
- `tests/sidechat-transport.js` 用 `vm.runInThisContext` 逐用例重载 `client.js`，只驱动 slot `inject` 暴露的 `sidebar()` / `carrySelection()` 两个面（不渲染 React），覆盖能力探针四条分支、引用片形状、三级降级、超时与"不触网"。它用 `check(name, condition, detail)` 汇总、失败置 `process.exitCode = 1`——用例是"一组分支"而不是"一条渲染路径"，一条失败不该中断其余分支。
- `tests/explain-host.js` 用 `await import()` 载入 `index.js`，以假 `ctx.connection.fetch` 捕获路由、假 `ctx.llm.stream` 注入流，测试错误码、上限与提示词装配，不改生产代码。
- 每个可观察行为一个阶段；新增行为必须新增阶段，不允许改旧断言来迁就实现。
- 静态审计（`verify-spec` / `audit-cascade` / `audit-tokens` / `verify-themes` / `audit-contrast`）覆盖"看代码看不出来"的约束：令牌缺失、字面色值、明暗配对、规格数值、CSS 级联顺序。
- 完成门槛：上面所有命令 exit=0，且 `application: applied`、`warnings: []`。
- 人工验收：刷新页面后按 Success Criteria 逐条点一遍（浏览器里无法自动化的部分）。

## Boundaries

**Always**

- 会话零写入：不调用 `session.prompt`、不写 `plugin:` 记录、不建子会话。
- 只用主题令牌（`--dsw-*`、`--dsh-scrollbar-*`），禁止任何字面色值。
- Host 路由只注册在 `/api` 共享通道（owner-only），只做"一次模型调用"这一件事。
- 提交前跑 smoke + verify-spec + token 审计 + 明暗配对。
- 用户可见文案走词典（zh/en/ja，英文兜底）。
- 改行为同步更新 README、DESIGN.md、本 SPEC，并 bump 版本号。
- 写 JSON 时不得引入 BOM（用能写无 BOM 的工具）。

**Ask first**

- 改 `/api/selection-explainer/explain` 的请求/响应字段或错误码（不算对外契约，但客户端与 Host 必须同步改）。
- 新增依赖，或调整包结构（`tests/` 之外新增目录、改动分发方式）。
- 改 localStorage 的 key 或结构（会让用户已存偏好失效）。
- 改默认预设文案、默认模型策略、上限常量（1200/4000/700/45s）。
- 改安装方式或 profile patch。

**Never**

- 把凭据、API key、私有 token 写进代码或仓库。
- `require('@deepseek-ai/dsh-client-ui-primitives')` 等 DSH 内部包（按 DSH 插件规范，控件自己实现）。
- 提交带 BOM 的 `package.json`。
- 删除、跳过或弱化现有断言，或为通过测试反转断言。
- 在没有对应 delta spec 的情况下改已上线行为。

## Success Criteria

1. **宿主服务的选区**：在已完成的助手正文或展开的思考正文里选中文字，宿主浮层出现「引用文本」时，其右侧同时出现「解释」，两者同显隐；按钮始终排在「引用文本」之后。
2. **宿主不服务的选区**：在折叠的「思考」摘要行、运行命令/工具代码块里选中文字（两端在同一 `conversation.chat.node` 内），选区下方出现独立的「解释」胶囊，不依赖宿主浮层。
3. **零污染**：点击「解释」只弹卡片；调用前后该 Session 的事件条数与文件大小不变，不出现任何用户消息或助手消息。
4. **跟随**：卡片打开后滚动对话，卡片跟随选区移动；选区完全滚出 `[data-conversation-scroll]` 可视区时卡片自动关闭。
5. **固定**：点图钉后图标变强调色（`state-business-primary`）且加悬停底色，卡片停止跟随、滚出不关闭、点卡片外部不关闭；拖动标题栏可移动且被限制在视口内；刷新页面后仍在记忆位置、保持固定态；Esc 关闭。
6. **内容更新**：固定态下选中新内容再解释，只替换卡片内容，位置不变。
7. **预设**：点「预设」展开编辑器，内容为当前系统提示；「保存并重试」把新提示写入本机并立即重跑当前问题（请求 `system` 为新文本）；「恢复默认」清除本机存储并恢复内置提示；留空保存等同恢复默认。
8. **模型**：标题行显示与会话模型目录同源的模型名；默认「跟随会话模型」；切换只影响解释并持久化，不影响会话本身模型。
9. **只读会话**：`removed` 或不可继续的 subagent 会话不渲染按钮与卡片。
10. **上限**：选中 ≤1200 字符、上下文 ≤4000 字符、system ≤4000 字符、`maxTokens=700`、温度 0.2、超时 45s、答案 ≤4000 字符。
11. **错误路径**：非法 JSON→400 `bad-request`；空选区→400 `empty-selection`；缺 provider/model→400 `model-required`；模型失败→502 `model-failed`；空答案→502 `empty-answer`；卡片内联显示原因并可重试。
12. **主题**：0 处字面色值；所有 `--dsw-*` 变量由安装版主题定义，14 个别名变量在明暗两套各定义一次；`verify-spec` 24 条全过。

## Decisions

| # | 决定 | 影响 |
|---|---|---|
| D1 | 本规格只作 **V1 基线**（0.7.0），后续任何行为变更走 **delta spec** | 新想法一律进 Deferred，不开新章节 |
| D2 | `/api/selection-explainer/explain` 的字段与错误码**不算对外契约** | 可随实现调整；但客户端与 Host 必须同一次改动里同步 |
| D3 | 验证脚本**收进插件包** `tests/`，随包分发 | 包结构、Commands 路径、`files` 字段同步更新 |
| D4 | 「追问」是 **delta spec**（0.8.0），不在本 V1 基线内 | 见 `.scratch/side-chat-quote/spec.md`；本文件的 Success Criteria 1–12 不变，新增行为以 delta 的第 13–19 条为准 |

## Out of Scope (Deferred)

- 多套预设/预设库（当前只有一条可自定义预设）。→ 需要命名、切换与管理 UI。
- 卡片内 Markdown 渲染（当前纯文本 + `pre-wrap`）。→ 需要复用宿主 Markdown Factory 或自带渲染。
- 解释结果缓存与历史（因为零写入，所以无缓存）。→ 需要存储决策与"仍算零污染"的边界定义。
- 流式输出（当前一次性返回）。→ 需要 SSE 通道与卡片增量渲染。
- 斜 45° 推钉图标备选。→ 纯视觉，等审核意见。
- 快捷键与右键菜单入口。→ 需要与宿主快捷键/上下文菜单契约对齐。
- 更多语言（当前 zh/en/ja）。→ 需要翻译与词典键覆盖。

## Open Questions

1. 本机偏好（模型覆盖、窗口位置、预设）是否需要提供"清除本机偏好"的入口（例如卡片里一个重置项）？
2. 卡片纯文本展示是否够用，还是 V2 起需要轻量 Markdown？
