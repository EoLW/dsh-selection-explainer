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

## 附：第二件事 —— 侧边对话页签实际只能有一个（2026-12-03 实测）

用户在真机上确认：侧边对话已开时，再点 `dsh-better-sidebar` 自己的「侧边对话(beta)」按钮**不会新建**，只是聚焦已有的那个。

原因在 DSH 右侧栏的打开契约（`app.asar` 文档行 2096293）：

> `revealIfOpened` 缺省为 `true`：已显示同一 `(kind, address)` 的 tab 被聚焦并收到 `params`。`false` 则无论如何再开一个。

better-sidebar 的非资源型页签走的是 `surface.openTab({ kind: 'sidechat', params })`，**没有给每条线程一个不同的 address**；于是所有侧边对话在宿主眼里是同一个 `(kind, address)`，第二个必然被去重。上游自己的子代理会话反而用了资源地址（`dsh-resource://subagentchat/session/<child>`），所以那边可以并存。

对本插件的直接影响：追问在建好线程后调 `openTab`，若已有侧边对话开着，新线程不会拿到自己的页签（可能被聚焦的旧页签接管，也可能彻底看不见）——待实测确认。

**实测结果（2026-12-03）**：宿主确实把新 `params` 交给了已有页签，better-sidebar 随之把视图切到新线程——用户看到的是"子对话刷新了"，功能可用，但旧线程从此没有页签可回到。所以本插件不改代码，只在 README 写清"同一时刻只有一个侧边对话页签"。

建议的 upstream 修法（二选一）：
1. 给 sidechat 也注册资源类型（如 `dsh-resource://better-sidebar-sidechat/session/<child>`），走 `openResource`，地址里带线程 id；
2. 或者在 `openTab` 里把线程 id 编进一个稳定的 content id，让宿主的 `(kind, address)` 天然不同。

用户侧可接受的临时行为（若上游不改）：**已有一个侧边对话时，追问复用它**（把该页签的 `meta.threadId` 更新为新线程），而不是假装新开——但那会切换走原对话，需产品取舍。



## 附二：关闭后重开仍回到旧追问 —— 上游两处硬限制（2026-12-03 实测）

现象：追问一次 → 关掉页签 × → 点「侧边对话(beta)」→ 又回到上一次追问的对话。

实测证据（`window.__selectionExplainerDump()`）：

```
rename: { ok: false, error: RemoteError: session "…" is owned by subagent routing }
rows: [{ id: "…", title: "Side: …", side: true, archived: true }]
remembered: "…"   // 与旧线程 id 相同
```

两条限制叠在一起：

1. **客户端无法给子会话改名**：`binding.session.rename()` 返回 `RemoteError: … is owned by subagent routing`。所以"改名去掉 `Side: ` 前缀让它脱离候选集"这条思路不可行。
2. **重挂的短路判断**（`lib/client.js:30074-30077`）：

   ```js
   const remembered = lastSidechatThread(scope.sessionId)
   if (remembered !== undefined && (threads.length === 0 || threads.some(row => row.id === remembered)))
     return remembered
   ```

   `threads` = 未归档的 `Side: ` 行。把旧线程全部归档后 `threads.length === 0`，条件照样成立，于是返回记住的旧 id——**归档反而保证了它被接回来**。

   另外 `lastSidechatThread` 读的是模块内的 `lastThreadBySession` Map（`lib/client.js:29283`），只有页面加载时才从 localStorage 灌入；插件从外部删 localStorage 在本次会话内无效。

**建议的上游修法（一行）**：

```js
if (remembered !== undefined && threads.some(row => row.id === remembered)) return remembered
```

即"记住的 id 必须仍是一条可见侧边对话"，否则走 `newestThreadId(threads)` / 新建。这正是本插件无法从外部修正的那一行。

**本插件的现状**：归档 + 清扫仍在做（阻止线程在列表/上下文里堆积），但"关掉再开必须空白"在上游修掉这一行之前无法保证。README 已把它写成已知限制。

## 不做 fork 的理由（记录在案）

- fork 后 **不能与原包并存**：同 plugin id、同 `betterSidebar` service key，用户必须卸载原版。
- 38k 行 bundle + tsc/tsdown/rolldown 构建链，rebase 成本持续存在。
- 想真删侧边对话仍需 DSH 内核私有 `_deleteSession`，fork 并不能消除风险，只是把风险搬了个地方。

---

**已提交**：https://github.com/omdsh-dev/DSH-better-sidebar/issues/1319（2026-12-03）。PR 计划见 `upstream-pr-plan.md`，等你确认后再动。
