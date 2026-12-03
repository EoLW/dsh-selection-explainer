# 04: 搬运失败时不说谎：三级降级与提示

**What to build:** 引用片插不进去时，文本以纯文本形式落进同一个输入框，并明确告知；两种方式都失败时写进剪贴板并告知；侧边对话根本建不出来时，说清"未就绪"及原因，而不是静默无反应或假装成功。

三种失败都能用**强制失败**的方式当场演示，不需要破坏真实环境。

**Blocked by:** 03

**Status:** resolved

- [x] 强制引用片插入失败 → 输入框里出现纯文本 + 提示「未能自动带入选中文本，已复制」
- [x] 再强制纯文本注入失败 → 提示「未能自动带入选中文本，已保留到剪贴板」，且剪贴板内容等于选中文本
- [x] 建页签或读取子会话失败 → 提示「侧边对话未就绪：<原因>」，不出现任何成功提示
- [x] 失败路径下用户选中的文本**不被清空**；成功后才清空
- [x] 每条路径都有自动化断言，由假 service 驱动，不依赖真实 UI

## Answer

三级顺序实现在 `carryToSidechat`：`insertReference` 返回 `true` → `chip`；否则 `actx.emit('slash/input-insert-text', { text, span })` 并以 `draftRev` 变化确认生效 → `text`；再否则写剪贴板 → `clipboard`。

实现中补了一条 ticket 没写但规格 R4 要求的兜底：**建页签失败与等子会话超时也要写剪贴板**，否则"选中的文本丢了"是比"没开成侧边对话"更糟的结果。这条由 `timeout: clipboard kept` 断言覆盖。

测试（`tests/sidechat-transport.js`）用 `vm.runInThisContext` 逐用例重载模块，只驱动 slot `inject` 暴露的 `sidebar()` / `carrySelection()`，不渲染 React：探针四分支、正常路径的调用形状、三条降级、超时、无 composer、以及"不触达其他端点"。

## Answer（0.8.1 追记）

用户实测反馈「没有把选中文本引用到子对话且没有任何提示」，根因是 chip 成功时**完全静默**：把"引用没进去"和"按钮坏了"变成了同一个现象。现在**每次追问都必须有提示**，并按严重度着色：info（默认前景）/ warning `--dsw-alias-state-warn-primary`（纯文本降级、剪贴板）/ error `--dsw-alias-state-error-primary`（未就绪、页签被禁用）。另加两条失败原因：取不到选中文本、页签在侧边栏设置里被关闭。
