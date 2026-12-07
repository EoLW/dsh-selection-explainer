# dsh-selection-explainer

> 选中文本，就地解释。不发消息，不写会话。
>
> *Small and light: select any text and a card explains it in place — terms, commands, arguments and error codes read in context, with no message sent and nothing written to the session.*

[![ci](https://github.com/EoLW/dsh-selection-explainer/actions/workflows/ci.yml/badge.svg)](https://github.com/EoLW/dsh-selection-explainer/actions/workflows/ci.yml)
[![dsh.so risk: low](https://cdn.dsh.so/badge/dsh-selection-explainer-eolw.svg)](https://www.dsh.so/zh/artifact/dsh-selection-explainer-eolw/)
[![dsh.so install: L5](https://cdn.dsh.so/badge/install/dsh-selection-explainer-eolw@0.2.3-alpha.2.svg)](https://www.dsh.so/zh/artifact/dsh-selection-explainer-eolw/)

![卡片](docs/preview.png)

在 DSH 的对话里选中一段文字，点浮层里的「解释」，旁边弹出小卡片，结合上下文解释给你听。整个过程**不产生任何消息**，会话里什么都不会多出来，也没有缓存和历史。

## English

Select any text in a DSH conversation, hit **Explain** in the selection popover, and a small floating card explains it in context. The card follows the selection, closes when the selection scrolls away, can be pinned and dragged for side-by-side reading, and keeps a per-card prompt preset and explaining model. Nothing is sent to the session and nothing is written to it.

```sh
dsh plugin --profile web add dsh-selection-explainer
```

Requires DSH Desktop ≥ 0.2.2-rc.3, MIT. Every click is a real model call (it costs tokens); explanations are not logged; a message re-render can invalidate the saved selection, in which case the card closes on the next scroll sync.

## 它解决什么

读中文回复时遇到英文术语、缩写、命令、错误码，通常只有三条路：另开一个对话去搜、把问题发进当前会话（污染上下文）、或者自己猜。这个插件给第四条：**选中即解释，看完即走**。

需要对照原文慢慢看时，可以把卡片钉住；想换个问法或换个模型，卡片上都能改。

## 安装

前置：DSH Desktop **≥ 0.2.2-rc.3**（本插件按 0.2.2-rc.3 验证）。

已发布到 npm，一条命令装好：

```sh
dsh plugin --profile web add dsh-selection-explainer
```

也可以从源码装：

1. 取源码：`git clone https://github.com/EoLW/dsh-selection-explainer.git`
2. 安装：DSH 的 **Plugins** 页面选择该目录，或 `plugin_manager install_bundle <克隆路径>`。
3. 刷新页面（打包版 `Ctrl+R` 可能无效，重启应用最稳）。

升级：`dsh plugin --profile web add dsh-selection-explainer@latest`；源码安装时 `git pull` 后停用再启用。改过 `client.js` 需要刷新页面。

### 通过自定义索引源安装（可选）

DSH 支持第三方市场索引。想以「市场」的形式浏览这个插件，可以在 **插件 → 实验性插件** 里打开 **自定义插件索引**，然后在 **发现** 标签页点 **添加索引源**，填入：

```
https://raw.githubusercontent.com/EoLW/dsh-selection-explainer/main/market/index.json
```

## 使用

### 三步

1. 在一条已完成的回复（或用户消息、展开的思考）里选中一段文本。
2. 浮层里「引用文本」右边出现「解释」，点它。
3. 选区旁弹出卡片：先显示「正在结合上下文解释…」，随后给出答案。

### 卡片上有什么

| 位置 | 元素 | 作用 |
|---|---|---|
| 标题 | 选中的文本（一行，过长省略） | 悬停或 Tab 聚焦看全文 |
| 右上 | 图钉 | 固定 / 取消固定；固定时由空心变实心 |
| 右上 | 滑块 | 打开预设编辑器 |
| 右上 | X | 关闭卡片 |
| 正文 | 解释 | 可直接选中复制 |
| 右下 | 模型名 | 切换解释用的模型 |

### 跟随与固定

默认**跟着选中的文字走**：滚动对话时卡片跟着移动；选区完全滚出可视区，卡片自动关闭。

要边看边对照，点图钉固定：卡片停住、滚出也不关、点卡片外部也不关。固定后按住标题栏可以整条拖动，位置会被记住（刷新后仍在原处、仍是固定态）。

固定状态下选中新内容再点「解释」，只替换卡片内容，窗口不动。

### 看全引用

标题只显示一行，超出部分省略。把鼠标停在标题上（或用 Tab 聚焦）会弹出完整引用，限高 40vh、超长可滚；移开、按 `Esc`、开始拖动或关闭卡片都会收起。`Esc` 会先收提示，再按一次才关卡片。

![标题悬停显示完整引用](docs/usage-tooltip.png)

### 换模型

点右下角的模型名，菜单**浮在卡片上方**（不改变卡片高度，按可用空间收起、超长可滚）。默认「跟随会话模型」；选别的只影响解释，存在本机，会话本身的模型不动。选完会用新模型立刻重跑当前问题。

![模型菜单浮层](docs/usage-model.png)

### 改预设

点滑块图标打开预设编辑器：编辑器接管卡片的正文与脚注（头部保留、卡片长高），里面是发给模型的**系统提示**——怎么解释、篇幅、输出格式都写在这。

「保存并重试」立即用新提示重跑；「恢复默认」回到内置提示；「取消」丢弃草稿并收起。再点一次滑块、按 `Esc` 也能退出。

![预设编辑器](docs/usage-preset.png)

### 关闭

点右上角 X，或按 `Esc`。固定态下点卡片外部**不会**关闭。

## 预设与模型

- 可编辑的是**系统提示**（「如何提问」）；「上下文 + 选中内容」这条 user 消息由插件固定拼装，避免误删后解释跑偏。
- 上限 4000 字符；**留空保存等同于恢复默认**。
- 与语言相关：编辑器初值取当前界面语言的内置提示；自定义后切换界面语言不会覆盖你的文本。
- 输出按纯文本显示：若预设要求 Markdown，卡片会原样显示标记符号。
- 预设、模型覆盖、窗口位置都只存在本机（`localStorage`），只影响解释。

## 已知限制

- 每次点击 = 一次真实模型调用，会消耗 token；同一个词再问会再计费。
- 解释内容不进会话日志：没有留存、没有审计、不会出现在上下文里——这是"不污染"的代价。
- 消息被 React 重渲染后，先前记录的选区可能失效，卡片会在下一次滚动同步时关闭（不做猜测性重定位）。
- 选中超过 1200 字符只带前 1200 字符；所在消息超过 4000 字符只带前 4000 字符。
- 全文提示只在悬停或聚焦时出现；触屏没有悬停，暂时看不到完整引用（点击展开留到后续版本）。
- 预设编辑器打开时卡片会长高；这时 X 仍然关闭**整张卡**并丢弃草稿，想保留请点「保存并重试」。
- 会话模型目录由 `ui-model-selection` 提供；该插件被禁用时，卡片退化为"选择模型"不可用，需要先在输入框选好模型。

## 常见问题

**看不到「解释」按钮？**
先确认插件在 Plugins 页面是启用状态；然后刷新页面（打包版 `Ctrl+R` 常无效，重启应用最稳）。只对已完成的回复、用户消息、展开的思考正文生效。

**选中折叠的思考行、工具/命令块时没有浮层？**
宿主不为这些区域提供选区浮层动作。插件会在选区下方自己渲染一个同材质的「解释」胶囊，点开是同一张卡片。

**卡片背景是透明的？**
说明主题令牌没解析到（宿主版本过旧或主题变量缺失）。插件不写死任何颜色，全部来自宿主主题；正常安装版里不会出现。

**重装 DSH 后插件不见了？**
重装程序会重置 profile，但插件目录不受影响；重新 `install_bundle` 即可。

**会往会话里写东西吗？**
不会。不调用 `session.prompt`、不写 `plugin:` 记录、不改会话模型选择；实测点击前后会话日志的字节数与 SHA-256 完全一致。

## 开发

### 实现原理

- **按钮**：注册进 `conversation.input.dock`（session 作用域），不占布局；宿主为选区显示浮层时，按钮渲染进同一个浮层容器（`data-text-interaction-surface`），因此和「引用文本」同框、同样式、同显隐，并始终排在它后面。
- **宿主不服务的区域**：折叠的「思考」摘要行、工具/命令行代码块、执行结果等没有 `data-text-interaction-source` 标记，宿主不会弹引用动作。这类选区只要两端落在同一个 `conversation.chat.node` 内，插件就自己在选区下方渲染一个同样材质的「解释」胶囊（不依赖宿主浮层），点开走同一张卡片、同一套接口。
- **卡片**：独立 `position: fixed` 浮层，**不透明背景** `--dsw-alias-bg-layer-2` + `--dsw-elevation-prominent` 阴影；不写死颜色，明暗主题自动跟随。
- **标题与提示**：标题一行省略，悬停/聚焦时在标题下方弹出全文（`max-height: 40vh` 内滚，贴近视口底部时翻到上方并按可用空间限高）。
- **浮层**：模型菜单是脚注内的绝对定位面板，向上展开、不改变卡片尺寸；预设编辑器接管正文与脚注、卡片长高，头部保留。
- **跟随**：点击时保存 `Range.cloneRange()`，清空浏览器选区后它仍然有效；`scroll`（capture）与 `resize` 用 rAF 节流重算矩形并重排。
- **请求**：`POST /api/selection-explainer/explain`。路由通过 `ctx.connection.fetch.register()` 注册在共享 `/api` 通道上，**只有已认证的 owner 连接**能访问，也走宿主既有的 Host/Origin 校验。
- **模型调用**：Host 侧用 `ctx.llm.stream()` 发一次独立请求：单条 user 消息 + system 提示，`maxTokens: 700`、温度 0.2、45 秒超时。没有工具、没有 Agent 轮次、不建子会话。
- **零写入**：不调用 `session.prompt`，不写 `plugin:` 记录，不修改会话模型选择。

### 主题

卡片不写死任何颜色，全部使用宿主主题变量：表面 `--dsw-alias-bg-layer-2`、阴影 `--dsw-elevation-prominent`、描边 `--dsw-alias-border-l1`、圆角 `--dsw-radius-lg` / `-sm`、字号 `--dsw-font-xs-13`、文字层级 `--dsw-alias-label-primary/secondary/tertiary`。插件用到的变量全部由安装版主题定义，0 处字面色值。

### 验证

脚本在 `tests/`（随包分发；`tests/package.json` 固定为 CommonJS，因为包根是 ESM）：

- `smoke-render.js` — 20 项行为回归（选区、开卡、跟随、滚出关闭、固定、拖动、持久化、预设、只读、独立胶囊、标题提示、浮层、骨架屏与行内代码）
- `verify-spec.js` — 38 条设计规格断言
- `audit-cascade.js` — CSS 级联审计（重复声明、意外覆盖）
- `explain-host.js` — Host 侧 29 项（五种错误码、四项上限、提示词装配）
- `zero-write-check.js` — 零写入实测：会话日志的大小与 SHA-256 前后比对
- `audit-tokens.js` / `verify-themes.js` / `audit-contrast.js` — 主题令牌、明暗配对、对比度（需读 `app.asar`）

前四个只读工作区文件，任意 Node ≥ 20 即可：

```bash
node tests/smoke-render.js client.js
node tests/verify-spec.js client.js
node tests/audit-cascade.js
node tests/explain-host.js
```

沙箱下禁止用管道捕获子进程输出，请用 `Start-Process -RedirectStandardOutput` 重定向到 `tests/results/`。完整命令见 [SPEC.md](SPEC.md)。

### 文件

- `package.json` — bundle 清单（`dsh.bundle.patch` + `dsh.client`）
- `cordis.patch.yml` — 插入插件行
- `index.js` — Host 半：`/api` 精确 Fetch 路由 + 一次模型调用
- `client.js` — 浏览器半：选区读取、浮层按钮、卡片、跟随/固定/拖动、浮层、模型与预设
- `locale/{en,zh}.json` — 插件列表里的标题与描述
- `SPEC.md` — V1 规格；`.scratch/` — delta spec 与 issue 记录
- `tests/` — 验证脚本（`tests/results/` 是本地输出，已被 `.gitignore` 忽略）
- `docs/` — README 截图
- `LICENSE` / `CHANGELOG.md` — MIT 许可与版本记录

### 版本

当前 **0.10.1**，已发布到 npm（[`dsh-selection-explainer`](https://www.npmjs.com/package/dsh-selection-explainer)）。行为变更走 delta spec：`.scratch/ui-refresh/spec.md`（0.8.0 卡片改版）、`.scratch/card-overlays/spec.md`（0.9.0 浮层化）、`.scratch/card-polish/spec.md`（0.10.0 精装改版）。

### 发布（维护者）

**已发布的版本不可覆盖**：任何改动发出去之前必须先 bump 版本，否则一定撞 `EPUBLISHCONFLICT`。

打 tag 触发 `.github/workflows/release.yml`：GitHub Actions 用 OIDC 走 npm trusted publishing，**不需要 token 或 OTP**，并附带 provenance 证明。

```bash
npm version patch --no-git-tag-version   # 或 minor / major
git commit -am "chore: release x.y.z"
git tag vx.y.z
git push origin main --tags
```

workflow 会先校验 tag 与 `package.json` 版本一致，再跑 `npm test`（与本地同一入口，含 repo audit），最后 `npm publish --provenance`。

完整链路（一次性配置、发布后核对、状态机与常见错误）见 [docs/RELEASING.md](docs/RELEASING.md)。

本地应急发布要显式关掉 provenance（它只能在受支持的 CI 里生成）：

```bash
npm publish --provenance=false
```

## 收录声明

本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

## 收录情况

- [dsh-plugin.org](https://dsh-plugin.org/plugins/EoLW/dsh-selection-explainer) — 已审核
- [dsh.so](https://www.dsh.so/zh/artifact/dsh-selection-explainer-eolw/) — 运行验证 L5
- [awesome-dsh-plugin](https://awesome-dsh-plugin.com/p/EoLW/dsh-selection-explainer/) — UI Enhancements
- [dsh.plus](https://dsh.plus/zh/plugins/dsh-selection-explainer) — 精选插件库
- [dshfind](https://dshfind.com/en/plugins/EoLW/dsh-selection-explainer) · [dshplugin.store](https://www.dshplugin.store/plugin/EoLW/dsh-selection-explainer)

## 许可证

MIT，见 [LICENSE](LICENSE)。
