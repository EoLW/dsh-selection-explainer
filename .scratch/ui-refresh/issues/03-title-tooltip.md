# 03: 标题看全文

**What to build:** 卡片标题保持一行、以省略号收尾，鼠标悬停或键盘聚焦时弹出完整引用；移开、失焦、`Esc`、开始拖动、卡片关闭都会收起；`Esc` 先收提示、再按才关卡。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 标题一行省略，主文字色 + 600 字重，渲染不再截到 40 字
- [x] 提示层 `role="tooltip"`，只用既有令牌，限高 40vh 内滚
- [x] 贴近视口底部时翻到标题上方，且高度不超出视口
- [x] 六条收起路径全部实现，`Esc` 分层
- [x] 键盘可达：标题 `tabindex="0"` + `aria-describedby`
- [x] smoke 新增第 14 阶段覆盖悬停 / 移出 / 聚焦 / `Esc` / 起拖
