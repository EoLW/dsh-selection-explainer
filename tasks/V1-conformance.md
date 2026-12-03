# V1 符合性报告 — 选中解释插件

- 规格：[../SPEC.md](../SPEC.md)（V1 基线，0.7.1）
- 计划：[plan.md](plan.md)
- 报告时间：2026-11-17
- 结论：**12 条判据全部通过，V1 收口完成**。SC5 首轮验收发现的"图钉不变蓝"已修复（0.7.1）并复验通过。

## 证据来源

| 证据 | 位置 | 结果 |
|---|---|---|
| 行为回归 | `tests/results/smoke.txt` | 14 阶段 + 新增 `data-pinned` 断言，`RENDER OK` |
| 规格断言 | `tests/results/spec.txt` | 24 条，`spec: all checks passed` |
| CSS 级联审计 | `tests/results/audit-cascade.txt` | 39 条规则：0 重复声明、4 处有意覆盖（白名单）、0 意外覆盖、`CASCADE OK`；变异测试可复现旧顺序失败 |
| Host 逻辑 | `tests/results/host.txt` | 29 项，`checks: 29, failed: 0`，`HOST OK` |
| 主题令牌 | `tests/results/audit-tokens.txt` | 22 个变量，无缺失 |
| 明暗配对 | `tests/results/verify-themes.txt` | 0 个缺一边，0 处字面色值 |
| 对比度 | `tests/results/audit-contrast.txt` | 浅色 primary 18.9:1 / secondary 5.8:1；深色 13.3:1 / 9.25:1 |
| 零写入（实测） | 用户终端执行 `zero-write-check.js` | 7 个会话日志、11,723,176 字节，前后完全一致，`changed: []` |
| 人工验收 | 用户确认 | SC1 / SC2 / SC5 / SC8 通过 |

## 逐条判据

| # | 判据 | 证据 | 状态 |
|---|---|---|---|
| 1 | 宿主浮层里「解释」与「引用文本」同框同显隐、排在后面 | smoke 1–2 + 人工验收 | **通过** |
| 2 | 折叠思考摘要 / 工具代码块出现独立胶囊 | smoke 13 + 人工验收 | **通过** |
| 3 | 会话零污染 | 实测 SHA-256 全量一致；Host/Client 无任何 session 写入 API；路由在无会话服务的假 ctx 下正常返回 | **通过** |
| 4 | 跟随 + 滚出关闭 | smoke 3（重定位）、smoke 4（滚出关闭） | **通过** |
| 5 | 固定/拖动/记忆/点外部不关闭 | smoke 5（固定后滚出不关闭 + `data-pinned`）、smoke 6（拖动与持久化）、人工复验（图标变蓝、拖拽、刷新记忆） | **通过** |
| 6 | 固定态就地更新内容 | smoke 7 | **通过** |
| 7 | 预设保存/恢复默认 | smoke 8–9 + host 10 | **通过** |
| 8 | 模型显示与只影响解释 | smoke（模型目录与覆盖）+ 人工验收 | **通过** |
| 9 | 只读会话不渲染 | smoke 12 | **通过** |
| 10 | 五项上限 | host 8–9：1200 / 4000 / 4000 / 700 / 0.2，答案 4000 | **通过** |
| 11 | 五种错误码 | host 3–7：`bad-request` / `empty-selection` / `model-required` / `model-failed` / `empty-answer` | **通过** |
| 12 | 主题与明暗 | spec 24 条 + `audit-tokens` + `verify-themes` + `audit-contrast` | **通过** |

## 已修复缺陷（0.7.1）

**SC5 首轮人工验收：点图钉图标不变蓝**（其它固定行为正常）。

- 根因：CSS 级联顺序。`.dsh-se-pin[data-pinned="true"]` 的强调色规则与"激活态"组合规则 specificity 相同（0,2,0），但它写在前面，被后者的 `color: label-primary` 覆盖；状态本身正确。
- 修复：强调色规则移到激活态规则之后，并在代码里注明必须放最后。
- 回归防护：
  1. `tests/verify-spec.js`「pinned pin accent survives the active-state rule」——按级联顺序取该选择器**最后**一次 `color`，断言为 `state-business-primary`（修复前 FAIL）。
  2. `tests/smoke-render.js` 第 5 阶段——点击后按钮 `data-pinned === 'true'`。
- 复验：用户确认修复后图钉变蓝，停住/拖拽/记忆同时正常。

## 验证边界

- 浏览器内视觉与真实拖拽由人工验收覆盖（Electron 窗口不受 Chrome MCP 控制），本报告如实区分"脚本级"与"人工复验"。
- 重装 DSH 会重置 profile，插件需重新安装；本报告不覆盖安装态。
- 零写入实测只证明"点击一次解释不写日志"；模型切换与预设保存只写 localStorage，不涉及会话日志。
