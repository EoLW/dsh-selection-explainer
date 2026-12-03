# 上游 PR 计划（待确认，未执行）

> 对应 issue：omdsh-dev/DSH-better-sidebar#1319
> 目标：修「关闭/归档的侧边对话被接回」。**不改任何其他行为。**

## 1. 范围

| 项 | 内容 |
|---|---|
| 仓库 | `omdsh-dev/DSH-better-sidebar` |
| 基线 | `main`（当前 0.33.x 线） |
| 分支 | `fix/sidechat-reattach-archived` |
| 改动文件 | `src/client/SideChatView.tsx`（对应 `lib/client.js:30074-30077`）、`src/client/*.test.ts` |
| 改动行数 | 生产代码 **1 行** + 测试 ~40 行 |

## 2. 生产改动（唯一一处）

```diff
 const remembered = lastSidechatThread(scope.sessionId)
-if (remembered !== undefined && (threads.length === 0 || threads.some((row) => row.id === remembered)))
+if (remembered !== undefined && threads.some((row) => row.id === remembered))
   return remembered
 return newestThreadId(threads)
```

语义：**记住的 id 必须仍是一条可见的侧边对话**（未归档、标题仍以 `Side: ` 开头），否则退回 `newestThreadId(threads)`，再退回 `undefined` 走新建。

不改变：
- 正常重挂（页签收起再展开）—— 记住的线程仍在 `threads` 里，行为不变；
- 多线程切换、`Side: New thread` 占位、归档过滤逻辑。

## 3. 测试（vitest）

新增 `src/client/sidechat-reattach.test.ts`，纯函数化 `reattachTarget(remembered, threads, newestId)` 后覆盖三态：

1. `remembered` 在 `threads` 中 → 返回它（现状保持）
2. `remembered` 已归档 / `threads` 为空 → 返回 `undefined`（本次修复）
3. `remembered` 不在 `threads` 但 `threads` 非空 → 返回 `newestThreadId(threads)`

若维护者不希望抽取纯函数，则退化为在 `SideChatView.test.tsx` 里用渲染断言覆盖同样三态。

## 4. 本地验证

```
pnpm install
pnpm typecheck && pnpm test && pnpm build
```

再手测：

1. 开一条侧边对话 → 关页签 → 重开：**空白**；
2. 收起右栏再展开（不关页签）：**回到原对话**（回归不能被修坏）；
3. 有两条侧边对话时切换线程：正常。

## 5. 提交纪律

- PR 标题：`fix(sidechat): do not reattach an archived thread`
- 正文第一行引用 `Closes #1319`；写明复现、根因、一行改动、手测三条。
- 一个 PR 只做这一件事：不夹带 `forgetSidechatThread` API、不碰页签地址问题。
- 若维护者要求同时提供清记忆的 API，再单独提第二个 PR。

## 6. 风险与回滚

| 风险 | 说明 |
|---|---|
| 重挂行为回归 | 唯一被改的分支是"记住的线程已不可见"；该场景当前结果一定错误，改后只会新建 |
| 影响面 | 只影响侧边栏「侧边对话」页签，不涉及会话列表、文件树、Git 面板 |
| 回滚 | 单行 revert 即可 |

## 7. 明确不在本 PR 内

- 页签按线程区分地址（让多个侧边对话并存）——需要注册资源类型，属特性改动，另开 issue/PR。
- 会话删除能力——DSH 宿主没有该 API，与本仓库无关。
- 任何 locale、样式、重构。

## 8. 待你确认的点

1. 是否只提"一行修复"，还是同时提 `forgetSidechatThread` 扩展点（两个 PR）。
2. 是否同时更新 `README_ZH/README` 的"侧边对话"段落说明归档后不再接回。
3. 是否愿意在 PR 里附上本仓库（`dsh-selection-explainer`）作为消费方案例。
