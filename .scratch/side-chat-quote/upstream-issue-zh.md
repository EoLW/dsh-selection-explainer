**版本**：0.32.1（Desktop / Windows）。提 issue 的是一个第三方插件（`dsh-selection-explainer`）的开发者——我们从插件侧调用 `betterSidebar` service 与 `sidechat.start` 来创建侧边对话，因此下面的行为对我们完全不可控。

## 现象

1. 父会话里已有一条带首问的侧边对话；
2. 把它的线程归档（`workspaces.archiveSession(id)`，或宿主在关闭页签后执行）；
3. 刷新页面（让模块内的 "last thread" Map 重新从 localStorage 灌入）；
4. 再次打开侧边栏的「侧边对话」页签。

**期望**：新的空白侧边对话。
**实际**：那条已归档的线程被接回，连同整段历史一起显示。

## 根因

`SideChatView` 的接回目标是这么算的（`lib/client.js:30074-30077`）：

```js
const remembered = lastSidechatThread(scope.sessionId)
if (remembered !== undefined && (threads.length === 0 || threads.some((row) => row.id === remembered)))
  return remembered
return newestThreadId(threads)
```

`threads` 由 `sideThreadRows` 生成（`lib/client.js:20000-20011`）：`origin === 'subagent' && parentId === sessionId && displayTitle.startsWith('Side: ')`，再减去 `archivedSessionIds`。

于是：

- 记住的线程**已归档** → `threads` 为空 → `threads.length === 0` 成立 → 仍然返回它；
- 记住的线程**未归档** → `threads.some(...)` 成立 → 同样返回它。

两种情况都回到同一处，外部无法纠正：

- `lastSidechatThread` 读的是模块私有 `Map`（`lib/client.js:29283`），只在页面加载时从 `dsh-sidebar:v1:sidechat-thread` 灌一次（`lib/client.js:29312-29322`）；插件从外部删 localStorage 在本次会话内无效。
- 也不能靠改名绕开：对子会话调用 `session.rename()` 会失败，返回 `RemoteError: session "…" is owned by subagent routing`，所以没法让它脱离 `displayTitle.startsWith('Side: ')`。

## 建议修法（一行）

```js
const remembered = lastSidechatThread(scope.sessionId)
if (remembered !== undefined && threads.some((row) => row.id === remembered)) return remembered
return newestThreadId(threads)
```

即"记住的 id 必须仍是一条**可见**的侧边对话"。否则归档一条侧边对话、或关闭它，都没有任何效果。

顺带建议（可选）：给消费方一个 `forgetSidechatThread(sessionId)`，让主动退休线程的插件能顺手清掉这条记忆。

## 同一区域的另一个问题：页签地址不区分线程

`openTab({ kind: 'sidechat', params })` 没有给宿主一个**按线程区分**的地址，而右侧栏是按 `(kind, address)` 去重的（`revealIfOpened` 缺省 true）。结果：已经有一个侧边对话时再调 `openTab`，只会聚焦原来那个页签并把新 `params` 交给它，第二个侧边对话开不出来。上游自己的子代理会话用的是 `dsh-resource://subagentchat/session/<child>` 这类带 id 的资源地址，所以那边可以并存——侧边对话若也注册一个资源类型，这个问题会一起消失。

## 附带数据（供参考）

每个侧边对话创建时是 `seed: copyEvents(parentLog)`，即整份父会话日志的副本。因为上面这个接回行为，消费方无法让它们保持可有可无：

- 本机实测：单个 workspace 下 55 条会话、39.3 MB，其中 42 条是侧边对话，典型一条 ≈1.3 MB（父会话 ≈2.8 MB）。
