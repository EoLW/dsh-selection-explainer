# 04: 图钉两态改字形

**What to build:** 固定状态由图钉字形表达——未固定为空心、已固定为实心；颜色不再承担状态。

**Blocked by:** 02（已 wontfix，实际无阻塞）

**Status:** resolved

- [x] 同一轮廓，空心 / 实心切换，`aria-pressed` 保留
- [x] 删除 `.dsh-se-pin[data-pinned="true"]` 的强调色规则与「必须最后」的级联约束
- [x] 级联审计白名单少一条，未出现意外覆盖
- [x] spec 脚本改为断言「固定态不是颜色规则」
