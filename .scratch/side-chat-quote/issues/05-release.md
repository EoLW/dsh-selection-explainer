# 05: 发版 0.8.0：口径、依赖声明与 CI

**What to build:** 用户装上的 0.8.0，在 README 里能读到三件他一定会问的事：追问是**可选**依赖、最低版本是多少、不可用时表现如何；以及"关闭侧边对话 = 归档且从列表消失，磁盘仍留档，本插件不删任何会话"。零写入的承诺被准确表述为"解释零写入；追问由上游落盘，本插件不写主会话"。

可选依赖以 optional peer 声明，不成为硬依赖，也不引入任何 DSH 核心包。

**Blocked by:** 03, 04

**Status:** resolved

- [x] README 讲清：可选依赖、最低版本、降级表现、关闭的真实语义
- [x] 零写入口径在 README / CHANGELOG / 测试注释三处**一致**
- [x] 可选依赖用 optional peer 声明；`dependencies` 未新增任何 DSH 核心包
- [x] 新增测试进 CI，Node 20 与 22 均通过
- [x] 打包产物不含 `.scratch/`
- [x] 版本号只出现在 `package.json` 与 `CHANGELOG.md`

## Answer

- `package.json`：`0.8.0`；新增 `peerDependencies.dsh-better-sidebar: ">=0.32.1"` + `peerDependenciesMeta` 标 `optional`（对齐上游自己的写法）；`dependencies` 未动。
- README：新增「追问（可选，依赖 dsh-better-sidebar）」一节、已知限制两条、致谢一节；首段、验证清单、文件清单同步。
- CHANGELOG：`0.8.0` 条目，写清可选依赖、三级降级与零写入口径。
- `tests/zero-write-check.js` 头部注释把作用域写成"主会话"，并说明点「追问」会由上游创建子会话、其哈希变化不属本脚本度量范围。
- CI 增加 `node tests/sidechat-transport.js client.js`。
- SPEC 的 Decisions 表加 D4 指向 `.scratch/side-chat-quote/spec.md`，Testing Strategy 说明新脚本的驱动方式。

`npm pack --dry-run` 的 `files` 白名单本身不含 `.scratch/`，无需额外改动。
