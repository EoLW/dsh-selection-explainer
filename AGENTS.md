# dsh-selection-explainer

DSH bundle：选中文本后在小卡片里解释术语，不写会话。规格见 `SPEC.md`，状态见 `tasks/STATUS.md`。

## Agent skills

### Issue tracker

Issues 以本地 markdown 形式放在 `.scratch/<feature>/`。见 `docs/agents/issue-tracker.md`。
分诊走仓库内的 `/triage` 技能（`.agents/skills/triage/SKILL.md`）。

### Domain docs

单上下文：仓库根的 `GLOSSARY.md` 加 `docs/adr/`。见 `docs/agents/domain.md`。