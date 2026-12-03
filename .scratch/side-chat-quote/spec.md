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
2. `service.isTabEnabled('sidechat')` 为 false 时直接失败（`tab-disabled`）——先查再建，避免留下孤儿子会话。
3. `ctx.layout.openRightbar(false, false)` 确保右栏挂载。
4. **自己创建子会话**：`POST <service.hostRouteUrl('sidebar/api/sidechat.start')>`，body `{ sessionId, question: '' }`，从 `{ ok, value: { childId } }` 读子会话 id。
5. 自造页签 id（`selection-explainer:<随机>`）后 `service.openTab({ id, type: 'sidechat', meta: { threadId } })`，再 `service.activateTab(tabId, { sessionId })`。带着 `meta` 打开时上游不会再自建，也不会重挂已有线程。
6. 等**子会话的 composer 就绪**：轮询 `ctx.sessions.scope(childId)` → `ctx.get('conversation').input.for(actx)`，直到 `state.getSnapshot().draftRev` 可读；上限 20 × 100 ms = 2 s。
7. 插入引用片：`insertReference(chip, { draftRev, start, end })`，span 取草稿末尾（`start = end = draft.length`）。

**为什么不再"等上游写回 threadId"（0.8.1 修正）**：`service.getTab()` / `getTabs()` 返回的是**页签类型描述符**，不是已打开页签（上游 `lib/client.js:1708-1711`）。而上游在 `surface`（宿主右侧栏集成）挂载时，`openTab` 与 `updateTab` 都**转发给宿主**、不写自己的 store（`lib/client.js:1859-1871`）——于是"读 store 快照里的 `meta.threadId`"在真实环境里永远读不到，表现为「子会话没有在预期时间内创建」。改由本插件直接建线程后，id 是确定的，不再依赖任何写回。

**为什么先等 composer（0.8.1 修正）**：子会话要先被页签渲染出来，它的 composer 才存在。之前取不到 composer 就直接写剪贴板，于是"引用没进去、提示也没出现"；现在最多等 2 s，拿到才写。

`sidechat.start` 路由不可用时的退路：不带 `meta` 开页签，让上游自建，再按 50 × 100 ms 轮询 store 快照里的 `meta.threadId`（仅当上游用自有 store 渲染时有效）。

引用片形状（对齐上游 `PendingReference`）：

```js
{ ref: text, label: truncate(text, 40), clipboardText: text }
```

- `label` 只用选中文本的截断，不做 "引用 N 字" 这类语言相关拼接——它是数据，不是界面文案。
- **不传 `source`**：留空即走上游默认 `reference`，避免未注册来源导致渲染异常。
- 不传 `appearance`：不声明"可打开文件"的外观。

### R4 三级降级与分级提示

| 级别 | 触发 | 动作 | 提示（颜色） |
|---|---|---|---|
| 1 | `insertReference` 返回 `true` | — | 「已把选中文本放进侧边对话」（info） |
| 2 | 返回 false / 抛错（版本陈旧、提交中、无 chip 通道） | `actx.emit('slash/input-insert-text', { text, span })`，并以 `draftRev` 变化确认生效 | 「未能自动带入选中文本，已复制」（warning，黄） |
| 3 | 2 也失败，或宿主不发布 `draftRev` | `input.setDraft(原草稿 + 文本)` | 同上（warning，黄） |
| 4 | 3 也失败 | `binding.session.prompt([{type:'text',text}], 'queue')` 作为**第一条用户消息**发进该对话 | 「未能放进输入框，已作为第一条消息发进侧边对话」（warning，黄） |
| 5 | 4 也失败 / composer 始终没出现 | `navigator.clipboard.writeText(text)` | 「未能自动带入选中文本，已保留到剪贴板」（warning，黄） |
| 6 | 建页签失败 / 子会话超时 / 页签被禁用 / 取不到选中文本 | 写剪贴板（可选） | 「侧边对话未就绪：<原因>」等（error，红） |

**0.8.3 修正**：`sessions.scope()` 的契约是"**借用**已经 retain 的 generation"，没人 retain 时返回 `undefined`——这就是 composer 永远找不到的真正原因。改为先 `sessions.retain(childId, { source: 'controllerOperation' })` 并在 `reference.ready` 后取 `binding.ctx`，写完立刻 `release()`；并新增第 4 级"发送为首条消息"兜底。

**0.8.2 修正**：就绪判据原本要求 `state.getSnapshot().draftRev` 存在，但这版宿主的输入框**不保证**发布 revision——于是"输入框存在"被误判成"输入框从未出现"，每次追问都退到剪贴板。现在就绪只看 composer 是否可取，并新增第 3 级 `setDraft` 纯文本通道覆盖无 revision 的情况。

- **每次追问都必须有提示**：成功也给一条短提示。0.8.0 里 chip 成功是静默的，于是"引用没进去"和"按钮坏了"在用户看来完全一样——这条规则就是为了消灭这种歧义。
- 颜色只用主题令牌：warning → `--dsw-alias-state-warn-primary`，error → `--dsw-alias-state-error-primary`，info 用默认前景色。
- toast 是 `.dsh-se-toast` 浮层，2.6 s 自动消失，**不新增依赖**。

### R5 零写入边界

- 不调用 `session.prompt`、不写 `plugin:` 记录、**不 fork**、**不 archive**、**不 dispose**。
- 唯一一次主动请求上游的是 `sidechat.start`，URL 必须由 `service.hostRouteUrl()` 生成（复用上游的鉴权与挂载前缀）；其余一律走 service 方法。
- 子会话的产生与落盘完全由 `dsh-better-sidebar` 负责。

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

- 只用 `betterSidebar` service 的公开方法，加上一次由 `service.hostRouteUrl('sidebar/api/sidechat.start')` 生成 URL 的 POST（创建子会话）；不触碰其内部模块，也不自己在 URL 里拼鉴权。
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
