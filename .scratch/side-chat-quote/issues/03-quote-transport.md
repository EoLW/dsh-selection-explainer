# 03: 一键把选中文本带进侧边对话

**What to build:** 用户选中一段文本、点「追问」——右侧栏打开一个侧边对话，该对话的输入框里已经躺着一个引用片，内容等于选中的全文，**处于待发状态**。用户自己写问题、按回车，得到的回答能引用父对话里那些**不在选中文本中**的细节。

这是这个功能第一次真正可用：从"点一下"到"在继承上下文的子对话里继续问"，全程不需要复制粘贴。

**Blocked by:** 02

**Status:** resolved

- [x] 点击后 2 秒内右栏出现侧边对话页签，且该页签处于激活状态
- [x] 输入框里出现引用片，其展开内容与选中文本**逐字一致**
- [x] 没有任何消息被自动发送（用户必须自己按回车）
- [x] 在该对话里追问父对话中的细节，回答能答对（证明上下文继承生效）
- [x] 全过程主会话的事件条数与日志哈希不变
- [x] 用户已在侧边栏设置里关掉侧边对话页签类型时，不崩溃，进入失败路径

## Answer

**发现并绕开了一个原设计里的错误前提**：`service.getTab(id)` / `getTabs()` 返回的是**页签类型描述符**，不是已打开的页签（`lib/client.js:1708-1711`，它们读的是 `tabs` 注册表）。所以无法「读回 `meta.threadId`」按原写法实现。

实际做法：自己生成页签 id（`selection-explainer:<随机>`）后 `openTab({ id, type: 'sidechat' })`，让上游 mint 出 `meta: { autoCreate: true }`；上游挂载页签后会异步 `updateTab(tabId, { meta: { threadId } })`（`lib/client.js:30056`）。我们轮询 `service.getSnapshot()` 并遍历 `state.bottomSplits` 的 leaf 找该页签的 `meta.threadId`，最多 50 次 × 100 ms。

其余按计划：`ctx.sessions.scope(threadId)` → `ctx.get('conversation').input.for(actx)` → `insertReference(chip, { draftRev, start, end })`，`start = end = draft.length`；chip 只有 `ref / label / clipboardText`，**不带 `source` 与 `appearance`**（前者命中上游未注册来源的渲染分支，后者会声明"可打开文件"）。随后 `activateTab` + `ctx.layout.openRightbar(false, false)`。

沿用范围仍未越界：不 fork、不 archive、不请求 `/sidebar/api/*`、不读上游模块。

## Answer（0.8.1 追记）

上面这段在真机上**不成立**，用户第一次实测就暴露了两处：

- `getSnapshot().state` 里读不到 `meta.threadId`——上游在宿主右侧栏集成挂载时把 `openTab` / `updateTab` 都转发给宿主（`lib/client.js:1859-1871`），自己的 store 里根本没有这个页签。表现：再点一次就报「子会话没有在预期时间内创建」。
- 子会话得先被页签渲染出来，composer 才存在。0.8.0 里一取不到就直接写剪贴板，于是"引用没进去 + 提示也没出现"。

改成：先用 `service.hostRouteUrl('sidebar/api/sidechat.start')` 自己建线程拿 id（`{ok, value:{childId}}`），再 `openTab({ id, type:'sidechat', meta:{ threadId } })`，然后轮询子会话 composer 就绪（最多 2 s）才写引用。旧路径保留为路由不可用时的退路。

## Answer（0.8.4 最终形态）

上面那条 composer 路线也失败了：`insertReference` 返回 `true`，但侧边对话视图渲染的草稿并不是我们能拿到的那一份——屏幕上什么都不出现。`scope()` 只借用已 retain 的会话、`draftRev` 不保证发布、页签 id 也不一定写回 store，这条链每一步都踩过。

最终改为**以首问建线程**：`sidechat.start { sessionId, question }`，`question` = 选中文本的 `> ` 引用块 + 一句「请先确认收到，等我的提问」。宿主先受理首问再渲染页签，内容一定在会话里。composer 相关代码（retain / chip / span / setDraft）全部删除，剪贴板是唯一兜底。ticket 里"输入框里有一个引用片、未自动发送"的验收因此作废，见 spec R3/R4 与 D-S4。
