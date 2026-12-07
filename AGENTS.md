# dsh-selection-explainer

DSH bundle：选中文本后在小卡片里解释术语，不写会话。规格见 `SPEC.md`，状态见 `tasks/STATUS.md`。

## Agent skills

### Issue tracker

Issues 以本地 markdown 形式放在 `.scratch/<feature>/`。见 `docs/agents/issue-tracker.md`。
分诊走仓库内的 `/triage` 技能（`.agents/skills/triage/SKILL.md`）。

### Domain docs

单上下文：仓库根的 `GLOSSARY.md` 加 `docs/adr/`。见 `docs/agents/domain.md`。

## 分发与收录

向外分发（npm、GitHub topic、自建索引 `market/index.json`）与各目录的提交入口见 `docs/DISTRIBUTION.md`；查当前状态跑 `node scripts/promo/check-listings.mjs`。

## 外部等待

等待第三方审核或用户输入时：问一次、把阻塞点写进 `.local/promo/status.md`，然后停下或转定时任务；不要每轮重复请求或重复探测。

## 发版（硬规则）

- **已发布版本不可覆盖。** 任何要发出去的改动，先 `npm version patch|minor|major --no-git-tag-version`，再提交、打 tag。改动但没 bump 版本就发 = 必然 `EPUBLISHCONFLICT`。
- 发版只打 tag，交给 `.github/workflows/release.yml`（npm trusted publishing，OIDC，无 token 也无 OTP）。**不要手动 `npm publish`。**
- 本地应急发布必须带 `--provenance=false`（provenance 只能在 CI 生成），且同样要先 bump 版本。
- 版本号 — `package.json`、tag `vX.Y.Z`、CHANGELOG 三者必须一致：workflow 先校验 tag 与 `package.json` 是否相等，第三腿（CHANGELOG 里有当前版本条目、`## Unreleased` 在最前）由 `node tests/audit-repo.js` 卡，缺失或错位都直接失败。
- **展示面在发布时冻结**：npm 页面与已装用户的插件卡片渲染发布时的 `README.md` / `locale/*.json`；只改这些展示文本也要发版才生效。
- 完整链路（一次性配置、发布后核对、Validating 状态、常见错误码）见 `docs/RELEASING.md`。

## 评审

代码评审按 `CODING_STANDARDS.md`；机械项由 `node tests/audit-repo.js` 覆盖，CI 会跑。
