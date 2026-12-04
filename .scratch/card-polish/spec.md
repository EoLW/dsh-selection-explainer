# 卡片精装改版（0.10.0）

Status: ready-for-agent
Type: spec
Baseline: [../../SPEC.md](../../SPEC.md)（V1 + [0.8.0 delta](../ui-refresh/spec.md) + [0.9.0 delta](../card-overlays/spec.md)）
Date: 2026-12-04

## Problem Statement

0.9.0 之后卡片在真实 DSH 界面中仍有五处视觉与边界问题：

- 浅色模式下卡片表面（`bg-layer-2`）与对话底色同为纯白，只靠极淡的 `border-l1`（4% 黑）和 `0.5px` 阴影描边，卡片外边界发虚；
- `16px` 大圆角配 `10px 12px 9px` 内边距与 `360px` 宽，四角略显局促；
- 标题与正文同为 13px 且无分割，缺乏顶部拖拽栏与正文区的层次；
- 正文里的技术标识符无视觉锚点，加载态仍为单行灰字；
- 预设输入框在浅色下“白上加白”且三个动作按钮毫无主次；右下角模型名像普通灰字而非按钮，弹出菜单撑满整卡且与卡片同色底无边框，跟随模式下还会出现双高亮。

## Solution

采用“精装微型词典卡”视觉方案，在保持零依赖、零写入、无字面色值的前提下，升级边框、字阶、内凹槽、胶囊按钮与微动效：

1. **卡片几何与实线外框**：宽度上限微调至 `min(380px, calc(100vw - 24px))`，内边距 `12px 15px 11px`，区块间距 `10px`，显式增加 `1px solid var(--dsw-alias-border-l4)` 外框（与 `elevation-prominent` 共存）。
2. **极简词典词头与内缩分割线**：头部底端增加 `padding-bottom: 8px` 与 `1px solid var(--dsw-alias-border-l2)` 内缩分割线；标题升至 `--dsw-font-s-strong-14` 加粗（`600`、`letter-spacing: -0.01em`）；右上三枚图标按钮升至 `24×24px`（SVG 描边 `1.75`），固定/预设展开激活态采用 `--dsw-alias-button-ghost-active-fill`（悬停 `--dsw-alias-button-ghost-active-hover`）。
3. **全文提示层**：圆角升至 `--dsw-radius-md`，边框升级为 `1px solid var(--dsw-alias-border-l4)`，字阶 `--dsw-font-xxs-12` 配 `--dsw-alias-label-secondary`。
4. **正文行内代码与三行骨架屏**：正文行高放宽至 `21.5px`；加载态在 `72px` 最小高度内渲染 3 条错落宽度的 `--dsw-alias-bg-skeleton` 骨架条；就绪态由零依赖分片器将单反引号及典型代码/命令行/错误码标识符渲染为 `<code class="dsh-se-code">`（`--dsw-alias-markdown-inline-code` + `--dsw-font-markdown-code` + `--dsw-radius-xs`）。
5. **预设内凹槽与主次按钮**：`textarea` 固定 `132px` 高、`resize: none`，底色改用 `--dsw-alias-markdown-code-block`、描边 `--dsw-alias-border-l2`（聚焦 `--dsw-alias-border-selected`）；底部操作栏 DOM 顺序维持 `[保存并重试, 恢复默认, 取消]`，通过 Flex `order` 排布为左端弱化「恢复默认」、右端「取消」+ 实心主按钮「保存并重试」（`--dsw-alias-button-primary-fill` / `--dsw-alias-label-primary-foreground`）。
6. **胶囊模型按钮与右对齐同心圆角菜单**：`.dsh-se-model`（及错误态 `.dsh-se-retry`）改用 `999px` 胶囊 + `1px solid var(--dsw-alias-border-l2)` 细边框与 `12×12` 上翻微箭头；`.dsh-se-picker` 右对齐（`right: 0; min-width: 216px`）、保持 `bg-layer-2` 同色底 + `1px solid var(--dsw-alias-border-l4)` 边框、外 `12px` / 内 `8px` 同心圆角、「跟随会话模型」下方带 `1px` `border-l2` 分隔线，且全场只保留唯一 `data-active="true"` 与右侧 `14×14` `✓` 勾号。
7. **克制微动效**：使用 Web Animations API（受 `prefers-reduced-motion: reduce` 保护）为卡片初次打开、模型菜单展开与骨架条提供 `120ms` 微浮现与呼吸脉冲。

## Testing Decisions

- `tests/verify-spec.js`：同步更新卡片宽度、内边距、间距、`border-l4` 外框、头部 `border-l2` 底线、`24px` 图标按钮、胶囊模型按钮、菜单 `border-l4` 与 `radius-md`、`textarea` 内凹底色、主按钮、骨架屏与行内代码等静态 CSS 断言，保持 0 字面色值与无 `bg-elevated` 等护栏不变。
- `tests/audit-cascade.js`：所有新增/修改样式采用扁平独立类名，不写 `@keyframes` 块，过渡只放在 `@media (prefers-reduced-motion: no-preference)` 中，确保 `CASCADE OK`。
- `tests/smoke-render.js`：保持阶段 1–15b 全量通过不改旧断言，新增阶段 16 验证骨架屏加载态、行内代码分段渲染与模型菜单单点高亮/勾号。

## Notes

- 版本号升级为 `0.10.0`。
