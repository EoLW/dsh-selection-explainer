# 分发资产进仓库，易变台账留在 `.local/`

向外分发这件事沉淀成两类文件：确定性的工具（`scripts/promo/check-listings.mjs`）和稳定的渠道知识（`docs/DISTRIBUTION.md` 的入口、硬性条件、提交编号）进仓库，任何会话、任何机器都能用；审核状态这类每天都会过期的台账留在 gitignored 的 `.local/promo/status.md`，不进版本历史。

**Considered Options**
- 全部进仓库：`status.md` 里的「某站已收录 / 待审」一两天就失真，仓库里会多一份需要持续维护的过期文档，`docs/` 已经有过这种沉积。
- 全部留在 `.local/`：换来的是每个会话从头重新探测渠道、重新试错——这次就是这样，前几轮反复手抓站点状态，才在最后收敛成脚本。

**Consequences**
`docs/DISTRIBUTION.md` 只写半年内不会变的事实，状态更新一律进 `.local`；两者出现分歧时，以 `.local` 的实时检查结果为准，并把变了的事实回写进 `docs/DISTRIBUTION.md`。
