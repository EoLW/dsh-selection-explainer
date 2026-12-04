# 02: 测试基座 —— 头部控件按类名定位

**What to build:** smoke 脚本里「头部子节点」的断言从下标改成按类名查找，为后续 chrome 改动留出空间。

**Blocked by:** None (can start immediately)

**Status:** wontfix

> 实施时发现不需要：关闭按钮占用的正是模型按钮腾出的第 4 个位置，头部子节点始终是
> 标题 / 图钉 / 预设 / 关闭 / 提示层，`children[1..3]` 的下标含义没变，重构没有收益。
> 该结论记在 delta spec 的决定 D5 下。
