# 01: 卡片浮层化与最小高度

**What to build:** 模型菜单成为脚注上方的浮层、预设编辑器接管整卡正文与脚注、正文保持 72px 最小高度。

**Blocked by:** None (can start immediately)

**Status:** resolved
Category: enhancement

- [x] 菜单绝对定位在脚注内，开合不改变卡片高度
- [x] 菜单高度按可用空间夹取（240 上限 / 140 下限），内部滚动
- [x] 编辑器接管正文与脚注，头部保留，卡片长高
- [x] 编辑器三键：保存并重试 / 恢复默认 / 取消
- [x] 打开聚焦输入框，关闭回焦预设按钮
- [x] 正文 `min-height:72px`，加载态与错误态不塌
- [x] 打开浮层时收起全文提示
- [x] smoke 17 阶段 / spec 30 条 / cascade / host 全绿
