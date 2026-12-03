# Tasks: 选中解释插件 — V1 符合性收口

> 详细任务清单（Phase 3）。计划见 [plan.md](plan.md)，规格见 [../SPEC.md](../SPEC.md)。
> 状态：`[ ]` 未开始 / `[~]` 进行中 / `[x]` 完成

## T1 — 验证脚本入包 [x]

- [x] 5 个脚本移入 `selection-explainer/tests/`
  - 来源：`probe/smoke-render.js`、`probe/audit-tokens.js`、`probe/audit-contrast.js`、`design/verify-spec.js`、`design/verify-themes.js`
  - 证据：`tests/` 下 5 个脚本（+ `explain-host.js`）、`tests/package.json`（`{"type":"commonjs"}` 模块类型垫片）、`tests/results/`
  - 说明：`probe/` 仍保留 `search*.js`（asar 检索用的小工具，不是测试），未删除

## T2 — 包元数据与文档引用同步 [x]

- [x] `package.json` 的 `files` 增加 `"tests"` 与 `"SPEC.md"`
- [x] README 增加「验证」小节并更新文件清单；`design/DESIGN.md` 里指向旧路径的引用改为 `tests/`
  - 证据：`grep` 旧路径无残留（`design/DESIGN.md` 仅剩工作区设计资产自身的相对路径）
  - 备注：无 BOM、JSON 可解析

## T3 — 实跑回归与规格断言 [x]

- [x] `tests/smoke-render.js` 14 项 → `tests/results/smoke.txt`（`RENDER OK`）
- [x] `tests/verify-spec.js` 23 条 → `tests/results/spec.txt`（`spec: all checks passed`）
- [x] 追加：三个 Electron 审计也跑通 → `audit-tokens.txt`（无缺失）、`verify-themes.txt`（0 缺失 / 0 字面色）、`audit-contrast.txt`
  - 说明：沙箱禁止管道捕获，统一用 `Start-Process -RedirectStandardOutput` 重定向；规格已同步该写法

## T4 — Host 逻辑测试（错误码 + 上限） [x]

- [x] 新增 `tests/explain-host.js`：`await import()` 载入 `index.js`，假 `ctx.connection.fetch` 捕获路由、假 `ctx.llm.stream` 注入四类流
- [x] 断言：5 个错误码、4 项上限、system 覆盖与兜底、提示词装配、答案截断
- [x] 证据：`tests/results/host.txt` → `checks: 29, failed: 0`、`HOST OK`；未改 `index.js`

## T5 — 零污染实测（需人工点击） [x]

- [x] 准备检查脚本 `tests/zero-write-check.js`：不只看单个日志，而是**本工作区全部会话日志**的大小 + SHA-256 前后比对（日志是多帧 zstd，不解压）
- [x] 脚本自测：7 个日志、连续两次快照判为 `unchanged (zero write)`
- [x] 结构证据：`index.js`、`client.js` 中无 `session.prompt` / `beginSubmission` / `appendPluginRecord` 引用；Host 测试的假 `ctx` 只提供 `connection` + `llm`
- [x] 真实点击实测：`changed: []`、7 个日志、11,723,176 字节前后一致、`verdict: unchanged (zero write)`

## T6 — 人工验收与收口报告 [x]

- [x] 产出 `tasks/V1-conformance.md`：12 条判据逐条结论 + 证据出处
- [x] SC1 / SC2 / SC8 人工验收通过
- [x] SC5 首轮验收发现缺陷（图钉不变蓝）→ 修复 0.7.1（CSS 级联顺序）+ 两条回归断言
- [x] SC5 复验通过（图钉变蓝，停住/拖拽/记忆正常）→ 报告 12/12

## 收口状态

V1 全部任务完成，12 条成功判据全部通过。后续任何行为变更按 D1 走 **delta spec**，新想法进 SPEC §Deferred。

## 附加（收口后补强）

- [x] `tests/audit-cascade.js`：CSS 级联审计（重复声明 / 同选择器覆盖 / 跨选择器同权重覆盖），4 处有意覆盖进白名单
- [x] 变异测试：把 SC5 的修复还原成旧顺序，审计报 `UNEXPECTED`、`CASCADE FAILED`
- [x] `verify-spec` 增至 24 条（新增级联顺序断言）；SPEC / README / 符合性报告同步

## 依赖与阻塞

- T1–T4 已完成；T5/T6 需要你在页面里操作一次，我无法代做
- T5 前置：确认插件仍为 installed + applied（重装 DSH 会清 profile）
- 沙箱下所有脚本必须用 `Start-Process -RedirectStandardOutput`，勿用 `|` / `2>&1` / `*>` 接原生程序
