# Plan: 选中解释插件 — V1 符合性收口

Status: implemented（V1 收口完成；结果见 [todo.md](todo.md) 与 [V1-conformance.md](V1-conformance.md)）
Spec: [../SPEC.md](../SPEC.md)（V1 基线，已批准）

## 1. 这份计划的定位

插件已上线并可用，本计划**不重写插件**，只做三件事：

1. 把 SPEC 的 12 条 Success Criteria 映射到"已有证据 / 缺证据 / 无法自动验证"；
2. 补齐可验证性缺口，并把验证脚本按 D3 收进插件包；
3. 把未决问题挡在 V2/delta 之外，不混进 V1 收口。

不在范围：Deferred 清单里的各项、任何 UI 改版、任何接口字段变更。

## 2. 证据盘点（对照 SPEC §Success Criteria）

| # | 判据 | 现有证据 | 状态 |
|---|---|---|---|
| 1 | 宿主浮层里「解释」与「引用文本」同框同显隐 | smoke 1–2（portal 进 `[data-text-interaction-surface]`） | 自动化覆盖，**浏览器视觉未验** |
| 2 | 折叠思考/工具行出现独立胶囊 | smoke 13 | 自动化覆盖，**浏览器视觉未验** |
| 3 | 会话零污染（事件数/文件大小不变） | 代码层面无 session API 调用 | **缺实测证据** |
| 4 | 跟随 + 滚出关闭 | smoke 3–4 | 自动化覆盖 |
| 5 | 固定/拖动/记忆/点外部不关 | smoke 5–6 | 自动化覆盖，**真实拖动未验** |
| 6 | 固定态就地更新内容 | smoke 7 | 自动化覆盖 |
| 7 | 预设保存/恢复默认 | smoke 8–9 | 自动化覆盖 |
| 8 | 模型显示与只影响解释 | smoke（模型覆盖）+ inject 面 | **模型菜单真机未验** |
| 9 | 只读会话不渲染 | smoke 12 | 自动化覆盖 |
| 10 | 五项上限（1200/4000/4000/700/45s） | 代码常量 | **无边界测试** |
| 11 | 五种错误码 | 代码分支（400/400/400/502/502） | **无逐码测试** |
| 12 | 主题令牌与明暗配对、0 字面色值 | verify-spec 23 条 + verify-themes + audit-contrast | 自动化覆盖 |

## 3. 工作流与依赖

```
S1 脚本入包（tests/ + package.json files + 引用同步）
   ├─→ S2 实跑 smoke 14 / verify-spec 23（node.exe）
   └─→ S3 Host 逻辑测试（错误码 + 上限，假 ctx.llm）
S4 零污染实测（需要一次真实点击）
S5 人工验收 + 符合性报告
```

- **S1**：把 5 个脚本移进 `selection-explainer/tests/`；`package.json` 的 `files` 增加 `tests`；README/DESIGN 中引用路径同步。SPEC 已在本轮按 D3 更新，无需 delta。
- **S2**：`tests/smoke-render.js`、`tests/verify-spec.js` 只读工作区文件，用 runtime `node.exe` 跑；三个读 `app.asar` 的审计仍用 Electron。沙箱拒绝管道捕获时，改为人工执行并标注。
- **S3**：新增 `tests/explain-host.js`，用 `await import()` 载入 `index.js`，以假 `ctx.connection.fetch` 捕获注册的路由、以假 `ctx.llm.stream` 覆盖正常流、`finish.kind='error'`、空文本、超长文本；断言 5 个错误码与截断上限。**不需要改生产代码**（`apply()` 已导出，路由通过 `ctx` 注入）。
- **S4**：空测试会话里点一次「解释」，比对 `%USERPROFILE%\.dsh\sessions\<workspace>\<session>.jsonl` 的字节数与行数前后不变，且无新增 `user/message` / `assistant/message` / `plugin:` 记录。
- **S5**：浏览器里验收 SC 1/2/5/8，并产出 `tasks/V1-conformance.md`（12 条逐条结论）。

## 4. 顺序与检查点

| 步骤 | 内容 | 检查点 |
|---|---|---|
| S1 | 脚本入包 + `files` + 引用 | `node --check` 全过；路径不存在旧引用 |
| S2 | 实跑回归与规格断言 | 14 项 + 23 条全 pass，输出存档 `tests/results/` |
| S3 | Host 测试 | 四条路径断言全过 |
| S4 | 零污染实测 | 前后字节数/行数完全一致 |
| S5 | 人工验收 + 报告 | 12 条判据均有证据出处 |

## 5. 风险与缓解

| 风险 | 缓解 |
|---|---|
| 沙箱拒绝 Electron 管道捕获 | 三个审计改为人工执行并在报告标注"未实跑"；不谎称通过 |
| runtime `node.exe` 路径因安装变化 | 回退到 `node` PATH 或 dsh 安装目录下的 node；命令里写"任选其一" |
| 导出 `explain()` 属改生产代码 | 已规避：S3 用 `import()` + 假 `ctx` 调用 `apply()` 注册的路由，不改生产代码 |
| 零污染实测碰真实会话 | 只在新建空会话做，只读比对，不删不改 |
| 重装 DSH 会清 profile | 实测前先确认插件 installed+applied |
| 浏览器视觉无法自动化 | 报告里明确写"未验证" |

## 6. 决定（已定）

| # | 决定 | 对计划的影响 |
|---|---|---|
| D1 | 只作 V1 基线，后续改动走 delta spec | 计划只覆盖收口，不做新功能 |
| D2 | API 字段与错误码不算对外契约 | S3 断言只锁行为，不锁错误码文本的兼容性 |
| D3 | 验证脚本收进插件包 | S1 新增"脚本入包"；SPEC 与本计划的路径已同步 |

## 7. 明确不做

- 不改卡片 UI、不改令牌、不改交互。
- 不改接口字段/错误码（D2 只表示"不算契约"，不表示现在要改）。
- 不补 Deferred 清单里的任何一项。
