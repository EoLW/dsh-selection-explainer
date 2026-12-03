# 06 — 向上游提窄 PR：暴露 `openSidechat`

Type: task
Status: open
Blocked by: 无（可与 03 并行，但**不阻塞** 03 上线）

## Why

我们目前的做法要靠三件事接起来：`openTab({type:'sidechat'})` 自建线程 → 轮询 `getTab().meta.threadId` → 用 `conversation.input` 塞引用片。三件事都是**公开 service 之外的实现细节**（`conversation` 甚至是 `ctx.get` 拿到的内部服务）。上游一改，我们就得跟着改。

上游其实已经有九成能力：host RPC `sidechat.start {sessionId, question}` 支持带首问开局（`lib/index.js:7850`、`:7935-7943`），只是**从没暴露到 plugin service**，自己 UI 也永远传空串。

## 提案（越小越好）

在 `ctx.betterSidebar` 上新增**一个**方法，与既有五个扩展点并列（上游有正式第三方接入文档 `docs/external-plugin-guide.md`，README `:124` 列的正是 `registerTab/registerFileViewer/registerFileIcon/registerFileAction/registerTabAction`）：

```ts
openSidechat(input: {
  sessionId: string
  question?: string          // 透传给 sidechat.start
  quote?: { text: string; label?: string }  // 以引用片形式写入首屏输入框，未发送
}): Promise<{ tabId: string; threadId: string }>
```

- `question` 有值时等价于上游现在的 `sidechat.start(question)`。
- `quote` 有值时：建线程 → 打开并激活 tab → `insertReference` 写入草稿 → 返回，**不发送**。
- 无 `question` 且无 `quote` = 现在的"空侧边对话"。

## 计划

| 步 | 动作 | 产出 |
|---|---|---|
| 1 | 读 `docs/external-plugin-guide.md` + `CONTRIBUTING*` + `client.js:31466` 附近 tab descriptor，确认命名与位置 | 一页调研笔记 |
| 2 | **先开 issue**（不要直接 PR）：描述"外部插件想带引用开侧边对话，目前只能靠内部细节"，附我们插件的用法 | issue 链接 |
| 3 | fork → 分支 `feat/open-sidechat`；改 `src/client/service.ts` + `lib/types/client/service.d.ts` | 最小 diff |
| 4 | 加一条 vitest：`openSidechat` 传 `quote` 时 `insertReference` 被调用且未发送；覆盖"tab 类型被禁用" | 测试 |
| 5 | 本地 `pnpm build` + `pnpm test` + `pnpm typecheck` 全绿 | 本地验证记录 |
| 6 | 提 PR：动机 / API 形状 / 向后兼容（纯新增）/ 测试 / 不碰 host 删除语义 | PR 链接 |
| 7 | 若被要求改形状，按维护者意见收敛；不接受就不追 | — |

## 纪律

- **不改**它的关闭/删除语义（那是另一个命题，且要碰 DSH 内核私有 API，风险更高）。
- 不把我们的插件代码塞进 PR。
- 不在 PR 里推销我们自己的包名；只在"consumer"里给一行链接。
- 一个 PR 一件事：`openSidechat` 之外不夹带 locale、样式、重构。

## 合并后

- 我们插件把 `R3` 的第 2–3 步替换为一次 `service.openSidechat({sessionId, quote})`，删掉轮询（+ 一条测试）。
- 那个改动本身再走一次 delta spec 修订（新 issue 06b），不与 0.8.0 混。

## 不做 fork 的理由（记录在案）

- fork 后 **不能与原包并存**：同 plugin id、同 `betterSidebar` service key，用户必须卸载原版。
- 38k 行 bundle + tsc/tsdown/rolldown 构建链，rebase 成本持续存在。
- 想真删侧边对话仍需 DSH 内核私有 `_deleteSession`，fork 并不能消除风险，只是把风险搬了个地方。
