# Issue tracker: 本地 Markdown

本仓库的 issue 与 spec 以 markdown 文件存放在 `.scratch/` 下。

## 约定

- 一个功能一个目录：`.scratch/<feature-slug>/`
- 规格文件：`.scratch/<feature-slug>/spec.md`
- 实现类 issue 一票一文件：`.scratch/<feature-slug>/issues/<NN>-<slug>.md`，从 `01` 编号，不合并成单一 tickets 文件
- 状态写在 issue 文件顶部的 `Status:` 行；类别写在 `Category:` 行（`bug` / `enhancement`）
- 分诊按 `.agents/skills/triage/` 的 `/triage` 技能走：角色名就是 `Status:` 的字面值，一个 issue 恰好一条状态 + 一条类别
- 讨论与历史追加到文件末尾的 `## Comments` 标题下

## 当技能说「发布到 issue tracker」

在 `.scratch/<feature-slug>/` 下新建文件（必要时创建目录）。

## 当技能说「取出相关 ticket」

读取引用路径的文件；用户通常会直接给路径或编号。

## Wayfinding

- **Map**：`.scratch/<effort>/map.md`
- **子 ticket**：`.scratch/<effort>/issues/NN-<slug>.md`，从 `01` 编号；`Type:` 行记类型（research/prototype/grilling/task），`Status:` 行记 claimed/resolved
- **阻塞**：`Blocked by: NN, NN` 行；所列文件全部 resolved 才算解除
- **前沿**：扫描 `issues/` 中未关闭、无阻塞、未认领的文件，编号小者优先
- **认领**：先写 `Status: claimed` 再动手
- **解决**：在 `## Answer` 下写答案，置 `Status: resolved`，并把指针追加到 `map.md` 的 Decisions-so-far