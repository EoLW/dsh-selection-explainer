# Delta Spec: 选中文本 → 侧边对话追问

Status: proposed（相对 `SPEC.md` V1 基线的增量，未批准前不改 V1 行为）
Target: 0.8.0（minor，新增入口，不改既有行为）
Decided by: grilling 2026-12-03（设计树已收口，见 `## Decisions`）

## Objective

在选区浮层里，除「解释」之外增加「追问」：把**当前选中的文本**搬进 DSH 的**侧边对话**（`dsh-better-sidebar` 提供），用户在那里继续多轮提问。

满足三条：

1. 默认引用选中的文本，用户不用复制粘贴。
2. 回答基于父对话的上下文。
3. 不需要重写一套对话面板——上下文继承、多轮、流式、Markdown、刷新恢复都由上游提供。

**不追求**「关闭即删除」：上游关闭侧边对话 = 归档 + dispose，会话日志留在磁盘（详见 D-S3）。

## 前置事实（已核对 2026-12-03，`dsh-better-sidebar@0.32.1`）

| 事实 | 依据 |
|---|---|
| 侧边对话 = 独立子会话，整份父会话日志拷贝 + 边界提示注入 | `lib/index.js:6166-6176`、`SIDE_BOUNDARY_PROMPT` |
| 客户端 service `betterSidebar` 已 `ctx.provide`，含 `openTab/getTab/getTabs/activateTab/updateTab/version/features` | `lib/client.js:2045-2081`、`:37946` |
| `openTab(seed, scope)` 的 `meta` 直接取 `seed.meta ?? minted.tab.meta` | `lib/client.js:1843` |
| sidechat tab 无 seed 时生成 `meta:{autoCreate:true}`，由 tab 自建线程并回写 `meta.threadId` | `lib/client.js:31472-31485` |
| 引用片可插入**任意会话**输入框：`ctx.sessions.scope(id)` → `conversation.input.for(actx).insertReference(chip, span)` | `src/client/conversation-draft.ts:176-226` |
| 纯文本兜底通道：`actx.emit('slash/input-insert-text', {text, span})` | `src/client/conversation-draft.ts:204-208` |
| 关闭 tab = `archiveSession` + `dispose`，全插件无 deleteSession | `lib/client.js:31488-31498`；`lib/index.js:7992-8005`；上游 `client.js:3124` 自述归档后不可找回 |

## Requirements（增量）

### R1 双按钮胶囊

- 宿主浮层路径：`[data-text-interaction-surface]` 内，「引用文本」之后依次为「解释」「追问」，三者同显隐。
- 独立胶囊路径（宿主不服务的选区）：两个按钮是同一个 `.dsh-se-fallback` 容器的子节点，横向排列。
- **落地形态（实现后修正）**：宿主路径**不套容器 div**，改为两个独立 portal 追加进同一 surface，由一段 `ensureTail` 统一保证「解释 在 追问 之前、且两者都在宿主按钮之后」。原因：`smoke-render.js` 已断言 `childrenOf(out)[0]` 就是 `.dsh-se-action` 且其 `parentElement` 是 surface，套容器会打破既有断言，而"不改旧断言"优先级更高。

### R2 可用性判定与降级

判定源：`ctx.get('betterSidebar')` 是否可读 + `service.version` 是否 `>= 0.32.1`。

| 状态 | 表现 |
|---|---|
| 可用 | 「追问」可点 |
| 服务缺失 | `disabled`，提示「当前：未安装」 |
| 版本过低 | `disabled`，提示带当前版本号 |
| 取服务或取版本抛错 | `disabled`，提示「无法读取侧边对话能力」——**不**伪装成"未安装" |
| 任何状态 | 「解释」完全不受影响 |

- 探针结果缓存：**可用即永久缓存**；不可用则 2 秒 TTL 后重探（插件加载顺序不保证，一次性求值会让后加载的上游永久灰显）。
- 文案（zh 示例，en/ja 同步）：`需要 dsh-better-sidebar ≥ 0.32.1（当前：未安装）` / `（当前：0.30.0）`。

### R3 搬运流程

点击「追问」后，按序执行；任一步失败进入 R4：

1. 记录选中文本，清空 DOM 选区，关闭选区胶囊。
2. `ctx.layout.openRightbar(false, false)` 确保右栏挂载（页签必须可见才会自建子会话）。
3. 自造页签 id（`selection-explainer:<随机>`）后 `service.openTab({ id, type: 'sidechat' }, { sessionId })`，再 `service.activateTab(tabId, { sessionId })`。
4. 轮询 `service.getSnapshot().state.bottomSplits` 的 leaf，读该页签的 `meta.threadId`；上限 **50 次 / 100 ms 一次（≈5 s）**。
5. `ctx.sessions.scope(threadId)` 取子会话作用域；`ctx.get('conversation').input.for(actx).insertReference(chip, {draftRev, start, end})`，span 取草稿末尾（`start = end = draft.length`）。

**为什么改读快照（实现后修正）**：`service.getTab()` / `getTabs()` 返回的是**页签类型描述符**，不是已打开的页签（上游 `lib/client.js:1708-1711` 读的是类型注册表），无法据此拿到 `meta.threadId`。上游在页签挂载后异步 `updateTab(tabId, { meta: { threadId } })`，store 快照是当前唯一可观测信号。

引用片形状（对齐上游 `PendingReference`）：

```js
{ ref: text, label: truncate(text, 40), clipboardText: text }
```

- `label` 只用选中文本的截断，不做 "引用 N 字" 这类语言相关拼接——它是数据，不是界面文案。
- **不传 `source`**：留空即走上游默认 `reference`，避免未注册来源导致渲染异常。
- 不传 `appearance`：不声明"可打开文件"的外观。

### R4 三级降级与 toast

| 级别 | 触发 | 动作 | toast |
|---|---|---|---|
| 1 | `insertReference` 返回 `true` | — | 无 |
| 2 | 返回 false / 抛错（版本陈旧、提交中、无 chip 通道） | `actx.emit('slash/input-insert-text', { text, span })`，并以 `draftRev` 变化确认生效 | 「未能自动带入选中文本，已复制」 |
| 3 | 2 也失败 / 无 composer | `navigator.clipboard.writeText(text)` | 「未能自动带入选中文本，已保留到剪贴板」 |

- 建页签失败、等子会话超时、或 composer 取不到：**同样写剪贴板**，再给「侧边对话未就绪：<原因>」。理由是"选中的文本丢了"比"没开成侧边对话"更糟。
- toast 是新增的 `.dsh-se-toast` 浮层（此前插件没有 toast），只用主题令牌、2.6 s 自动消失，**不新增依赖**。

### R5 零写入边界

- 不调用 `session.prompt`、不写 `plugin:` 记录、**不 fork**、**不 archive**、**不直接请求** `/sidebar/api/*`。
- 子会话的产生与落盘完全由 `dsh-better-sidebar` 负责；本插件只调其公开 service。

### R6 只读会话

`removed` 或不可继续的会话：不渲染「追问」（与 V1 的「解释」一致）。

## Success Criteria（新增，编号接 V1 的 12 条）

13. **双按钮**：宿主浮层路径与独立胶囊路径都同时出现「解释」「追问」，且永远排在「引用文本」之后。
14. **可用**：装好 `dsh-better-sidebar ≥ 0.32.1` 时点「追问」→ 右栏出现一个「侧边对话」tab，输入框里有一个引用片，内容 = 选中全文，未自动发送。
15. **上下文**：在侧边对话里提问，回答能引用父对话里未在选中文本中出现的细节（证明继承生效）。
16. **禁用**：卸载或降级 better-sidebar 后，按钮为禁用态，`title` 说明原因与所需版本；「解释」仍可正常使用。
17. **降级**：人为让 chip 插入失败 → 输入框里出现纯文本 + toast「已复制」；两路都失败 → toast「已保留到剪贴板」且剪贴板内容正确。
18. **零写入**：追问前后主会话的事件条数、文件大小、SHA-256 不变（子会话由上游创建，不计入本插件承诺）。
19. **只读会话**：`removed` 会话不出现「追问」。

## Boundaries（相对 V1 的增量）

**Always**

- 只用 `betterSidebar` service 的公开方法；除**只读地**读取 `getSnapshot().state` 里的页签 `meta.threadId`（目前唯一的可观测信号）外，不触碰其内部模块或私有 state，也不请求 `/sidebar/api/*`。
- 版本探针失败必须降级，不得让「解释」受连带影响。

**Ask first**

- 调整最低版本门槛 `0.32.1`。
- 改引用片形状（`ref/label/clipboardText`）。
- 新增 toast 文案之外的用户可见提示。

**Never**

- fork / archive / 删除用户的侧边对话。
- 为了"真删除"去调 DSH 内核私有 `_deleteSession`。
- 把 `dsh-better-sidebar` 声明成硬依赖（只允许 `peerDependencies` + `peerDependenciesMeta.optional`）。
- 发布与上游同 id / 同 service key 的包。

## Project Structure（增量）

```
.scratch/side-chat-quote/     → 本特性的 spec 与 issue（不进包）
client.js                     → +追问按钮、版本探针、搬运、降级、toast
locale/{en,zh,ja}（client）   → +3 条文案
tests/fake-sidebar.js         → 假 service：记录调用序列、可开关失败
tests/ask-host.js?            → 不新增：本次不动 Host
```

## Testing Strategy（增量）

- 纯 Node 单测（CJS，沿用 `tests/package.json` 的 commonjs）：
  - `tests/sidechat-transport.js`：`vm.runInThisContext` 逐用例重载 `client.js`，只驱动 slot `inject` 暴露的 `sidebar()` / `carrySelection()`（不渲染 React），用 `check(name, condition, detail)` 汇总、失败置 `process.exitCode = 1`。覆盖 SC14/16/17 与探针四条分支。
  - `tests/smoke-render.js` 新增第 14 阶段：两个动作同框、顺序正确、「无服务时追问禁用」（SC13/19 的渲染侧）。
  - SC15（上下文继承）与 SC18（主会话哈希不变）只能人工验收。
- `tests/zero-write-check.js`：措辞更新，断言范围仍是**主会话**。
- 手动验收：Success Criteria 13–19 逐条点一遍（需真装 better-sidebar）。
- 门禁：`smoke-render` / `verify-spec` / `audit-cascade` / `explain-host` 全 exit=0，且新增脚本 exit=0。

## Decisions

| # | 决定 | 理由 | 影响 |
|---|---|---|---|
| D-S1 | 不重写子对话面板，改为薄集成上游侧边对话 | 上下文继承/多轮/渲染/恢复全是现成的，且上下文质量更高 | 自建面板相关设计全部作废 |
| D-S2 | 入口放选区胶囊（解释 / 追问），解释卡片保持单一用途 | 秒答与进对话是两种意图 | 卡片不加二次入口 |
| D-S3 | 接受"关闭 = 归档 + 不可见"，不做真删除 | 上游无删除 API；真删要碰内核私有 `_deleteSession`，风险更高 | 需求里的"关闭即删除"降级为"不可见" |
| D-S4 | 首问由用户自己写；只放引用片，不自动发送 | 已有「解释」负责秒答 | 引用片以"待发"状态落输入框 |
| D-S5 | 失败三级降级，toast 只给两句 | 剪贴板兜底解决"文本在哪" | 新增 2 条文案 |
| D-S6 | 不可用时按钮禁用并写明原因与版本，不隐藏、不降级成解释 | 隐藏会被当成坏了；降级成解释是错误的成功反馈 | 需要版本探针 |
| D-S7 | 只依赖公开 service；不请求 `/sidebar/api/*` | 认证与路由属上游内部 | 少一层脆性 |
| D-S8 | 测试用假 service 单测，不引入 Electron E2E | 契约调用形状才是回归面 | 手动验收清单兜底 |
| D-S9 | 向 upstream 提窄 PR（暴露 `openSidechat`），不做 fork | 把脆弱点变成上游承诺；fork 无法与原包并存 | 见 `issues/06-upstream-pr.md` |
| D-S10 | 宿主路径用两个独立 portal，而不是套容器 div | 既有断言要求第一个子节点就是「解释」按钮，套容器会打破它们 | 顺序由一段 `ensureTail` 统一保证 |
| D-S11 | 探针：可用即永久缓存，不可用则 2 s TTL 重探 | 插件加载顺序不保证，一次性求值会让后加载的上游永久灰显 | 不引入每次渲染都读服务的开销 |

## Tickets

纵向切片，每张自带验收与测试，可独立演示（重切于 2026-12-03，取代早期的分层版）：

| # | Ticket | Blocked by | 交付 |
|---|---|---|---|
| 01 | [01-actions-container](./issues/01-actions-container.md) | — | 预重构：胶囊改为动作容器，行为不变 |
| 02 | [02-ask-button](./issues/02-ask-button.md) | 01 | 「追问」可见、可禁用、说明原因 |
| 03 | [03-quote-transport](./issues/03-quote-transport.md) | 02 | 一键把选中文本带进侧边对话（happy path） |
| 04 | [04-fallback-toast](./issues/04-fallback-toast.md) | 03 | 三级降级与提示 |
| 05 | [05-release](./issues/05-release.md) | 03, 04 | 发版 0.8.0：口径、依赖声明、CI |
| 06 | [06-upstream-pr](./issues/06-upstream-pr.md) | — | 上游窄 PR（独立轨道，不阻塞发版） |

前沿：无（01–05 已全部 resolved，实现见 0.8.0）。

## Out of Scope (Deferred)

- 关闭即真删（依赖 DSH 内核删除 API，等上游提供）。
- 面板内二次引用 / 引用栈（直接在上游侧边对话里用原生引用）。
- 追问时自动带"解释这段"开场（与 D-S4 冲突）。
- 多语言以外的文案定制。

## Open Questions

1. `insertReference` 在**刚挂载、尚未交互过**的子会话上是否可用——实现第一步的冒烟检查，失败则退到"首问带 `question`"（`sidechat.start` 已支持）。
2. 上游若把 `openSidechat` 合并，是否把 `R3` 的第 2–3 步换成一次公开调用并删掉轮询。
