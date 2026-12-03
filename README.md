# dsh-selection-explainer

[![ci](https://github.com/EoLW/dsh-selection-explainer/actions/workflows/ci.yml/badge.svg)](https://github.com/EoLW/dsh-selection-explainer/actions/workflows/ci.yml)

在选中对话文本后出现的浮层中，「引用文本」右侧增加两个动作：**「解释」**在选区旁弹出小卡片，直接给出结合当前上下文的解释；**「追问」**把选中的文本搬进侧边对话，在那里继续多轮提问。两者都**不向当前会话发送任何消息**。

![卡片预览](docs/preview.png)

## 安装

前置：DSH Desktop ≥ 0.2.2-rc.3（本插件按 0.2.2-rc.3 验证）。

1. 取源码：`git clone https://github.com/EoLW/dsh-selection-explainer.git`
2. 安装：DSH 的 Plugins 页面选择该目录，或 `plugin_manager install_bundle <克隆路径>`。
3. 刷新页面（打包版 `Ctrl+R` 可能无效，重启应用最稳）。

升级：`git pull` 后停用再启用插件（或重新 `install_bundle`）；改过 `client.js` 需刷新页面。

## 使用

1. 在一条已完成的回复（或用户消息、思考过程）里选中一段文本。
2. 浮层里「引用文本」右边出现「解释」，点击它。
3. 选区旁弹出小卡片：先显示「正在结合上下文解释…」，随后显示答案。
4. 卡片默认**跟随选中的文字**：滚动对话时卡片跟着走；一旦选区滚出聊天可视区，卡片自动关闭。
5. 需要边看边对比时，点标题栏的「固定」：卡片停住、不再跟随，也不会因滚动而关闭。固定后可以按住标题栏整条拖动，位置被记住（刷新后仍在该位置打开，且仍是固定态）。
6. 固定状态下选中新内容再点「解释」，只替换卡片内容，窗口不动。
7. 「复制」复制答案；「关闭」或 Esc 收起；固定态下点卡片外部**不会**关闭。
8. 标题栏的「预设」可以查看并修改发给模型的**系统提示**（怎么解释、篇幅、输出格式等），改完点「保存并重试」立即用新预设重跑当前内容；「恢复默认」回到内置提示。预设保存在本机，只影响解释。

## 追问（可选，依赖 dsh-better-sidebar）

选中文本后点「追问」：插件在右侧栏打开一个**侧边对话**，并把选中的文本作为它的**第一条用户消息**发进去——首行是一句「关于这段选中的内容：」（宿主要拿它当页签标题），接着是 `> ` 引用块，最后附上**追问专用预设**（`preset.ask.default`，与「解释」的预设分开：解释是 200 字纯文本的一次性任务，追问是允许展开、允许 Markdown 的连续对话）。该对话继承了当前会话的上下文，所以你接着问"刚才那个方案呢"它能接上。

- **可选依赖**：需要 [`dsh-better-sidebar`](https://github.com/omdsh-dev/DSH-better-sidebar) ≥ **0.32.1**（MIT）。
- **没装或版本过低时**：「追问」按钮灰显，悬停提示所需版本与当前状态；「解释」完全不受影响。
- **会真的发一条消息**：这是刻意的。早先的版本把引用写进侧边对话的输入框而"不发送"，但那个输入框对第三方插件不可见也读不回，写入会报告成功却什么也看不到。改成首条消息后，选中内容一定出现在对话里，代价是一次模型回复。
- **每次追问都有反馈**：成功用 info 提示「已把选中文本放进侧边对话」；失败用**红色**提示（`error`）写明原因，同时把文本留在剪贴板。颜色只取主题令牌（`--dsw-alias-state-warn-primary` / `-error-primary`），跟随明暗主题。
- **同一时刻只有一个侧边对话页签**（上游限制，见下）：已经开着一个时再点「追问」，宿主会把新线程交给**已开着的那个页签**，于是你会看到它刷新成新选中的内容——这不是新建，是切换。
- **关闭后再打开，会回到上一次追问的对话**（已知限制，需上游修复）：上游的重挂判断是"记住的线程 id 存在就接回"，而它把"可见侧边对话"定义为"标题以 `Side: ` 开头且未归档"。子会话标题被上游路由占有、客户端无法改名，所以本插件既不能改标题，也不能清掉它内存里的记忆；把旧线程归档反而让重挂更容易命中。详见 [`.scratch/side-chat-quote/issues/06-upstream-pr.md`](.scratch/side-chat-quote/issues/06-upstream-pr.md)，修法是上游的一行判断。
- **仍然归档旧追问**：虽然挡不住重挂，归档 + 清扫仍能阻止追问线程在会话列表与上下文里堆积，并保证同一时刻只有一个"活着的"追问线程。
- **做不到"物理删除"**：DSH 没有删除会话的公开 API（`sessionPersistence` 只有 create/open/stat/list）。归档 = 从所有列表消失、不再进入任何上下文，但会话日志仍在本机磁盘上。
- **关闭侧边对话 = 归档**：它会从所有列表里消失、不再可见，但子会话日志**仍留在本机磁盘**上。本插件不删除、不归档、不 fork 任何会话——这些都由 `dsh-better-sidebar` 负责。

## 预设的边界

- 可编辑的是**系统提示**（「如何提问」）；「上下文 + 选中内容」这条 user 消息由插件固定拼装，避免用户误删后解释跑偏。
- 上限 4000 字符；留空保存等同于恢复默认。
- 与语言相关：编辑器初值取当前界面语言的内置提示；自定义后切换界面语言不会覆盖你的文本。
- 输出仍按纯文本显示：若预设要求 Markdown，卡片会原样显示标记符号。

## 实现

- **按钮**：注册进 `conversation.input.dock`（session 作用域），不占布局；宿主为选区显示浮层时，按钮渲染进同一个浮层容器（`data-text-interaction-surface`），因此和「引用文本」同框、同样式、同显隐，并始终排在它后面。
- **宿主不服务的区域**：折叠的「思考」摘要行、工具/命令行代码块、执行结果等没有 `data-text-interaction-source` 标记，宿主不会弹引用动作。这类选区只要两端落在同一个 `conversation.chat.node` 内，插件就自己在选区下方渲染一个同样材质的「解释」胶囊（不依赖宿主浮层），点开走同一张卡片、同一套接口。
- **卡片**：独立 `position: fixed` 浮层，**不透明背景** `--dsw-alias-bg-layer-2`（明暗主题都定义）+ `--dsw-elevation-prominent` 阴影；不再使用未定义会导致透明的 `--dsw-alias-bg-elevated`。
- **跟随**：点击时保存 `Range.cloneRange()`，清空浏览器选区后它仍然有效；`scroll`（capture）与 `resize` 用 rAF 节流重算矩形并重排。选区矩形与 `[data-conversation-scroll]` 的可见区域无交集时关闭（仅在跟随态）。
- **固定/拖动**：图钉按钮切换固定；拖动在标题栏（按钮除外）用 pointer capture 完成，位置夹在视口内；`localStorage['dsh.selection-explainer.window']` 记住 `{ pinned, left, top }`。取消固定时按当前选区重新定位，选区已不可见则关闭。
- **请求**：`POST /api/selection-explainer/explain`。该路由通过 `ctx.connection.fetch.register()` 注册在共享 `/api` 通道上，因此**只有已认证的 owner 连接**能访问，也走宿主既有的 Host/Origin 校验。
- **模型调用**：Host 侧用 `ctx.llm.stream()` 发一次独立请求：单条 user 消息 + system 提示，`maxTokens: 700`、温度 0.2、45 秒超时。没有工具、没有 Agent 轮次、不建子会话。
- **上下文**：客户端把「选中文本」和「所在消息的全文」（截断到 4000 字符）一起发过去。Host 不读会话日志。
- **零写入**：不调用 `session.prompt`，不写 `plugin:` 记录，不修改会话模型选择。

## 模型

卡片右上角显示模型名，取自与会话底部模型控件**同一份** `ctx.modelDirectories` 目录。点开可切换：默认「跟随会话模型」；换别的**只影响解释**（存 `localStorage['dsh.selection-explainer.model']`），并在选完后立刻用新模型重跑当前问题。会话本身的模型不动。

## 主题与风格（浅色 / 深色）

卡片不写死任何颜色，全部使用宿主主题变量，因此切换明暗主题时自动跟随：

| 用途 | 令牌 |
|---|---|
| 卡片表面（不透明） | `--dsw-alias-bg-layer-2` |
| 卡片浮起感 | `--dsw-elevation-prominent` + 描边色 `--dsw-alias-border-l1` |
| 卡片圆角 / 控件圆角 | `--dsw-radius-lg`（16px，宿主浮层）/ `--dsw-radius-sm`（8px） |
| 正文与标题字 | `--dsw-font-xs-13`（13px/20px + 宿主字体族） |
| 文字层级 | `--dsw-alias-label-primary` / `-secondary` / `-tertiary` |
| 悬停、选中、焦点 | `--dsw-alias-interactive-bg-hover`（宿主不画焦点轮廓，靠背景变化） |
| 输入区 | `--dsw-alias-bg-layer-3` + `--dsw-alias-border-l1` |
| 卡片内滚动条 | `--dsh-scrollbar-thumb` / `-hover`（取 `l2` 层级，与 elevated 表面一致） |
| 选区动作胶囊 | `--dsw-alias-button-floating-fill` / `-hover`（与「引用文本」同一材质） |

验证方式与结果：

- 令牌审计：插件用到的 21 个 `--dsw-*` / `--dsh-*` 变量**全部**由安装版主题定义，无缺失、无字面色值（0 处 `#hex` / `rgb()`）。
- 主题配对：14 个 `--dsw-alias-*` 变量在 `body` 与 `body[data-ds-dark-theme]` 中各定义一次，浅色与深色都有值。
- 对比度（卡片表面上的文字）：浅色 primary 18.9:1、secondary 5.8:1；深色 primary 13.3:1、secondary 9.25:1；提示类文字用 tertiary（浅色 3.7:1、深色 6.5:1）。
- 行为回归：12 项渲染路径测试全绿。

视觉外观仍需在页面上刷新确认（当前会话没有浏览器控制能力）。

## 验证

脚本在 `tests/`（随包分发；`tests/package.json` 固定为 CommonJS，因为包根是 ESM）：

- `smoke-render.js` — 14 项行为回归（选区、开卡、跟随、滚出关闭、固定、拖动、持久化、预设、只读、独立胶囊）
- `verify-spec.js` — 24 条设计规格断言
- `audit-cascade.js` — CSS 级联审计（重复声明、意外覆盖；白名单里 4 处为有意覆盖）
- `explain-host.js` — Host 侧 29 项（五种错误码、四项上限、提示词装配）
- `sidechat-transport.js` — 追问搬运：能力探针四条分支、首问内容与多行引用、页签绑定、失败兜底、无网络副作用
- `zero-write-check.js` — 零写入实测：记录**主会话**日志的大小与 SHA-256，点一次解释后比对（期望 `unchanged`）
- `audit-tokens.js` / `verify-themes.js` / `audit-contrast.js` — 主题令牌、明暗配对、对比度（需读 `app.asar`，用 Harness 可执行文件 + `ELECTRON_RUN_AS_NODE=1`）

前三个只读工作区文件，任意 Node ≥ 20 即可。沙箱下禁止用管道捕获子进程输出，请用 `Start-Process -RedirectStandardOutput` 重定向到 `tests/results/`。完整命令见 [SPEC.md](SPEC.md)。

## 已知限制

- 每次点击 = 一次真实模型调用，会消耗 token；没有缓存（同一个词再问会再计费）。
- 解释内容不进会话日志，因此没有留存、没有审计、不会出现在上下文里；这也是「不污染」的代价。
- 消息被 React 重渲染后，先前克隆的 Range 可能失效，卡片会在下一次滚动同步时关闭（不做猜测性重定位）。
- 选中超过 1200 字符只带前 1200 字符；所在消息超过 4000 字符只带前 4000 字符。
- 卡片是纯文本展示（提示词要求模型不用 Markdown），长答案在卡片内滚动。
- 会话模型目录由 `ui-model-selection` 提供；该插件被禁用时，卡片退化为「选择模型」不可用、需要先在输入框选好模型。
- 「追问」依赖 `dsh-better-sidebar` 的公开 service（`openTab` / `activateTab` / `isTabEnabled` / `hostRouteUrl`）与它的 `sidechat.start` 路由；子会话 id 由该路由直接返回，不再从页签状态反推。上游改动可能让它失效，也不要指望它能"删除"侧边对话。

## 文件

- `package.json` — bundle 清单（`dsh.bundle.patch` + `dsh.client`）
- `cordis.patch.yml` — 插入插件行
- `index.js` — Host 半：`/api` 精确 Fetch 路由 + 一次模型调用
- `client.js` — 浏览器半：选区读取、浮层按钮、卡片、跟随/固定/拖动、模型目录与本地偏好
- `locale/{en,zh}.json` — 插件列表里的标题与描述
- `icon.svg` — 插件图标
- `SPEC.md` — V1 规格（活文档）
- `tasks/` — 计划、任务、状态存档（`STATUS.md`）与符合性报告
- `tests/` — 验证脚本（`tests/results/` 是本地输出，已被 `.gitignore` 忽略）
- `LICENSE` / `CHANGELOG.md` — MIT 许可与版本记录
- `.github/workflows/ci.yml` — CI（Node 20/22 跑 5 个纯 Node 测试）

## 致谢

- [`dsh-better-sidebar`](https://github.com/omdsh-dev/DSH-better-sidebar)（MIT）提供侧边对话与创建线程的 host 路由。它不是本插件的组成部分，本插件只调用其对外 service 与该路由；未复制其任何源码。

## 维护：清理追问留下的会话

每次追问都会在 `~/.dsh/sessions/` 下留一条子会话（大小 ≈ 父会话）。DSH 没有删除会话的 API，所以这是一个**手动工具**，默认只预演、不动手：

```powershell
# 先看会删哪些（只读）
node scripts/purge-sidechats.mjs --workspace selection-explainer

# 确认后删除（会先把 workspace.json 备份成 .bak）
node scripts/purge-sidechats.mjs --workspace selection-explainer --yes

# 连未归档的侧边对话一起删
node scripts/purge-sidechats.mjs --all --yes
```

要点：

- **先关掉 DSH**：workspace 存储是运行时从内存回写的，开着应用删会被覆盖回来。
- 只删"子代理 + `isSeeded`"的会话（即侧边对话），普通会话、真实子代理不受影响。
- 删除前会重写 `~/.dsh/storages/workspace.json`，把 id 从 `archivedSessionIds` 和各 workspace 的 `sessionIds` 里摘掉，避免注册表指向不存在的日志；原文件保留为 `.bak`。

## 许可证

MIT，见 [LICENSE](LICENSE)。
